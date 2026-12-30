const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const waitFor=async(check)=>{for(let i=0;i<100;i++){const value=check();if(value)return value;await new Promise(r=>setTimeout(r,5));}throw Error('Expected UI change not observed');};
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
// Synthetic editor/vault host only. No Obsidian app or actual vault path.
class Element {
  constructor(tag='div',opts={}){this.tag=tag;this.text=opts.text||'';this.children=[];this.events={};this.value='';this.disabled=false;this.checked=false;}
  createEl(tag,opts={}){const el=new Element(tag,opts);this.children.push(el);return el;}
  createDiv(opts={}){return this.createEl('div',opts);}
  createSpan(opts={}){return this.createEl('span',opts);}
  addClass(){}
  empty(){this.children=[];}
  setText(text){this.text=text;}
  focus(){}
  addEventListener(event,fn){this.events[event]=fn;}
  fire(event){if(!this.disabled)this.events[event]?.();}
  find(tag,text){if(this.tag===tag&&(text===undefined||this.text===text))return this;for(const child of this.children){const found=child.find(tag,text);if(found)return found;}}
}
const notices=[];
let modal;
class Modal {
  constructor(app){this.app=app;this.contentEl=new Element();this.titleEl=new Element('h2');}
  // Like Obsidian 1.16: open() records the document text selection on the
  // modal's own `selection` property before onOpen runs.
  open(){this.shouldRestoreSelection=true;this.selection={rangeCount:0};modal=this;this.onOpen();}
  close(){this.onClose();}
}
class TFile{constructor(path){this.path=path;}}
class MarkdownView{
  constructor(path,text){
    this.file=new TFile(path);
    this.editor={
      value:text,writes:0,
      getValue(){return this.value;},
      getSelection(){return 'Marked synthetic excerpt';},
      offsetToPos(offset){return offset;},
      replaceRange(text,from,to){
        assert.ok(from>=0&&to>=from&&to<=this.value.length);
        this.value=this.value.slice(0,from)+text+this.value.slice(to);this.writes++;
      }
    };
  }
}
class ItemView {constructor(leaf){this.app=leaf.app;this.contentEl=new Element();}}
class Plugin {
  constructor(app){this.app=app;this.commands={};this.views={};}
  addCommand(command){this.commands[command.id]=command;}
  registerView(type,factory){this.views[type]=factory;}
  addRibbonIcon(){}
  async loadData(){return structuredClone(this.app.fixturePluginData??null);}
  async saveData(value){this.app.fixturePluginData=structuredClone(value);}
}
class Notice {constructor(message){notices.push(message);}}
const originalLoad=Module._load;
Module._load=function(name,parent,isMain){
  if(name==='obsidian')return {Plugin,Modal,Notice,TFile,MarkdownView,ItemView};
  return originalLoad.apply(this,arguments);
};
const Baton=require('../dist/package/main.js').default;
Module._load=originalLoad;
function host(note='Synthetic private note\n') {
  const view=new MarkdownView('Synthetic.md',note);
  let active=view;
  const app={workspace:{getActiveViewOfType:()=>active,getLeavesOfType:()=>[],getRightLeaf:()=>null}};
  const plugin=new Baton(app);plugin.onload();
  const select=(v)=>{active=v;};
  function command(name) {plugin.commands[name].editorCallback(view.editor,view);return modal;}
  return {view,select,command,plugin,app};
}
function preview(dialog,task=id){
  const input=dialog.contentEl.find('input');
  input.value=task;input.fire('input');
  dialog.contentEl.find('button','Preview local link').fire('click');
  return dialog.contentEl.find('button','Apply local link');
}
test('real compiled command requires preview then explicit apply; never changes a remote task',()=>{
  const {view,command}=host();
  const original=view.editor.value;
  const dialog=command('link-selected-note');
  const apply=dialog.contentEl.find('button','Apply local link');
  assert.equal(apply.disabled,true);apply.fire('click');
  assert.equal(view.editor.writes,0);
  assert.equal(preview(dialog).disabled,false);
  assert.equal(view.editor.writes,0);
  const ownBlock=dialog.contentEl.find('pre').text;
  assert.ok(!ownBlock.includes(original.trim())&&!ownBlock.includes(view.file.path));
  apply.fire('click');
  assert.equal(view.editor.writes,1);
  assert.equal(view.editor.value,original+ownBlock);
  assert.match(notices.at(-1),/No task or remote record was changed/);
  const again=command('link-selected-note');
  assert.equal(preview(again).disabled,true);
  assert.equal(view.editor.writes,1);
  const status=command('preview-linked-task');
  assert.equal(status.contentEl.find('button','Refresh status (unavailable)').disabled,true);
});
test('changing task input invalidates prior preview; second explicit link preserves first',()=>{
  const {view,command}=host();
  const dialog=command('link-selected-note');
  const apply=preview(dialog);
  const input=dialog.contentEl.find('input');input.value=other;input.fire('input');
  assert.equal(apply.disabled,true);apply.fire('click');assert.equal(view.editor.writes,0);
  preview(dialog,other).fire('click');assert.equal(view.editor.writes,1);
  const addition=command('link-selected-note');
  assert.equal(preview(addition,id).disabled,false);
  preview(addition,id).fire('click');
  assert.equal(view.editor.writes,2);
  assert.ok(view.editor.value.includes(id)&&view.editor.value.includes(other));
});
test('intervening content, selected note switch, and rename all prevent write',()=>{
  for(const mutation of [
    ({view})=>{view.editor.value+='Edited while reviewing';},
    ({select})=>{select(new MarkdownView('Other.md','Other note'));},
    ({view})=>{view.file.path='Renamed.md';}
  ]){
    const h=host();
    const dialog=h.command('link-selected-note');
    const apply=preview(dialog);
    mutation(h);
    const prior=h.view.editor.value;
    apply.fire('click');
    assert.equal(h.view.editor.writes,0);
    assert.equal(h.view.editor.value,prior);
  }
});

test('compiled entrypoint manage links explicitly unlinks only selected managed task',()=>{
  const h=host();
  preview(h.command('link-selected-note'),id).fire('click');
  preview(h.command('link-selected-note'),other).fire('click');
  const dialog=h.command('manage-links'), input=dialog.contentEl.find('input');
  input.value=id;input.fire('input');dialog.contentEl.find('button','Preview unlink').fire('click');
  const apply=dialog.contentEl.find('button','Apply reviewed local patch');
  assert.equal(apply.disabled,false);
  const prior=h.view.editor.value;assert.ok(prior.includes(id));
  apply.fire('click');
  assert.ok(!h.view.editor.value.includes(id)&&h.view.editor.value.includes(other));
  assert.ok(h.view.editor.value.startsWith('Synthetic private note'));
});
test('compiled local draft never copies note or selection until explicit marked selection action',async()=>{
  const h=host();
  const dialog=h.command('prepare-draft');
  const inputs=dialog.contentEl.children.filter(el=>el.tag==='label');
  const project=inputs[0].find('input'),title=inputs[1].find('input');
  project.value='55555555-5555-4555-8555-555555555555';
  assert.equal(title.value,'');
  dialog.contentEl.find('button','Use marked selection as title').fire('click');
  assert.equal(title.value,'Marked synthetic excerpt');
  const queue=inputs.at(-1).find('input');queue.checked=true;queue.fire('change');
  dialog.contentEl.find('button','Preview title-only create draft').fire('click');
  await waitFor(()=>!dialog.contentEl.find('button','Save reviewed draft locally').disabled);
  const body=dialog.contentEl.find('pre').text;
  assert.match(body,/Marked synthetic excerpt/);
  assert.doesNotMatch(body,/Synthetic.md|Synthetic private note/);
  const save=dialog.contentEl.find('button','Save reviewed draft locally');
  assert.equal(save.disabled,false);save.fire('click');
  assert.equal(h.view.editor.writes,0);
  assert.match(notices.at(-1),/not sent/);
});
test('workbench view loads only local state and clearly labeled synthetic demo',async()=>{
  const h=host();
  const factory=h.plugin.views['celladore-baton-workbench'];
  const view=factory({app:h.app});await view.onOpen();
  assert.ok(view.contentEl.find('p','Disconnected | Personal Space only | Local draft mode'));
  view.contentEl.find('button','Start synthetic sample workspace').fire('click');
  assert.ok(view.contentEl.find('p','SYNTHETIC · not connected · not real evidence'));
  assert.ok(view.contentEl.find('button','Preview synthetic create'));
  view.contentEl.find('button','Preview synthetic create').fire('click');
  const queued=await waitFor(()=>{const b=modal.contentEl.find('button','Queue synthetic action');return b&&!b.disabled?b:null;});
  queued.fire('click');
  view.contentEl.find('button','Simulate timeout after commit').fire('click');
  const reconcile=await waitFor(()=>view.contentEl.find('button','Reconcile synthetic receipt'));
  reconcile.fire('click');
  await waitFor(()=>view.contentEl.find('strong','create · accepted · SYNTHETIC'));
  view.contentEl.find('button','Reset/exit synthetic sample').fire('click');
  assert.ok(!view.contentEl.find('p','SYNTHETIC · not connected · not real evidence'));
  await view.onClose();
});

test('compiled archive modal encrypts explicit local draft and restores without send after session clear',async()=>{
 const h=host(),draft=h.command('prepare-draft');
 const controls=draft.contentEl.children.filter(el=>el.tag==='label');controls[0].find('input').value='55555555-5555-4555-8555-555555555555';controls[1].find('input').value='Synthetic secret-free draft';
 const queue=controls.at(-1).find('input');queue.checked=true;queue.fire('change');draft.contentEl.find('button','Preview title-only create draft').fire('click');
 const save=await waitFor(()=>{const b=draft.contentEl.find('button','Save reviewed draft locally');return b&&!b.disabled?b:null;});save.fire('click');
 const view=h.plugin.views['celladore-baton-workbench']({app:h.app});await view.onOpen();
 view.contentEl.find('button','Encrypted local draft archive').fire('click');const dialog=modal;
 const pass='Synthetic unique passphrase';dialog.contentEl.find('input').value=pass;dialog.contentEl.find('button','Save new encrypted archive').fire('click');
 await waitFor(()=>dialog.contentEl.find('p','Encrypted archive saved.'));assert.ok(h.app.fixturePluginData);assert.doesNotMatch(JSON.stringify(h.app.fixturePluginData),/Synthetic secret-free draft|Synthetic unique passphrase/);
 assert.equal(dialog.contentEl.find('input').value,'');dialog.close();
 view.contentEl.find('button','Clear local session').fire('click');modal.contentEl.find('button','Clear session').fire('click');
 assert.ok(h.app.fixturePluginData);view.contentEl.find('button','Encrypted local draft archive').fire('click');const restore=modal;
 restore.contentEl.find('input').value=pass;restore.contentEl.find('button','Restore local drafts').fire('click');await waitFor(()=>restore.contentEl.find('p','Restored as review-only local drafts; no automatic send.'));
 assert.equal(h.view.editor.writes,0);assert.ok(h.app.fixturePluginData);await view.onClose();
});

test('compiled archive removal requires explicit checkbox even for damaged plugin data',async()=>{
 const h=host();h.app.fixturePluginData={format:'damaged synthetic envelope'};
 const view=h.plugin.views['celladore-baton-workbench']({app:h.app});await view.onOpen();
 view.contentEl.find('button','Encrypted local draft archive').fire('click');const dialog=modal;
 const remove=dialog.contentEl.find('button','Remove encrypted archive');remove.fire('click');assert.deepEqual(h.app.fixturePluginData,{format:'damaged synthetic envelope'});
 const acknowledge=dialog.contentEl.children.filter(el=>el.tag==='label').at(-1).find('input');acknowledge.checked=true;remove.fire('click');
 await waitFor(()=>dialog.contentEl.find('p','Encrypted archive removed from plugin storage. Backups/synced copies may remain.'));
 assert.equal(h.app.fixturePluginData,null);assert.equal(h.view.editor.writes,0);await view.onClose();
});

test('compiled undo and explicit indexing/management reconcile stale rows before re-enrollment',async()=>{
 const h=host();const original=h.view.editor.value;const view=h.plugin.views['celladore-baton-workbench']({app:h.app});await view.onOpen();
 preview(h.command('link-selected-note'),id).fire('click');assert.ok(view.contentEl.find('a',id));
 h.view.editor.value=original;h.command('manage-links');assert.equal(view.contentEl.find('a',id),undefined);modal.close();
 preview(h.command('link-selected-note'),other).fire('click');assert.equal(view.contentEl.find('a',id),undefined);assert.ok(view.contentEl.find('a',other));
 h.view.editor.value=original;h.command('index-selected-note');assert.equal(view.contentEl.find('a',other),undefined);
 preview(h.command('link-selected-note'),id).fire('click');assert.ok(view.contentEl.find('a',id));h.view.editor.value=original;
 preview(h.command('link-selected-note'),other).fire('click');assert.equal(view.contentEl.find('a',id),undefined);assert.ok(view.contentEl.find('a',other));await view.onClose();
});

test('compiled link and manage commands refuse an exact fenced example without writing',()=>{
 const h=host();preview(h.command('link-selected-note'),id).fire('click');
 const example='~~~markdown\n'+h.view.editor.value+'~~~\n';h.view.editor.value=example;
 const writes=h.view.editor.writes;const manage=h.command('manage-links');assert.equal(manage.contentEl.find('button','Apply reviewed local patch'),undefined);
 const link=h.command('link-selected-note');assert.equal(link.contentEl.find('button','Apply local link'),undefined);
 assert.equal(h.view.editor.value,example);assert.equal(h.view.editor.writes,writes);
});
