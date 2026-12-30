const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const {webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {ConnectedSession}=require('../dist/test/connected.cjs');
const {PROPOSED_PROFILE:p,disabledPersonalSync}=require('../dist/test/contract.cjs');
const {planMapping}=require('../dist/test/mappings.cjs');
const projectId='11111111-1111-4111-8111-111111111111',taskId='22222222-2222-4222-8222-222222222222',noteId='33333333-3333-4333-8333-333333333333',child='44444444-4444-4444-8444-444444444444';
const binding={issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef:'d'.repeat(64),scopes:p.readScopes,tokenExpiresAt:new Date(Date.now()+120000).toISOString()};
const task={id:taskId,projectId,title:'Synthetic title not written to note',description:'Not copied',status:'inprogress',priority:'medium',ownerType:'human',revision:'a'.repeat(64)};
const dto={task,evidence:{items:[{id:child,kind:'test',verification:'pending',createdAt:new Date().toISOString(),verifiedAt:null}],nextOffset:null},decisions:{items:[{id:child,state:'pending',question:'Untrusted external prompt',questionTruncated:false,revision:'1'}],nextOffset:null},handoffs:{items:[],nextOffset:null}};
class Element{
 constructor(tag='div',opts={}){this.tag=tag;this.text=opts.text||'';this.children=[];this.events={};this.value='';this.disabled=false;}
 createEl(tag,opts={}){const e=new Element(tag,opts);this.children.push(e);return e;}empty(){this.children=[];this.text='';}
 setText(text){this.empty();this.text=text;}addEventListener(event,fn){this.events[event]=fn;}fire(){if(!this.disabled)this.events.click?.();}
 find(tag,text){if(this.tag===tag&&this.text===text)return this;for(const x of this.children){const match=x.find(tag,text);if(match)return match;}}
}
class Modal{constructor(app){this.app=app;this.titleEl=new Element();this.contentEl=new Element();}open(){this.onOpen();}close(){this.onClose();}}
class MarkdownView{}
const original=Module._load;Module._load=function(name,...args){return name==='obsidian'?{Modal,MarkdownView}:original.call(this,name,...args);};
const {ConnectedWritebackModal,planWriteback}=require('../dist/test/connected-writeback.cjs');Module._load=original;
const wait=async(fn)=>{for(let i=0;i<100;i++){const r=fn();if(r)return r;await new Promise(resolve=>setTimeout(resolve,5));}throw Error('UI fixture timed out');};
const mapped=(note='# Synthetic personal note\nOriginal content\n',id=noteId)=>{
 const plan=planMapping(note,'add',taskId,()=>id);assert.equal(plan.kind,'change');return note.slice(0,plan.from)+plan.text+note.slice(plan.to);
};
const session=async (getTask=async()=>structuredClone(dto),b=binding)=>ConnectedSession.open({...disabledPersonalSync,getSession:async()=>b,getTask});
test('separate status block exact mapping, no remote title/question/body, reject edited/copied/duplicate block',async()=>{
 const current=await session(),note=mapped(),ticket=await current.readback(projectId,taskId,noteId),tag=await current.readbackTag(ticket);
 const plan=await planWriteback(note,ticket,tag);assert.ok(plan);assert.equal(plan.from,note.length);
 const next=note+plan.text;assert.ok(next.startsWith(note));assert.match(next,/Evidence: .*pending/);assert.match(next,/Decision: .*pending/);
 assert.doesNotMatch(plan.text,/Untrusted external prompt|Synthetic title|Not copied/);
 const repeat=await planWriteback(next,ticket,tag);assert.ok(repeat);assert.equal(next.slice(repeat.from,repeat.to),repeat.text);
 assert.equal(await planWriteback(next.replace('Status: inprogress','Status: done'),ticket,tag),null);
 assert.equal(await planWriteback(next+'\n'+plan.text,ticket,tag),null);
 assert.equal(await planWriteback(mapped('# Other\n',child)+plan.text,ticket,tag),null);
 const foreign=await session(undefined,{...binding,bindingRef:'e'.repeat(64)});
 const other=await foreign.readback(projectId,taskId,noteId);assert.equal(await planWriteback(next,other,await foreign.readbackTag(other)),null);
});
test('writeback fresh child-row change denies even unchanged task revision; valid ticket consumed once',async()=>{
 let d=structuredClone(dto);const current=await session(async()=>structuredClone(d));
 const ticket=await current.readback(projectId,taskId,noteId);d.evidence.items[0].verification='verified';
 assert.equal(await current.verifyReadback(ticket),false);
 const fresh=await current.readback(projectId,taskId,noteId);assert.equal(await current.verifyReadback(fresh),true);
 assert.equal(await current.verifyReadback(fresh),false);
});
function fixture(note){
 const view=new MarkdownView(),file={path:'Synthetic.md'};
 const editor={value:note,writes:0,getValue(){return this.value;},offsetToPos(x){return x;},replaceRange(text,from,to){this.value=this.value.slice(0,from)+text+this.value.slice(to);this.writes++;}};
 view.file=file;view.editor=editor;
 const app={workspace:{getActiveViewOfType:()=>view}},local={observe:()=>true,index:{owns:()=>true}};
 return {app,local,selection:{view,file,path:file.path,editor,original:note},editor};
}
test('compiled selected-note modal explicit fetch/preview and apply; no remote data other than selected identifiers',async()=>{
 let reads=0;const current=await session(async(input)=>{reads++;assert.deepEqual(input,{projectId,taskId});return structuredClone(dto);});
 const f=fixture(mapped()),m=new ConnectedWritebackModal(f.app,f.selection,f.local,current);m.open();
 const field=m.contentEl.find('label','Current project UUID').children[0];field.value=projectId;
 m.contentEl.find('button','Fetch and preview linked task '+taskId).fire();
 const apply=await wait(()=>{const b=m.contentEl.find('button','Apply reviewed local status block');return b&&!b.disabled?b:null;});
 assert.equal(f.editor.writes,0);apply.fire();await wait(()=>f.editor.writes===1);assert.equal(reads,2);
 assert.ok(f.editor.value.startsWith(f.selection.original));assert.match(f.editor.value,/Snapshot only/);
});
test('compiled modal refuses changed editor after preview and after asynchronous remote recheck',async()=>{
 for(const delayed of [false,true]){
   let reads=0,finish;
   const current=await session(async()=>{reads++;if(reads===2&&delayed)await new Promise(r=>finish=r);return structuredClone(dto);});
   const f=fixture(mapped()),m=new ConnectedWritebackModal(f.app,f.selection,f.local,current);m.open();
   m.contentEl.find('label','Current project UUID').children[0].value=projectId;
   m.contentEl.find('button','Fetch and preview linked task '+taskId).fire();
   const apply=await wait(()=>{const b=m.contentEl.find('button','Apply reviewed local status block');return b&&!b.disabled?b:null;});
   if(delayed){apply.fire();await wait(()=>finish);f.editor.value+='Concurrent edit';finish();}
   else{f.editor.value+='Concurrent edit';apply.fire();}
   await wait(()=>m.contentEl.find('p','Remote or local state changed; nothing written. Preview again.'));
   assert.equal(f.editor.writes,0);assert.match(f.editor.value,/Concurrent edit/);
 }
});