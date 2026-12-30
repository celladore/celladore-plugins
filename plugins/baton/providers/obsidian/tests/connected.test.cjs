const test=require('node:test'),assert=require('node:assert/strict');
const {createHash,webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {ConnectedSession}=require('../dist/test/connected.cjs');
const {proposedHttpPort}=require('../dist/test/connected-http.cjs');
const {prepareNativeAuthorization}=require('../dist/test/native-auth.cjs');
const {PROPOSED_PROFILE:p,disabledPersonalSync}=require('../dist/test/contract.cjs');
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);

const projectId=id(5),taskId=id(6),operationId=id(7),admissionId=id(8),entityId=id(9);
const task={id:taskId,projectId,title:'Synthetic task',description:null,status:'todo',priority:'medium',ownerType:'human',revision:'a'.repeat(64)};
const req={projectId,taskId,operationId,expectedRevision:task.revision};
const create={kind:'create',request:{projectId,operationId,title:'Synthetic task'}};
const record=(status='recorded')=>({status,operationId,task});
const allScopes=[...p.readScopes,p.createScope,p.frameScope,p.selfClaimScope,p.delegateScope,p.decisionResolveScope,p.evidenceVerifyScope,p.closeScope];
const binding=(grantedScopes=allScopes)=>({issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef:'d'.repeat(64),scopes:grantedScopes,tokenExpiresAt:new Date(120000).toISOString()});
function make(overrides={},grantedScopes=allScopes,now=()=>1000){
 return ConnectedSession.open({...disabledPersonalSync,getSession:async()=>binding(grantedScopes),...overrides},now);
}
test('dedicated scope exact and read-only cannot preview mutation',async()=>{
 const current=await make({},p.readScopes);assert.equal(await current.preview(create),null);
 assert.equal(await make({getSession:async()=>({...binding(),issuer:'https://identity.mystira.app/'})}),null);
 assert.equal(await make({},['baton.tasks.read','baton.space.owner.read','unknown']),null);
});
test('one exact preview, concurrent confirmation cannot duplicate mutation',async()=>{
 let calls=0;const current=await make({create:async()=>{calls++;return record('created');}});
 const preview=await current.preview(create);assert.ok(preview);
 assert.equal(await current.confirm({...preview,mutation:{...create,request:{...create.request,title:'Changed'}}}),null);
 const [a,b]=await Promise.all([current.confirm(preview),current.confirm(preview)]);
 assert.equal(calls,1);assert.equal([a,b].filter(x=>x?.state==='recorded').length,1);
 assert.equal(await current.preview(create),null);
});
test('timeout is uncertain; read-only exact receipt lookup, never retry',async()=>{
 let writes=0,reads=0;const current=await make({create:async()=>{writes++;throw Error('synthetic timeout');},
 readCreateReceipt:async input=>{assert.deepEqual(input,create.request);reads++;return reads===1?null:record();}});
 const preview=await current.preview(create);
 assert.equal((await current.confirm(preview)).state,'uncertain');
 assert.equal((await current.reconcile(operationId)).state,'uncertain');
 assert.equal((await current.reconcile(operationId)).state,'recorded');
 assert.equal(await current.reconcile(operationId),null);assert.equal(writes,1);assert.equal(reads,2);
});
test('conflict is explicit, no implicit retry; wrong task and wrong operation are uncertain',async()=>{
 let calls=0;const current=await make({frame:async()=>{calls++;return {...record('conflict'),task:{...task,revision:'b'.repeat(64)}};}});
 const frame={kind:'frame',request:{...req,description:'Synthetic criteria',criteria:[{criteria:'Tests green',validationMethod:'automated_test'}],closeoutRequirement:'tests'}};
 const preview=await current.preview(frame);assert.equal((await current.confirm(preview)).state,'conflict');assert.equal(calls,1);
 assert.equal(await current.reconcile(operationId),null);
 const wrong=await make({create:async()=>({...record('created'),operationId:id(8)})});
 assert.equal((await wrong.confirm(await wrong.preview(create))).state,'uncertain');
 const cross=await make({create:async()=>({...record('created'),task:{...task,projectId:id(8)}})});
 assert.equal((await cross.confirm(await cross.preview(create))).state,'uncertain');
});
test('read scoped bounded projections, reject extra raw URL, foreign project, secret',async()=>{
 const dto={task,evidence:{items:[{id:entityId,kind:'test',verification:'pending',createdAt:new Date().toISOString(),verifiedAt:null}],nextOffset:null},decisions:{items:[],nextOffset:null},handoffs:{items:[],nextOffset:null}};
 let current=await make({getTask:async input=>{assert.deepEqual(input,{projectId,taskId});return dto;}});
 assert.deepEqual(await current.read(projectId,taskId),dto);
 current=await make({getTask:async()=>({...dto,evidence:{items:[{...dto.evidence.items[0],uri:'https://example.invalid/private'}],nextOffset:null}})});
 assert.equal(await current.read(projectId,taskId),null);
 current=await make({getTask:async()=>({...dto,task:{...task,projectId:id(8)}})});
 assert.equal(await current.read(projectId,taskId),null);
 assert.equal(await current.read(projectId,taskId,{note:'Secret'}),null);
});
test('delegation selects current scoped admitted agent and receipt exposes no lease/key',async()=>{
 const current=await make({listAdmittedAgents:async()=>({items:[{admissionId,label:'Synthetic agent',expiresAt:new Date(10000).toISOString()}]}),
 delegateTask:async input=>{assert.deepEqual(input,{...req,admissionId});return {...record('delegated'),delegationId:entityId};}});
 assert.equal((await current.admittedAgents(projectId))[0].admissionId,admissionId);
 const preview=await current.preview({kind:'delegate',request:{...req,admissionId}});
 assert.deepEqual(await current.confirm(preview),{state:'recorded',operationId,task,delegationId:entityId});
});
test('owner decision and evidence are separate exact child revision; extra credential denied',async()=>{
 const child={action:'evidence_verify',entityId,state:'verified',revision:'b'.repeat(64),criterionId:id(8)};
 const m={kind:'verify',request:{...req,evidenceId:entityId,choice:'pass',rationale:'Synthetic manual check',observedDigestSha256:'c'.repeat(64)}};
 const current=await make({getOwnerAction:async()=>child,verifyOwnerEvidence:async()=>({status:'verified',operationId,context:child})});
 assert.deepEqual(await current.readOwnerAction({projectId,taskId,entityId,action:'evidence_verify'}),child);
 assert.equal(await current.preview({...m,request:{...m.request,leaseToken:'secret'}}),null);
 assert.equal((await current.confirm(await current.preview(m))).context.entityId,entityId);
});
test('expired preview or closed during read/receipt cannot expose data',async()=>{
 let n=1000,finish;const current=await make({create:()=>new Promise(resolve=>finish=resolve)},allScopes,()=>n);
 const preview=await current.preview(create);const reply=current.confirm(preview);
 while(!finish)await new Promise(r=>setImmediate(r));current.close();finish(record('created'));
 assert.equal((await reply).state,'uncertain');
 const expired=await make({create:async()=>{throw Error('should not call');}},allScopes,()=>n);
 const old=await expired.preview(create);n=120000;assert.equal(await expired.confirm(old),null);
});
test('changed opaque binding before or after operation clears session and denies response',async()=>{
 let count=0,writes=0;const before=await make({getSession:async()=>({...binding(),bindingRef:++count===1?'d'.repeat(64):'e'.repeat(64)}),create:async()=>{writes++;return record('created');}});
 assert.equal(await before.confirm(await before.preview(create)),null);assert.equal(writes,0);
 count=0;const after=await make({getSession:async()=>({...binding(),bindingRef:++count<=2?'d'.repeat(64):'e'.repeat(64)}),create:async()=>{writes++;return record('created');}});
 assert.equal((await after.confirm(await after.preview(create))).state,'uncertain');assert.equal(writes,1);assert.equal(await after.reconcile(operationId),null);
});
test('proposed HTTP exact route, cookie/redirect disabled, bounded response and no retries',async()=>{
 let calls=0;
 const transport=proposedHttpPort('synthetic-token',10000,async(url,options)=>{
   calls++;assert.equal(url,p.resource);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
   assert.equal(options.headers.Authorization,'Bearer synthetic-token');assert.deepEqual(JSON.parse(options.body),{operation:'listProjects',input:{}});
   return new Response(JSON.stringify({result:{items:[],nextOffset:null}}),{headers:{'content-type':'application/json','cache-control':'no-store'}});
 },()=>1000);
 assert.equal(await transport.port.listProjects({note:'Never send selected note'}),null);
 assert.deepEqual(await transport.port.listProjects({}),{items:[],nextOffset:null});
 transport.close();assert.equal(await transport.port.listProjects({}),null);assert.equal(calls,1);
 for(const response of [
   new Response('{}',{status:503}),new Response(JSON.stringify({result:{items:[]}}),{headers:{'content-type':'application/json'}}),
   new Response(JSON.stringify({result:'x'.repeat(512*1024)}),{headers:{'content-type':'application/json','cache-control':'no-store'}})
 ]){const t=proposedHttpPort('synthetic-token',10000,async()=>response,()=>1000);assert.equal(await t.port.listProjects({}),null);}
});
test('native profile uses exact loopback, S256 and one-use state; no implicit network',async()=>{
 const auth=await prepareNativeAuthorization(23456,p.readScopes,()=>1000);
 const url=new URL(auth.authorizeUrl);assert.equal(url.origin,'https://identity.celladoresystems.com');assert.equal(url.pathname,'/connect/authorize');
 assert.equal(url.searchParams.get('resource'),p.resource);assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 assert.equal(url.searchParams.get('redirect_uri'),auth.redirectUri);
 const params=new URLSearchParams({code:'synthetic-code',iss:p.issuer,state:url.searchParams.get('state')});
 assert.equal(auth.consume(auth.redirectUri+'?state=wrong'),null);
 assert.equal(auth.consume(auth.redirectUri.replace('127.0.0.1','127.1')+'?'+params),null);
 const form=auth.consume(auth.redirectUri+'?'+params);assert.ok(form);
 assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'),url.searchParams.get('code_challenge'));
 assert.equal(form.has('client_secret'),false);assert.equal(auth.consume(auth.redirectUri+'?'+params),null);
});
test('matching callback wrong issuer or duplicate code consumes transaction and denies',async()=>{
 const auth=await prepareNativeAuthorization(23457,p.readScopes,()=>1000);
 const state=new URL(auth.authorizeUrl).searchParams.get('state');
 const wrong=new URLSearchParams({code:'code',iss:'https://wrong.invalid/',state});
 assert.equal(auth.consume(auth.redirectUri+'?'+wrong),null);
 wrong.set('iss',p.issuer);assert.equal(auth.consume(auth.redirectUri+'?'+wrong),null);
});
test('approval deadline crossing during current bootstrap cannot send a mutation',async()=>{
 let n=1000,count=0,writes=0;
 const current=await make({getSession:async()=>{if(++count===2)n=122000;return {...binding(),tokenExpiresAt:new Date(300000).toISOString()};},create:async()=>{writes++;return record('created');}},allScopes,()=>n);
 const preview=await current.preview(create);assert.equal(preview.expiresAt,121000);
 assert.equal(await current.confirm(preview),null);assert.equal(writes,0);assert.deepEqual(current.pendingReceipts(),[]);
 assert.equal(await current.reconcile(operationId),null);
});
test('preserve bounded continuation metadata and deny nonadvancing cursor',async()=>{
 const current=await make({listProjects:async q=>({items:[{id:projectId,name:'Synthetic project',status:'active'}],nextOffset:q.offset===20?null:20}),
 listTasks:async q=>({items:[{id:taskId,projectId,title:task.title,status:task.status,priority:task.priority}],nextOffset:q.offset??0})});
 assert.equal((await current.listProjects()).nextOffset,20);
 assert.equal((await current.listProjects({offset:20})).nextOffset,null);
 assert.equal(await current.listTasks(projectId,{offset:20}),null);
});