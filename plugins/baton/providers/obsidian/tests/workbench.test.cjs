const test=require('node:test'),assert=require('node:assert/strict');
const {planMapping,inspectMappings,MappingIndex}=require('../dist/test/mappings.cjs');
const {planLink}=require('../dist/test/link.cjs');
const {SessionOutbox,FixtureBaton,FixtureNote,disconnected,validOperation,FIXTURE_PROJECT,FIXTURE_TASK,FIXTURE_RECIPIENT}=require('../dist/test/workbench.cjs');
const ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',T1='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',T2='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const apply=(note,p)=>{assert.equal(p.kind,'change');return note.slice(0,p.from)+p.text+note.slice(p.to);};
test('v2 add/unlink, stable ID, legacy explicit upgrade, clone denial',()=>{
  let note='my private note\n';
  note=apply(note,planMapping(note,'add',T1,()=>ID));
  let state=inspectMappings(note);assert.equal(state.kind,'mapped');assert.equal(state.value.noteId,ID);
  note=apply(note,planMapping(note,'add',T2,()=>{throw Error('must retain the note ID');}));
  state=inspectMappings(note);assert.deepEqual(state.value.taskIds,[T1,T2]);
  assert.equal(planMapping(note,'add',T1,()=>ID).kind,'unchanged');
  const index=new MappingIndex(),file={};
  assert.equal(index.observe(state.value,file,'First.md'),true);
  assert.equal(index.observe(state.value,file,'Renamed.md'),true);
  assert.equal(index.observe(state.value,{},'Clone.md'),false);
  assert.equal(index.list()[0].path,'Renamed.md');
  note=apply(note,planMapping(note,'unlink',T1,()=>ID));assert.deepEqual(inspectMappings(note).value.taskIds,[T2]);
  assert.equal(planMapping(note.replace('local-unverified','edited'),'unlink',T2,()=>ID).kind,'conflict');
  note=apply(note,planMapping(note,'unlink',T2,()=>ID));assert.ok(note.startsWith('my private note\n'));
  assert.equal(inspectMappings(note).kind,'unlinked');
  const old='old note'+planLink('old note',T1).append;
  assert.equal(inspectMappings(old).kind,'legacy');
  assert.deepEqual(inspectMappings(apply(old,planMapping(old,'add',T2,()=>ID))).value.taskIds,[T1,T2]);
});
async function queue(outbox,op){const p=await outbox.preview(op);const e=outbox.confirm(p);assert.ok(e);return e;}
const signal=()=>new AbortController().signal;
const create={kind:'create',projectId:FIXTURE_PROJECT,title:'Synthetic task'};
test('local opt-in, exact preview, title-only bounds, no real transport or payload logs',async()=>{
  const local=new SessionOutbox('local');
  const p=await local.preview(create);
  assert.equal(local.confirm(p),null);
  local.setEnabled(true);
  assert.equal(local.confirm({...p,operation:{...create,title:'tampered'}}),null);
  const e=local.confirm(p);assert.equal(e.state,'local-draft');
  assert.equal(await local.simulate(p.operationId,new FixtureBaton(),signal()),null);
  assert.equal(await local.simulate(p.operationId,disconnected,signal()),null);
  assert.equal(validOperation({...create,description:'note body'}),false);
  assert.equal(validOperation({...create,title:'é'.repeat(129)}),false);
  assert.equal(local.journal()[0].kind,'create');assert.ok(!JSON.stringify(local.journal()).includes(create.title));
  assert.equal(local.discard(p.operationId),true);assert.equal(local.list().length,0);
  local.clear();assert.equal(local.journal().length,0);assert.equal(local.enabled,false);
});
test('synthetic timeout after commit reconciles same receipt; no duplicate task',async()=>{
  const outbox=new SessionOutbox('fixture');outbox.setEnabled(true);
  const transport=new FixtureBaton();
  const e=await queue(outbox,create);
  transport.interruptNextCommit();
  const uncertain=await outbox.simulate(e.intent.operationId,transport,signal());
  assert.equal(uncertain.state,'uncertain');assert.equal(transport.list().length,2);
  assert.equal(outbox.discard(e.intent.operationId),false);
  const resolved=await outbox.simulate(e.intent.operationId,transport,signal());
  assert.equal(resolved.state,'accepted');assert.equal(transport.list().length,2);
  const replay=await transport.execute(e.intent,signal());assert.equal(replay.receipt,resolved.result.receipt);
  assert.equal(transport.list().length,2);
  assert.equal((await transport.execute({...e.intent,operation:{...create,title:'changed'}},signal())).kind,'denied');
});
test('synthetic conditional state transitions and handoff evidence/verification/close',async()=>{
  const outbox=new SessionOutbox('fixture');outbox.setEnabled(true);
  const transport=new FixtureBaton();
  const base=()=>{const t=transport.list().find(t=>t.id===FIXTURE_TASK);return {projectId:t.projectId,taskId:t.id,expectedRevision:t.revision};};
  const execute=async(op)=>{const e=await queue(outbox,op);return outbox.simulate(e.intent.operationId,transport,signal());};
  assert.equal((await execute({...base(),kind:'claim'})).state,'denied');
  const stale={...base(),kind:'frame',description:'Bounded synthetic context',criteria:[{criteria:'Proof',validationMethod:'manual'}],closeoutRequirement:'tests'};
  assert.equal((await execute(stale)).state,'accepted');
  assert.equal((await execute(stale)).state,'conflict');
  assert.equal((await execute({...base(),kind:'claim'})).state,'accepted');
  assert.equal((await execute({...base(),kind:'close'})).state,'denied');
  assert.equal((await execute({...base(),kind:'handoff',recipientId:T1,objective:'Review',criteria:'Evidence'})).state,'denied');
  const handoff=await execute({...base(),kind:'handoff',recipientId:FIXTURE_RECIPIENT,objective:'Review',criteria:'Evidence'});
  assert.equal(handoff.state,'accepted');
  const h=handoff.result.task.handoffs[0];
  assert.equal((await execute({...base(),kind:'complete-handoff',handoffId:h.id})).state,'conflict');
  assert.equal((await execute({...base(),kind:'acknowledge',handoffId:h.id})).state,'accepted');
  assert.equal((await execute({...base(),kind:'complete-handoff',handoffId:h.id})).state,'accepted');
  assert.equal((await execute({...base(),kind:'close'})).state,'denied');
  assert.equal((await execute({...base(),kind:'verify'})).state,'accepted');
  const done=await execute({...base(),kind:'close'});assert.equal(done.state,'accepted');
  assert.equal(done.result.task.status,'done');
  assert.ok(done.result.task.evidence.some(e=>e.kind==='review'));
});
test('synthetic transient backoff, limit, expiry, clear and fresh preview',async()=>{
  let now=1000;
  const outbox=new SessionOutbox('fixture',()=>now);outbox.setEnabled(true);
  const transport=new FixtureBaton();
  const e=await queue(outbox,create);
  for(let i=0;i<3;i++){
    transport.failNextBeforeCommit();
    const r=await outbox.simulate(e.intent.operationId,transport,signal());
    assert.equal(r.state,'unavailable');assert.equal(r.attempts,i+1);
    assert.equal(await outbox.simulate(e.intent.operationId,transport,signal()),null);
    now=r.nextAttemptAt;
  }
  assert.equal(await outbox.simulate(e.intent.operationId,transport,signal()),null);
  assert.equal(transport.list().length,1);
  const pending=await queue(outbox,create);
  now+=24*60*60*1000;
  assert.equal((await outbox.simulate(pending.intent.operationId,transport,signal())).state,'expired');
  const preview=await outbox.preview(create);outbox.clear();outbox.setEnabled(true);
  assert.equal(outbox.confirm(preview),null);assert.deepEqual(outbox.list(),[]);
});

test('synthetic status/evidence roundtrip previews only its managed block; stale/local edits denied',()=>{
  const note=new FixtureNote(),transport=new FixtureBaton(),task=transport.list()[0];
  const p=note.preview(task);assert.ok(p);assert.match(p.text,/SYNTHETIC ONLY/);
  assert.equal(note.apply(p,{...task,revision:'changed'}),false);
  assert.equal(note.apply(p,task),true);assert.ok(note.read().includes('Synthetic knowledge note'));
  const next={...task,revision:'2',status:'inprogress',evidence:[{id:T1,label:'Synthetic receipt',kind:'test'}]};
  const update=note.preview(next);assert.ok(update);assert.match(update.text,/Evidence: bbbb/);
  note.simulateEdit();assert.equal(note.apply(update,next),false);
  const fresh=note.preview(next);assert.equal(note.apply(fresh,next),true);
  assert.ok(note.read().includes('Synthetic concurrent editor change')&&note.read().includes('status inprogress'));
});

test('exact dormant personal contract, revision and frame enums/UTF8 boundaries refuse broad values',async()=>{
  const {PROPOSED_PROFILE,parseRevision,validCriteria,disabledPersonalSync}=require('../dist/test/contract.cjs');
  assert.equal(PROPOSED_PROFILE.presenter,'celladore-baton-obsidian');
  assert.equal(PROPOSED_PROFILE.resource,'https://app.baton.celladoresystems.com/api/obsidian-sync');
  assert.deepEqual(PROPOSED_PROFILE.readScopes,['baton.tasks.read','baton.space.owner.read']);
  assert.equal(parseRevision('a'.repeat(64)),'a'.repeat(64));
  for(const x of ['1','unverified-local','A'.repeat(64),'a'.repeat(65)])assert.equal(parseRevision(x),null);
  const criterion={criteria:'Review proof',validationMethod:'artifact_review',requiredArtifact:'receipt'};
  assert.equal(validCriteria([criterion]),true);
  for(const x of [[],[criterion,criterion],[{...criterion,validationMethod:'none'}],
    [{...criterion,criteria:'é'.repeat(251)}],[{...criterion,requiredArtifact:'x'.repeat(257)}],
    [{...criterion,secret:'not allowed'}]])assert.equal(validCriteria(x),false);
  assert.equal(validOperation({kind:'frame',projectId:FIXTURE_PROJECT,taskId:FIXTURE_TASK,expectedRevision:'1',
    description:'Synthetic',criteria:[criterion],closeoutRequirement:'none'}),false);
  const request={projectId:FIXTURE_PROJECT,operationId:T1,title:'Local test'};
  assert.equal(await disabledPersonalSync.listProjects({}),null);
  assert.equal(await disabledPersonalSync.create(request),null);
  assert.equal(await disabledPersonalSync.readCreateReceipt(request),null);
  assert.equal(await disabledPersonalSync.getTask({projectId:FIXTURE_PROJECT,taskId:FIXTURE_TASK}),null);
});
test('concurrent synthetic send or reconciliation is fenced; clear invalidates pending preview',async()=>{
  const outbox=new SessionOutbox('fixture');outbox.setEnabled(true);
  const fixture=new FixtureBaton();const e=await queue(outbox,create);
  const first=outbox.simulate(e.intent.operationId,fixture,signal());
  assert.equal(await outbox.simulate(e.intent.operationId,fixture,signal()),null);
  assert.equal((await first).state,'accepted');assert.equal(fixture.list().length,2);
  const pending=outbox.preview(create);outbox.clear();await assert.rejects(pending);
});

test('managed blocks inside closed or unclosed Markdown fenced code and frontmatter are never editable',()=>{
 const v1=planLink('',T1).append,v2=planMapping('','add',T1,()=>ID).text;
 for(const block of [v1,v2])for(const note of ['~~~markdown\n'+block+'~~~\n','\x60\x60\x60md\n'+block+'\x60\x60\x60\n','  ~~~~\n'+block+'  ~~~\n','---\n'+block+'---\n','~~~\n'+block]){
  assert.equal(inspectMappings(note).kind,'conflict');assert.equal(planMapping(note,'add',T2,()=>ID).kind,'conflict');assert.equal(planMapping(note,'unlink',T1,()=>ID).kind,'conflict');
 }
 for(const block of [v1,v2]){
  const valid='~~~markdown\nexample\n~~~\n\n'+block;
  assert.notEqual(inspectMappings(valid).kind,'conflict');assert.equal(planMapping(valid,'unlink',T1,()=>ID).kind,'change');
 }
});
test('patch output never exceeds readable note limit, including legacy upgrade and v2 extension',()=>{
 const limit=1_000_000;
 assert.equal(planLink('x'.repeat(limit),T1).kind,'conflict');assert.equal(planMapping('x'.repeat(limit),'add',T1,()=>ID).kind,'conflict');
 const small='x'.repeat(limit-1000),legacy=small+planLink(small,T1).append;
 const upgraded=apply(legacy,planMapping(legacy,'add',T2,()=>ID));assert.equal(inspectMappings(upgraded).kind,'mapped');
 const fullLegacy='x'.repeat(limit-legacy.length)+legacy;assert.equal(fullLegacy.length,limit);assert.equal(inspectMappings(fullLegacy).kind,'legacy');assert.equal(planMapping(fullLegacy,'add',T2,()=>ID).kind,'conflict');
 const mapped=apply(small,planMapping(small,'add',T1,()=>ID));const full='x'.repeat(limit-mapped.length)+mapped;
 assert.equal(full.length,limit);assert.equal(inspectMappings(full).kind,'mapped');assert.equal(planMapping(full,'add',T2,()=>ID).kind,'conflict');assert.equal(planMapping(full,'unlink',T1,()=>ID).kind,'change');
});
test('re-enrolling same observed file replaces stale row and duplicate file never steals original',()=>{
 const index=new MappingIndex(),original={},other={};
 assert.equal(index.observe({noteId:ID,taskIds:[T1]},original,'first'),true);
 assert.equal(index.observe({noteId:T2,taskIds:[T1]},other,'other'),true);
 assert.equal(index.observe({noteId:T2,taskIds:[T2]},original,'duplicate'),false);
 assert.deepEqual(index.list(),[{noteId:T2,path:'other',taskIds:[T1]}]);
 assert.equal(index.observe({noteId:ID,taskIds:[T1]},original,'first'),true);
 const another='dddddddd-dddd-4ddd-8ddd-dddddddddddd';assert.equal(index.observe({noteId:another,taskIds:[T2]},original,'re-enrolled'),true);
 assert.deepEqual(index.list().map(r=>r.noteId).sort(),[T2,another].sort());assert.equal(index.list().find(r=>r.noteId===another).path,'re-enrolled');
});
test('complete serialized entry wrapper counts toward exact queue limit and accepted list restores',async()=>{
 const q=new SessionOutbox('local');q.setEnabled(true);
 const bytes=v=>Buffer.byteLength(JSON.stringify(v));const max=1048576;
 const big={kind:'frame',projectId:FIXTURE_PROJECT,taskId:FIXTURE_TASK,expectedRevision:'unverified-local',description:'"'.repeat(4000),criteria:Array.from({length:8},(_,i)=>({criteria:'"'.repeat(499)+i,validationMethod:'manual',requiredArtifact:'"'.repeat(256)})),closeoutRequirement:'tests'};
 while(max-bytes(q.list())>25000)assert.ok(q.confirm(await q.preview(big)));
 const small={...big,description:'x',criteria:[{criteria:'x',validationMethod:'manual'}]};
 while(max-bytes(q.list())>4000)assert.ok(q.confirm(await q.preview(create)));
 const probe=await q.preview(small),entry={intent:probe,state:'local-draft',attempts:0,nextAttemptAt:0};const base=bytes([...q.list(),entry]);q.cancelPreview(probe.operationId);
 const padding=max-base+1;assert.ok(padding>=0&&padding<4000);
 const candidate=await q.preview({...small,description:'x'.repeat(1+padding)}),over={intent:candidate,state:'local-draft',attempts:0,nextAttemptAt:0};
 assert.equal(bytes([...q.list(),over]),max+1);assert.ok(bytes([...q.list(),candidate])<=max);assert.equal(q.confirm(candidate),null);q.cancelPreview(candidate.operationId);
 const exact=await q.preview({...small,description:'x'.repeat(padding)});assert.ok(q.confirm(exact));assert.equal(bytes(q.list()),max);
 assert.equal(await new SessionOutbox('local').restoreLocalDrafts(q.list()),true);
});
