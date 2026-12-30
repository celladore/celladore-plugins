const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {ConnectedSession}=require('../dist/test/connected.cjs');
const {PROPOSED_PROFILE:p,disabledPersonalSync}=require('../dist/test/contract.cjs');
const {inspectMappings}=require('../dist/test/mappings.cjs');
const projectId='11111111-1111-4111-8111-111111111111',taskId='22222222-2222-4222-8222-222222222222';
const task={id:taskId,projectId,title:'Selected synthetic idea',description:null,status:'todo',priority:'medium',ownerType:'human',revision:'a'.repeat(64)};
const binding={issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef:'d'.repeat(64),scopes:[...p.readScopes,p.createScope],tokenExpiresAt:new Date(Date.now()+120000).toISOString()};
class Element{
 constructor(tag='div',opts={}){this.tag=tag;this.text=opts.text||'';this.children=[];this.events={};this.value='';this.disabled=false;}
 createEl(tag,opts={}){const e=new Element(tag,opts);this.children.push(e);return e;}createDiv(){return this.createEl('div');}
 empty(){this.children=[];this.text='';}setText(text){this.empty();this.text=text;}addEventListener(event,fn){this.events[event]=fn;}
 fire(){if(!this.disabled)this.events.click?.();}
 find(tag,text){if(this.tag===tag&&this.text===text)return this;for(const x of this.children){const match=x.find(tag,text);if(match)return match;}}
}
class Modal{constructor(app){this.app=app;this.titleEl=new Element();this.contentEl=new Element();}open(){this.onOpen();}close(){this.onClose();}}
class MarkdownView{}
const original=Module._load;Module._load=function(name,...args){return name==='obsidian'?{Modal,MarkdownView}:original.call(this,name,...args);};
const {ConnectedCreateNoteModal}=require('../dist/test/connected-create-note.cjs');Module._load=original;
const wait=async(fn)=>{for(let i=0;i<100;i++){const r=fn();if(r)return r;await new Promise(resolve=>setTimeout(resolve,5));}throw Error('UI fixture timed out');};
function fixture(){
 const note='# Synthetic private note\nSelected synthetic idea\nUnselected text must never leave.\n';
 const view=new MarkdownView(),file={path:'Synthetic.md'},editor={value:note,writes:0,getValue(){return this.value;},getSelection(){return 'Selected synthetic idea';},offsetToPos(x){return x;},
 replaceRange(text,from,to){this.value=this.value.slice(0,from)+text+this.value.slice(to);this.writes++;}};
 view.file=file;view.editor=editor;
 const app={workspace:{getActiveViewOfType:()=>view}},local={observe:()=>true,changed:()=>{},index:{owns:()=>true,observe:()=>true}};
 return {app,local,selection:{view,file,path:file.path,editor,original:note},editor};
}
async function setup(overrides){
 const session=await ConnectedSession.open({...disabledPersonalSync,getSession:async()=>binding,
 listProjects:async()=>({items:[{id:projectId,name:'Synthetic project',status:'active'}],nextOffset:null}),...overrides});
 const f=fixture(),m=new ConnectedCreateNoteModal(f.app,f.selection,f.local,session);m.open();
 const title=m.contentEl.find('label','Task title (review before sending)').children[0];assert.equal(title.value,'');
 m.contentEl.find('button','Load current personal projects').fire();
 (await wait(()=>m.contentEl.find('button','Synthetic project ('+projectId+')'))).fire();
 m.contentEl.find('button','Use marked selection as title').fire();assert.equal(title.value,'Selected synthetic idea');
 m.contentEl.find('button','Preview title-only create').fire();
 const confirm=await wait(()=>m.contentEl.find('button','Confirm reviewed title create'));
 return {f,m,confirm,session};
}
test('compiled selected idea promotion: explicit preview, lost response, exact receipt and separate local link with one create',async()=>{
 let writes=0,reads=0,request;
 const {f,m,confirm}=await setup({create:async input=>{writes++;request=input;throw Error('synthetic lost response');},
  readCreateReceipt:async input=>{reads++;assert.deepEqual(input,request);return {status:'recorded',operationId:input.operationId,task};}});
 assert.equal(writes,0);assert.equal(f.editor.writes,0);confirm.fire();
 const reconcile=await wait(()=>m.contentEl.find('button','Read exact create receipt'));assert.equal(writes,1);assert.equal(reads,0);reconcile.fire();
 const apply=await wait(()=>m.contentEl.find('button','Apply reviewed local link'));assert.equal(reads,1);assert.equal(f.editor.writes,0);
 assert.deepEqual(Object.keys(request).sort(),['operationId','projectId','title']);assert.equal(request.title,'Selected synthetic idea');assert.equal(request.projectId,projectId);
 apply.fire();assert.equal(f.editor.writes,1);assert.ok(f.editor.value.startsWith(f.selection.original));assert.deepEqual(inspectMappings(f.editor.value).value.taskIds,[taskId]);assert.equal(writes,1);
});
test('compiled create note changed before confirmation sends nothing',async()=>{
 let writes=0;const {f,m,confirm}=await setup({create:async()=>{writes++;return null;}});
 f.editor.value+='New user edit';confirm.fire();await wait(()=>m.contentEl.find('p','Local note or preview changed; nothing sent.'));
 assert.equal(writes,0);assert.equal(f.editor.writes,0);m.close();
});
test('compiled create succeeded after concurrent note edit: confirmed ID visible, local apply unavailable, no repeat',async()=>{
 let writes=0,finish;
 const {f,m,confirm}=await setup({create:async input=>{writes++;await new Promise(resolve=>finish=resolve);return {status:'created',operationId:input.operationId,task};}});
 confirm.fire();await wait(()=>finish);f.editor.value+='Concurrent user edit';finish();
 await wait(()=>m.contentEl.find('p','Server-confirmed task '+taskId+'. Local link has not been written.'));
 assert.equal(f.editor.writes,0);assert.equal(m.contentEl.find('button','Apply reviewed local link'),undefined);
 m.contentEl.find('button','Preview title-only create').fire();assert.equal(writes,1);m.close();
});
test('compiled selected note change during asynchronous bootstrap blocks create immediately before dispatch',async()=>{
 let loads=0,writes=0,finish;
 const {f,m,confirm}=await setup({getSession:async()=>{
   if(++loads===4)await new Promise(resolve=>finish=resolve);return binding;
 },create:async()=>{writes++;return null;}});
 // open bootstrap + pre/post project read = three; fourth is confirm preflight.
 confirm.fire();await wait(()=>finish);
 f.editor.value+='Concurrent pre-dispatch note edit';finish();
 await wait(()=>m.contentEl.find('p','Preview expired or current local approval unavailable. Nothing sent.'));
 assert.equal(writes,0);assert.equal(f.editor.writes,0);m.close();
});
test('compiled explicit cancel during asynchronous bootstrap revokes the pending approval before dispatch',async()=>{
 let loads=0,writes=0,finish;
 const {m,confirm}=await setup({getSession:async()=>{
   if(++loads===4)await new Promise(resolve=>finish=resolve);return binding;
 },create:async()=>{writes++;return null;}});
 confirm.fire();await wait(()=>finish);
 m.contentEl.find('button','Cancel preview').fire();finish();
 await wait(()=>m.contentEl.find('p','Preview expired or current local approval unavailable. Nothing sent.'));
 assert.equal(writes,0);m.close();
});