const test=require('node:test');
const assert=require('node:assert/strict');
const {SessionOutbox,FIXTURE_PROJECT}=require('../dist/test/workbench.cjs');
const {LocalArchive,sealDrafts,unsealDrafts}=require('../dist/test/vault-archive.cjs');
const pass='Synthetic passphrase never a credential';
const title='Private synthetic selected title';
const op={kind:'create',projectId:FIXTURE_PROJECT,title};
async function draft(){const q=new SessionOutbox('local');q.setEnabled(true);assert.ok(q.confirm(await q.preview(op)));return q;}
function store(){let value=null;return {load:async()=>structuredClone(value),save:async(next)=>{value=structuredClone(next);}};}
test('encrypted archive at rest is explicit, randomized, authenticated and restore is review-only',async()=>{
 const source=await draft(),disk=store(),archive=new LocalArchive(disk,source);
 assert.equal(await disk.load(),null);assert.equal(await archive.save(pass),true);
 const saved=await disk.load();assert.ok(!JSON.stringify(saved).includes(title));assert.ok(!JSON.stringify(saved).includes(pass));
 const another=await sealDrafts(source.list(),pass);assert.notEqual(saved.salt,another.salt);assert.notEqual(saved.iv,another.iv);assert.notEqual(saved.ciphertext,another.ciphertext);
 assert.equal(await archive.save(pass),false);assert.deepEqual(await disk.load(),saved);
 const clean=new SessionOutbox('local'),restore=new LocalArchive(disk,clean);
 assert.equal(await restore.restore('Wrong synthetic passphrase'),false);assert.deepEqual(clean.list(),[]);
 assert.equal(await restore.restore(pass),true);assert.deepEqual(clean.list(),source.list());assert.equal(clean.enabled,false);
 assert.equal(await restore.restore(pass),false);assert.equal(await restore.erase(),true);assert.equal(await disk.load(),null);
});
test('tampered, malformed, unsupported, oversized envelopes and invalid/expired or synthetic entries fail closed',async()=>{
 const q=await draft(),valid=await sealDrafts(q.list(),pass);
 for(const invalid of [{...valid,version:2},{...valid,iterations:1},{...valid,extra:'x'},{...valid,ciphertext:(parseInt(valid.ciphertext.slice(0,2),16)^1).toString(16).padStart(2,'0')+valid.ciphertext.slice(2)},{...valid,iv:(parseInt(valid.iv.slice(0,2),16)^1).toString(16).padStart(2,'0')+valid.iv.slice(2)},{...valid,ciphertext:'00'.repeat(1048593)}])await assert.rejects(unsealDrafts(invalid,pass));
 const entry=q.list()[0];const rejected=[{...entry,state:'pending'},{...entry,intent:{...entry.intent,createdAt:0}},{...entry,intent:{...entry.intent,digest:'0'.repeat(64)}},{...entry,intent:{...entry.intent,scope:{issuer:'synthetic-fixture'}}}];
 for(const value of rejected)await assert.rejects(sealDrafts([value],pass));
 await assert.rejects(sealDrafts([entry,entry],pass));
});
test('restoration or saving is fenced during clear, concurrent actions, and storage failure',async()=>{
 const q=await draft(),disk=store(),a=new LocalArchive(disk,q);
 const first=a.save(pass);assert.equal(await a.save(pass),false);assert.equal(await first,true);
 const clean=new SessionOutbox('local'),b=new LocalArchive(disk,clean),restoring=b.restore(pass);clean.clear();assert.equal(await restoring,false);assert.deepEqual(clean.list(),[]);
 const failed=new LocalArchive({load:async()=>null,save:async()=>{throw Error('synthetic failure');}},q);assert.equal(await failed.save(pass),false);
});

test('explicit removal clears malformed archive and unlocks future save without weakening restore validation',async()=>{
 const q=await draft(),disk=store(),a=new LocalArchive(disk,q);
 const valid=await sealDrafts(q.list(),pass),damaged={...valid,ciphertext:valid.ciphertext.slice(0,-1)};
 await disk.save(damaged);assert.equal(await a.restore(pass),false);assert.equal(await a.save(pass),false);assert.deepEqual(await disk.load(),damaged);
 assert.equal(await a.erase(),true);assert.equal(await disk.load(),null);assert.equal(await a.save(pass),true);
 let unreadable=true,value=null;
 const brokenStore={load:async()=>{if(unreadable)throw SyntaxError('Synthetic damaged JSON');return value;},save:async(next)=>{unreadable=false;value=next;}};
 const broken=new LocalArchive(brokenStore,q);assert.equal(await broken.restore(pass),false);assert.equal(await broken.save(pass),false);assert.equal(unreadable,true);
 assert.equal(await broken.erase(),true);assert.equal(await brokenStore.load(),null);assert.equal(await broken.save(pass),true);
 const unwritable=new LocalArchive({load:async()=>damaged,save:async()=>{throw Error('Synthetic denied storage');}},q);assert.equal(await unwritable.erase(),false);
});

test('expired local draft is marked, remains discardable and no longer blocks fresh encrypted archive',async()=>{
 let now=Date.now()-86400000;const q=new SessionOutbox('local',()=>now);q.setEnabled(true);
 const expired=q.confirm(await q.preview({...op,title:'Expired synthetic draft'}));assert.ok(expired);
 now=Date.now();const fresh=q.confirm(await q.preview(op));assert.ok(fresh);
 assert.equal(q.list()[0].state,'expired');assert.equal(q.list()[1].state,'local-draft');
 const disk=store(),a=new LocalArchive(disk,q);assert.equal(await a.save(pass),true);
 const contents=await unsealDrafts(await disk.load(),pass);assert.deepEqual(contents,[fresh]);assert.equal(q.discard(expired.intent.operationId),true);
});
