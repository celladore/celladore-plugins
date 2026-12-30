const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {ConnectedSession}=require('../dist/test/connected.cjs'),{ReceiptArchive}=require('../dist/test/receipt-archive.cjs');
const {PROPOSED_PROFILE:p,disabledPersonalSync}=require('../dist/test/contract.cjs');
const id='11111111-1111-4111-8111-111111111111',taskId='22222222-2222-4222-8222-222222222222',operationId='33333333-3333-4333-8333-333333333333';
const m={kind:'create',request:{projectId:id,operationId,title:'Synthetic private recovery title'}};
const task={id:taskId,projectId:id,title:m.request.title,description:null,status:'todo',priority:'medium',ownerType:'human',revision:'a'.repeat(64)};
const pass='synthetic strong recovery passphrase 007';
function make(clock,overrides={},bindingRef='d'.repeat(64)){
 return ConnectedSession.open({...disabledPersonalSync,getSession:async()=>({issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef,
 scopes:[...p.readScopes,p.createScope],tokenExpiresAt:new Date(clock()+120000).toISOString()}),...overrides},clock);
}
test('actual durable isolated file encrypted before dispatch, fresh session restores exact receipt only after response loss',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'baton-receipt-fixture-')),file=path.join(dir,'receipt.json');
 const store={load:async()=>{try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}},
 create:async(value)=>{try{await fs.writeFile(file,JSON.stringify(value),{flag:'wx'});return true;}catch(e){if(e.code==='EEXIST')return false;throw e;}}};
 let writes=0,reads=0,n=1000;
 try{
  const current=await make(()=>n,{create:async input=>{writes++;assert.deepEqual(input,m.request);throw Error('synthetic response loss');}});
  const preview=await current.preview(m);assert.ok(preview);
  const archive=new ReceiptArchive(store,current);
  assert.equal(await archive.saveBeforeConfirm(preview,pass),true);
  assert.equal(await archive.saveBeforeConfirm(preview,pass),false);assert.equal(writes,0);
  const serialized=await fs.readFile(file,'utf8');assert.doesNotMatch(serialized,/Synthetic private recovery title|synthetic strong recovery|33333333|bindingRef|access_token/);
  assert.equal((await current.confirm(preview)).state,'uncertain');assert.equal(writes,1);current.close();
  n+=5000;const fresh=await make(()=>n,{create:async()=>{writes++;return null;},readCreateReceipt:async input=>{reads++;assert.deepEqual(input,m.request);return {status:'recorded',operationId,task};}});
  const recovery=new ReceiptArchive(store,fresh);
  assert.equal(await recovery.restoreForReceiptOnly('wrong passphrase 1234'),false);
  assert.equal(await recovery.restoreForReceiptOnly(pass),true);assert.equal(reads,0);
  assert.equal(await fresh.preview(m),null);assert.equal((await fresh.reconcile(operationId)).state,'recorded');
  assert.equal(writes,1);assert.equal(reads,1);
  const wrong=await make(()=>n,{},'e'.repeat(64));assert.equal(await new ReceiptArchive(store,wrong).restoreForReceiptOnly(pass),false);
  n+=86400000;const expired=await make(()=>n);assert.equal(await new ReceiptArchive(store,expired).restoreForReceiptOnly(pass),false);
  const tampered=JSON.parse(serialized);tampered.ciphertext=(tampered.ciphertext[0]==='0'?'1':'0')+tampered.ciphertext.slice(1);await fs.writeFile(file,JSON.stringify(tampered));
  const denied=await make(()=>n);assert.equal(await new ReceiptArchive(store,denied).restoreForReceiptOnly(pass),false);
 }finally{await fs.unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e;});await fs.rmdir(dir);}
});
test('prepared recovery with no ever-sent operation cannot submit after restart',async()=>{
 let saved=null,writes=0,reads=0,n=1000;
 const store={load:async()=>saved,create:async value=>{if(saved)return false;saved=structuredClone(value);return true;}};
 const one=await make(()=>n,{create:async()=>{writes++;return null;}});
 const preview=await one.preview(m);assert.equal(await new ReceiptArchive(store,one).saveBeforeConfirm(preview,pass),true);one.cancel(operationId);one.close();
 n+=1000;const two=await make(()=>n,{create:async()=>{writes++;return null;},readCreateReceipt:async()=>{reads++;return null;}});
 assert.equal(await new ReceiptArchive(store,two).restoreForReceiptOnly(pass),true);
 assert.equal(await two.preview(m),null);assert.equal((await two.reconcile(operationId)).state,'uncertain');assert.equal(writes,0);assert.equal(reads,1);
});