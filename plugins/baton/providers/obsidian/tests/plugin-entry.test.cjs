const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
// Synthetic editor/vault host only. No Obsidian app or actual vault path.
class Element {
  constructor(tag='div',opts={}){this.tag=tag;this.text=opts.text||'';this.children=[];this.events={};this.value='';this.disabled=false;}
  createEl(tag,opts={}){const el=new Element(tag,opts);this.children.push(el);return el;}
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
  open(){modal=this;this.onOpen();}
  close(){this.onClose();}
}
class TFile{constructor(path){this.path=path;}}
class MarkdownView{
  constructor(path,text){
    this.file=new TFile(path);
    this.editor={
      value:text,writes:0,
      getValue(){return this.value;},
      offsetToPos(offset){return offset;},
      replaceRange(text,from,to){
        assert.equal(from,this.value.length);assert.equal(to,from);
        this.value=this.value.slice(0,from)+text+this.value.slice(to);this.writes++;
      }
    };
  }
}
class Plugin {
  constructor(app){this.app=app;this.commands={};}
  addCommand(command){this.commands[command.id]=command;}
}
class Notice {constructor(message){notices.push(message);}}
const originalLoad=Module._load;
Module._load=function(name,parent,isMain){
  if(name==='obsidian')return {Plugin,Modal,Notice,TFile,MarkdownView};
  return originalLoad.apply(this,arguments);
};
const Baton=require('../dist/package/main.js').default;
Module._load=originalLoad;
function host(note='Synthetic private note\n') {
  const view=new MarkdownView('Synthetic.md',note);
  let active=view;
  const app={workspace:{getActiveViewOfType:()=>active}};
  const plugin=new Baton(app);plugin.onload();
  const select=(v)=>{active=v;};
  function command(name) {plugin.commands[name].editorCallback(view.editor,view);return modal;}
  return {view,select,command};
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
test('changing the task input invalidates prior preview and rejects different link',()=>{
  const {view,command}=host();
  const dialog=command('link-selected-note');
  const apply=preview(dialog);
  const input=dialog.contentEl.find('input');input.value=other;input.fire('input');
  assert.equal(apply.disabled,true);apply.fire('click');assert.equal(view.editor.writes,0);
  preview(dialog,other).fire('click');assert.equal(view.editor.writes,1);
  const conflict=command('link-selected-note');
  assert.equal(preview(conflict,id).disabled,true);
  assert.equal(view.editor.writes,1);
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
