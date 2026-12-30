const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {ConnectedSession}=require('../dist/test/connected.cjs');
const {PROPOSED_PROFILE:p,disabledPersonalSync}=require('../dist/test/contract.cjs');
class Element{
 constructor(tag='div',opts={}){this.tag=tag;this.text=opts.text||'';this.children=[];this.events={};this.value=opts.value||'';this.disabled=false;}
 createEl(tag,opts={}){const e=new Element(tag,opts);this.children.push(e);return e;}
 createDiv(){return this.createEl('div');}addClass(){}empty(){this.children=[];this.text='';}
 setText(text){this.empty();this.text=text;}addEventListener(event,fn){this.events[event]=fn;}
 fire(event='click'){if(!this.disabled)this.events[event]?.();}
 find(tag,text){if(this.tag===tag&&this.text===text)return this;for(const x of this.children){const match=x.find(tag,text);if(match)return match;}}
}
class Modal {constructor(app){this.app=app;this.titleEl=new Element();this.contentEl=new Element();}open(){this.onOpen();}close(){this.onClose();}}
const previous=Module._load;Module._load=function(name,...args){return name==='obsidian'?{Modal}:previous.call(this,name,...args);};
const {ConnectedWorkflowModal}=require('../dist/test/connected-view.cjs');Module._load=previous;
const wait=async(fn)=>{for(let i=0;i<100;i++){const r=fn();if(r)return r;await new Promise(resolve=>setTimeout(resolve,5));}throw Error('UI fixture timed out');};
const projectId='11111111-1111-4111-8111-111111111111',taskId='22222222-2222-4222-8222-222222222222';
const task={id:taskId,projectId,title:'Synthetic title',description:null,status:'todo',priority:'medium',ownerType:'human',revision:'a'.repeat(64)};
const binding={issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef:'d'.repeat(64),scopes:[...p.readScopes,p.createScope],tokenExpiresAt:new Date(Date.now()+120000).toISOString()};
test('compiled candidate modal with no session shows explicit unavailable and no active command',()=>{
 const m=new ConnectedWorkflowModal({},null);m.open();
 assert.ok(m.contentEl.find('p','Connected workflow is unavailable. Native Identity registration, authenticated transport and current Baton admission are not enabled.'));
 assert.equal(m.contentEl.find('button','Load current personal projects'),undefined);
});
test('compiled connected workflow fixture requires explicit selected project, typed title and exact confirmation',async()=>{
 let calls=0,receiptInput;
 const port={...disabledPersonalSync,getSession:async()=>binding,listProjects:async()=>({items:[{id:projectId,name:'Synthetic project',status:'active'}],nextOffset:null}),
 create:async(input)=>{calls++;receiptInput=input;return {status:'created',operationId:input.operationId,task};}};
 const session=await ConnectedSession.open(port);
 const m=new ConnectedWorkflowModal({},session);m.open();
 m.contentEl.find('button','Load current personal projects').fire();
 const project=await wait(()=>m.contentEl.find('button','Synthetic project ('+projectId+')'));project.fire();
 const field=await wait(()=>m.contentEl.find('label','New task title (typed explicitly, not copied from notes)'));field.children[0].value='Synthetic title';
 m.contentEl.find('button','Preview title-only task').fire();
 let confirm=await wait(()=>m.contentEl.find('button','Confirm this exact remote action'));assert.equal(calls,0);
 m.contentEl.find('button','Cancel preview').fire();assert.equal(calls,0);
 m.contentEl.find('button','Preview title-only task').fire();
 confirm=await wait(()=>m.contentEl.find('button','Confirm this exact remote action'));confirm.fire();
 await wait(()=>calls===1&&m.contentEl.find('p','Server-confirmed receipt. Reload current task before another action.'));
 assert.deepEqual(Object.keys(receiptInput).sort(),['operationId','projectId','title']);
 assert.equal(receiptInput.projectId,projectId);assert.equal(receiptInput.title,'Synthetic title');
 assert.equal(m.contentEl.find('button','Preview title-only task').disabled,true);
 m.close();
});
test('expired local preview is rejected, not trapped in receipt-only screen',async()=>{
 let now=1000,writes=0;
 const session=await ConnectedSession.open({...disabledPersonalSync,getSession:async()=>({...binding,tokenExpiresAt:new Date(300000).toISOString()}),
 listProjects:async()=>({items:[{id:projectId,name:'Synthetic project',status:'active'}],nextOffset:null}),
 create:async()=>{writes++;return null;}},()=>now);
 const m=new ConnectedWorkflowModal({},session);m.open();
 m.contentEl.find('button','Load current personal projects').fire();
 (await wait(()=>m.contentEl.find('button','Synthetic project ('+projectId+')'))).fire();
 const field=await wait(()=>m.contentEl.find('label','New task title (typed explicitly, not copied from notes)'));field.children[0].value='Synthetic title';
 m.contentEl.find('button','Preview title-only task').fire();
 const confirm=await wait(()=>m.contentEl.find('button','Confirm this exact remote action'));
 now=122000;confirm.fire();
 await wait(()=>m.contentEl.find('p','Preview expired or current local approval unavailable. Nothing sent. Review again.'));
 assert.equal(writes,0);assert.equal(m.contentEl.find('button','Read exact receipt (no retry)'),undefined);
 assert.equal(m.contentEl.find('button','Preview title-only task').disabled,false);m.close();
});
test('connected selection follows explicit cursor and redacts confidential data on close',async()=>{
 const fetched=[];
 const port={...disabledPersonalSync,getSession:async()=>binding,listProjects:async q=>{
  fetched.push(q.offset);return q.offset===20?{items:[{id:projectId,name:'Synthetic second page',status:'active'}],nextOffset:null}:{items:[],nextOffset:20};
 }};
 const session=await ConnectedSession.open(port),m=new ConnectedWorkflowModal({},session);m.open();
 m.contentEl.find('button','Load current personal projects').fire();
 (await wait(()=>m.contentEl.find('button','Next project page'))).fire();
 await wait(()=>m.contentEl.find('button','Synthetic second page ('+projectId+')'));
 assert.deepEqual(fetched,[0,20]);session.close();
 assert.ok(m.contentEl.find('p','Current session unavailable. Previously displayed remote data was cleared. Reopen only after current authorization.'));
 assert.equal(m.contentEl.find('button','Synthetic second page ('+projectId+')'),undefined);m.close();
});
test('edited form after preview invalidates old confirmation and requires a fresh exact review',async()=>{
 let calls=0,titleSent='';
 const port={...disabledPersonalSync,getSession:async()=>binding,listProjects:async()=>({items:[{id:projectId,name:'Synthetic project',status:'active'}],nextOffset:null}),
 create:async input=>{calls++;titleSent=input.title;return {status:'created',operationId:input.operationId,task};}};
 const session=await ConnectedSession.open(port),m=new ConnectedWorkflowModal({},session);m.open();
 m.contentEl.find('button','Load current personal projects').fire();
 (await wait(()=>m.contentEl.find('button','Synthetic project ('+projectId+')'))).fire();
 const title=await wait(()=>m.contentEl.find('label','New task title (typed explicitly, not copied from notes)').children[0]);
 title.value='Old reviewed title';m.contentEl.find('button','Preview title-only task').fire();
 const stale=await wait(()=>m.contentEl.find('button','Confirm this exact remote action'));
 title.value='New reviewed title';title.fire('input');stale.fire();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,0);m.contentEl.find('button','Preview title-only task').fire();
 const current=await wait(()=>m.contentEl.find('button','Confirm this exact remote action'));current.fire();await wait(()=>calls===1);
 assert.equal(titleSent,'New reviewed title');m.close();
});