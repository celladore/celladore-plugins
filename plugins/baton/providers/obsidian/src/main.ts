import {Editor, MarkdownView, Modal, Notice, Plugin, TFile} from 'obsidian';
import type {App} from 'obsidian';
import {inspect, parseTaskId, planLink, taskUrl} from './link';
import type {LinkPlan, TaskId} from './link';
import {disabledReader} from './reader';

type Selection = {view:MarkdownView;file:TFile;path:string;editor:Editor;original:string};
class LinkModal extends Modal {
  private planned:LinkPlan|null = null;
  constructor(app:App, private readonly selection:Selection) {super(app);}
  onOpen() {
    this.contentEl.empty();
    this.titleEl.setText('Link note to Baton task');
    this.contentEl.createEl('p',{text:'Selected note: '+this.selection.path});
    this.contentEl.createEl('p',{text:'Local only. No note contents, title, path, task identifier or other data will be sent by this plugin. Clicking a saved link later opens Baton in your browser.'});
    const label=this.contentEl.createEl('label',{text:'Full task UUID or exact Baton task URL'});
    const input=label.createEl('input',{type:'text',attr:{placeholder:'https://app.baton.celladoresystems.com/tasks/...'}});
    const message=this.contentEl.createEl('p',{attr:{role:'status','aria-live':'polite'}});
    const preview=this.contentEl.createEl('pre');
    const previewButton=this.contentEl.createEl('button',{text:'Preview local link'});
    const applyButton=this.contentEl.createEl('button',{text:'Apply local link'});
    applyButton.disabled=true;
    input.focus();
    const reset=()=>{this.planned=null; applyButton.disabled=true; preview.setText(''); message.setText('');};
    input.addEventListener('input',reset);
    previewButton.addEventListener('click',()=>{
      reset();
      const id=parseTaskId(input.value);
      if(!id){message.setText('Use a full canonical Baton task UUID or exact task link.'); return;}
      const plan=planLink(this.selection.original,id);
      if(plan.kind==='conflict'){message.setText('A different or edited Baton metadata block exists. No changes made. Review the note manually.');return;}
      if(plan.kind==='unchanged'){message.setText('This exact local task is already linked. No changes needed.');return;}
      this.planned=plan;
      preview.setText(plan.append);
      message.setText('Only this block will be appended to the selected note. Task is not verified.');
      applyButton.disabled=false;
    });
    applyButton.addEventListener('click',()=>{
      const plan=this.planned;
      this.planned=null;
      applyButton.disabled=true;
      if(!plan||plan.kind!=='append')return;
      const view=this.app.workspace.getActiveViewOfType(MarkdownView);
      // Never modify an inactive note or overwrite an editor change since preview.
      if(view!==this.selection.view || view.file!==this.selection.file || view.file.path!==this.selection.path
          || view.editor!==this.selection.editor || view.editor.getValue()!==this.selection.original){
        message.setText('The selected note or content changed. Nothing written. Close and preview again.');return;
      }
      const end=view.editor.offsetToPos(this.selection.original.length);
      view.editor.replaceRange(plan.append,end,end,'baton-local-link');
      new Notice('Baton local link saved. No task or remote record was changed.');
      this.close();
    });
  }
  onClose(){this.planned=null;this.contentEl.empty();}
}

class StatusModal extends Modal {
  constructor(app:App, private readonly id:TaskId){super(app);}
  onOpen(){
    this.titleEl.setText('Baton linked task status');
    this.contentEl.createEl('p',{text:'Linked task: '+taskUrl(this.id)});
    this.contentEl.createEl('p',{text:'Status and evidence: not verified. A dedicated personal Baton read connection has not been approved or enabled.'});
    this.contentEl.createEl('p',{text:'A future explicit read would send only this task UUID, not the selected note. No request has been sent.'});
    const button=this.contentEl.createEl('button',{text:'Refresh status (unavailable)'});
    // Do not enable via configuration or a substituted adapter.
    button.disabled=true;
    if(disabledReader.mode!=='disabled')new Notice('Connected reading is not implemented in this package.');
  }
  onClose(){this.contentEl.empty();}
}

export default class BatonObsidianPlugin extends Plugin {
  onload(){
    this.addCommand({id:'link-selected-note',name:'Link selected note to a Baton task',
      editorCallback:(editor,view)=>{
        if(!(view instanceof MarkdownView)||!(view.file instanceof TFile)||view.editor!==editor){
          new Notice('Open a Markdown note first.');return;
        }
        new LinkModal(this.app,{view,file:view.file,path:view.file.path,editor,original:editor.getValue()}).open();
      }});
    this.addCommand({id:'preview-linked-task',name:'Preview linked Baton task status',
      editorCallback:(editor,view)=>{
        if(!(view instanceof MarkdownView)||!(view.file instanceof TFile)||view.editor!==editor){
          new Notice('Open a Markdown note first.');return;
        }
        const state=inspect(editor.getValue());
        if(state.kind!=='linked'){new Notice('No unambiguous Baton link in this note.');return;}
        new StatusModal(this.app,state.taskId).open();
      }});
  }
}
