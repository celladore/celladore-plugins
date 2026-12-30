import {Editor, MarkdownView, Modal, Notice, Plugin, TFile} from 'obsidian';
import type {App} from 'obsidian';
import {parseTaskId, taskUrl} from './link';
import type {TaskId} from './link';
import {inspectMappings,planMapping,type MappingPlan} from './mappings';
import {randomId} from './workbench';
import {VIEW,WorkbenchState,WorkbenchView,MappingModal,LocalDraftModal,selected,type Selection} from './views';
import {disabledReader} from './reader';
import {LocalArchive} from './vault-archive';
import {ConnectedWorkflowModal} from './connected-view';
import {ConnectedWritebackModal} from './connected-writeback';
import {ConnectedCreateNoteModal} from './connected-create-note';

class LinkModal extends Modal {
  private planned:MappingPlan|null = null;
  // Not `selection`: Obsidian 1.16 Modal.open() sets this.selection to the
  // document text selection, which would replace the note captured here.
  constructor(app:App, private readonly note:Selection,private readonly state:WorkbenchState) {super(app);}
  onOpen() {
    this.contentEl.empty();
    this.titleEl.setText('Link note to Baton task');
    this.contentEl.createEl('p',{text:'Selected note: '+this.note.path});
    if(!this.state.observe(this.note)){this.contentEl.createEl('p',{text:'Conflicting or copied observed note identity. No changes made.'});return;}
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
      const plan=planMapping(this.note.original,'add',id,randomId);
      if(plan.kind==='conflict'){message.setText('A different or edited Baton metadata block exists. No changes made. Review the note manually.');return;}
      if(plan.kind==='unchanged'){message.setText('This exact local task is already linked. No changes needed.');return;}
      if(plan.value&&!this.state.index.owns(plan.value.noteId,this.note.file)){message.setText('Conflicting local note identity. No changes made.');return;}
      this.planned=plan;
      preview.setText(plan.text);
      message.setText('Only this managed block will be appended or updated. Task is not verified.');
      applyButton.disabled=false;
    });
    applyButton.addEventListener('click',()=>{
      const plan=this.planned;
      this.planned=null;
      applyButton.disabled=true;
      if(!plan||plan.kind!=='change')return;
      const view=this.app.workspace.getActiveViewOfType(MarkdownView);
      // Never modify an inactive note or overwrite an editor change since preview.
      if(view!==this.note.view || view.file!==this.note.file || view.file.path!==this.note.path
          || view.editor!==this.note.editor || view.editor.getValue()!==this.note.original
          || plan.value&&!this.state.index.owns(plan.value.noteId,this.note.file)){
        message.setText('The selected note or content changed. Nothing written. Close and preview again.');return;
      }
      view.editor.replaceRange(plan.text,view.editor.offsetToPos(plan.from),view.editor.offsetToPos(plan.to),'baton-local-link');
      if(plan.value)this.state.index.observe(plan.value,this.note.file,this.note.path);
      this.state.changed();
      new Notice('Baton local link saved. No task or remote record was changed.');
      this.close();
    });
  }
  onClose(){this.planned=null;this.contentEl.empty();}
}

class StatusModal extends Modal {
  constructor(app:App, private readonly ids:readonly TaskId[]){super(app);}
  onOpen(){
    this.titleEl.setText('Baton linked task status');
    for(const id of this.ids)this.contentEl.createEl('p',{text:'Linked task: '+taskUrl(id)});
    this.contentEl.createEl('p',{text:'Status and evidence: not verified. A dedicated personal Baton read connection has not been approved or enabled.'});
    this.contentEl.createEl('p',{text:'A future explicit read would send only a selected task UUID, not the note. No request has been sent.'});
    const button=this.contentEl.createEl('button',{text:'Refresh status (unavailable)'});
    // Do not enable via configuration or a substituted adapter.
    button.disabled=true;
    if(disabledReader.mode!=='disabled')new Notice('Connected reading is not implemented in this package.');
  }
  onClose(){this.contentEl.empty();}
}

export default class BatonObsidianPlugin extends Plugin {
  private readonly state=new WorkbenchState();
  async openWorkbench(){
    const workspace=this.app.workspace;
    let leaf=workspace.getLeavesOfType(VIEW)[0];
    if(!leaf){const next=workspace.getRightLeaf(false);if(!next)return;leaf=next;
      await leaf.setViewState({type:VIEW,active:true});}
    await workspace.revealLeaf(leaf);
  }
  onload(){
    this.state.archive=new LocalArchive({load:()=>this.loadData(),save:value=>this.saveData(value)},this.state.local);
    this.registerView(VIEW,leaf=>new WorkbenchView(leaf,this.state));
    this.addRibbonIcon('list-checks','Open Baton workbench',()=>void this.openWorkbench());
    this.addCommand({id:'connected-workflow',name:'Connected workflow (unavailable)',callback:()=>new ConnectedWorkflowModal(this.app,null).open()});
    this.addCommand({id:'open-workbench',name:'Open Baton workbench',callback:()=>void this.openWorkbench()});
    this.addCommand({id:'manage-links',name:'Manage selected note task links',editorCallback:(editor,view)=>{
      const s=selected(editor,view);
      if(!s){new Notice('Open a Markdown note first.');return;}
      new MappingModal(this.app,s,this.state).open();
    }});
    this.addCommand({id:'prepare-draft',name:'Prepare task or handoff draft (local)',editorCallback:(editor,view)=>{
      const s=selected(editor,view);
      if(!s){new Notice('Open a Markdown note first.');return;}
      new LocalDraftModal(this.app,s,this.state).open();
    }});
    this.addCommand({id:'index-selected-note',name:'Index selected note in local workbench',editorCallback:(editor,view)=>{
      const s=selected(editor,view);
      if(!s){new Notice('Open a Markdown note first.');return;}
      const current=inspectMappings(s.original);
      const observed=this.state.observe(s);
      if(current.kind!=='mapped'||!observed){new Notice('No unambiguous multi-link mapping. Review the note locally.');return;}
      new Notice('Indexed this note locally for this session only.');
      void this.openWorkbench();
    }});
    this.addCommand({id:'link-selected-note',name:'Link selected note to a Baton task',
      editorCallback:(editor,view)=>{
        if(!(view instanceof MarkdownView)||!(view.file instanceof TFile)||view.editor!==editor){
          new Notice('Open a Markdown note first.');return;
        }
        new LinkModal(this.app,{view,file:view.file,path:view.file.path,editor,original:editor.getValue()},this.state).open();
      }});
    this.addCommand({id:'connected-create-note',name:'Create task from note (connection unavailable)',editorCallback:(editor,view)=>{
      const s=selected(editor,view);if(s)new ConnectedCreateNoteModal(this.app,s,this.state,null).open();
    }});
    this.addCommand({id:'connected-status-writeback',name:'Refresh linked status (connection unavailable)',editorCallback:(editor,view)=>{
      const s=selected(editor,view);if(s)new ConnectedWritebackModal(this.app,s,this.state,null).open();
    }});
    this.addCommand({id:'preview-linked-task',name:'Preview linked Baton task status',
      editorCallback:(editor,view)=>{
        if(!(view instanceof MarkdownView)||!(view.file instanceof TFile)||view.editor!==editor){
          new Notice('Open a Markdown note first.');return;
        }
        const snap=selected(editor,view)!;
        const state=inspectMappings(snap.original);
        if(!this.state.observe(snap)||state.kind!=='legacy'&&state.kind!=='mapped'){new Notice('No unambiguous Baton link in this note.');return;}
        new StatusModal(this.app,state.kind==='legacy'?[state.taskId]:state.value.taskIds).open();
      }});
  }
  onunload(){this.state.dispose();}
}
