import {Modal,MarkdownView,type App} from 'obsidian';
import {type ConnectedSession,type Preview,type ReceiptState} from './connected';
import {type Selection,type WorkbenchState} from './views';
import {inspectMappings,planMapping,type MappingPlan} from './mappings';
import {boundedText,normalizeText} from './contract';
import {randomId} from './workbench';
import type {TaskId} from './link';
import type {ReceiptArchive} from './receipt-archive';
/** Explicit selected excerpt -> title-only remote create -> separate local
 * mapping preview. No body/path or auto-link is sent. Actual entry is disabled
 * until a separately verified host supplies a connected session. */
export class ConnectedCreateNoteModal extends Modal {
  private epoch=0;
  private unregister:(()=>void)|null=null;
  private preview:Preview|null=null;
  private busy=false;
  private projectId:TaskId|null=null;
  private sent=false;
  constructor(app:App,private readonly selection:Selection,private readonly local:WorkbenchState,
    private readonly session:ConnectedSession|null,private readonly recovery?:ReceiptArchive){super(app);}
  private unchanged(plan?:MappingPlan){
    const s=this.selection,v=this.app.workspace.getActiveViewOfType(MarkdownView);
    return v===s.view&&v.file===s.file&&v.file.path===s.path&&v.editor===s.editor&&v.editor.getValue()===s.original&&
      (!plan||plan.kind!=='change'||!plan.value||this.local.index.owns(plan.value.noteId,s.file));
  }
  onOpen(){
    this.titleEl.setText('Create a Baton task from selected note');
    const root=this.contentEl,s=this.session;
    if(!s||!this.local.observe(this.selection)||inspectMappings(this.selection.original).kind==='conflict'||!this.unchanged()){
      root.createEl('p',{text:'No current connected session or unambiguous selected note. Nothing sent.'});return;
    }
    const epoch=++this.epoch,active=()=>epoch===this.epoch;
    this.unregister=s.onInvalidate(()=>{
      this.epoch++;if(this.preview)s.cancel(this.preview.mutation.request.operationId);this.preview=null;this.projectId=null;
      root.empty();root.createEl('p',{text:'Connection unavailable. Previously displayed remote data cleared; do not repeat an unknown create.'});
    });
    const button=(parent:HTMLElement,text:string,fn:()=>void)=>{const b=parent.createEl('button',{text});b.addEventListener('click',fn);return b;};
    const status=root.createEl('p',{text:'Only an explicitly reviewed title and selected project will be sent.',attr:{role:'status','aria-live':'polite'}});
    const projects=root.createDiv();
    const title=root.createEl('label',{text:'Task title (review before sending)'}).createEl('input',{type:'text'});
    const region=root.createDiv();let approvalGeneration=0;
    const run=(fn:()=>Promise<void>)=>{if(this.busy||!active())return;this.busy=true;void fn().catch(()=>{if(active())status.setText('Unavailable; do not repeat an unknown create.');}).finally(()=>{this.busy=false;});};
    const clear=()=>{approvalGeneration++;if(this.preview)s.cancel(this.preview.mutation.request.operationId);this.preview=null;region.empty();};
    title.addEventListener('input',()=>{if(!this.sent)clear();});
    const choose=(offset=0)=>run(async()=>{
      if(this.sent||!this.unchanged())return;
      clear();const page=await s.listProjects({offset});if(!active())return;projects.empty();
      if(!page){status.setText('Current projects unavailable.');return;}
      for(const project of page.items)button(projects,project.name+' ('+project.id+')',()=>{
        if(!this.busy&&!this.sent&&active()){clear();this.projectId=project.id;status.setText('Selected current project: '+project.name);}
      });
      if(page.nextOffset!==null)button(projects,'Next project page',()=>choose(page.nextOffset!));
    });
    button(root,'Load current personal projects',()=>choose());
    button(root,'Use marked selection as title',()=>{
      if(this.busy||this.sent||!this.unchanged())return;clear();
      const chosen=normalizeText(this.selection.editor.getSelection());
      if(!boundedText(chosen,256)){status.setText('Select a short title, at most 256 UTF-8 bytes, or type it yourself.');return;}
      title.value=chosen;status.setText('Selected text copied into title for review only; nothing sent.');
    });
    const received=(r:ReceiptState)=>{
      if(!active())return;
      region.empty();
      if(r.state!=='recorded'||!r.task){
        status.setText('No confirmed create receipt. Do not repeat a submitted operation.');
        return;
      }
      const id=r.task.id;
      region.createEl('p',{text:'Server-confirmed task '+id+'. Local link has not been written.'});
      status.setText('Remote task recorded. This exact task ID can be linked manually if the note changed.');
      if(!this.unchanged())return;
      const plan=planMapping(this.selection.original,'add',id,randomId);
      if(plan.kind!=='change'||!this.unchanged(plan))return;
      region.createEl('pre',{text:plan.text,cls:'baton-preview'});
      const apply=button(region,'Apply reviewed local link',()=>{
        apply.disabled=true;
        if(!active()||!this.unchanged(plan)){status.setText('Note changed; remote task kept, nothing local overwritten. Link manually using the confirmed ID.');return;}
        const e=this.selection.editor;
        e.replaceRange(plan.text,e.offsetToPos(plan.from),e.offsetToPos(plan.to),'baton-connected-create-link');
        if(plan.value)this.local.index.observe(plan.value,this.selection.file,this.selection.path);
        this.local.changed();status.setText('Remote task recorded and local reference linked. Refresh status separately.');this.close();
      });
    };
    const recover=(operationId:TaskId)=>{
      region.empty();status.setText('Unknown create response. Do not submit again; query the original receipt.');
      button(region,'Read exact create receipt',()=>run(async()=>{
        const r=await s.reconcile(operationId);if(!active())return;
        if(r?.state==='recorded')received(r);else status.setText('Receipt unavailable. Do not repeat this operation.');
      }));
    };
    button(root,'Preview title-only create',()=>run(async()=>{
      if(this.sent||!this.projectId||!this.unchanged())return;
      clear();const generation=approvalGeneration,proposed=normalizeText(title.value);if(!boundedText(proposed,256)){status.setText('Enter a reviewed title of at most 256 UTF-8 bytes.');return;}
      const p=await s.preview({kind:'create',request:{projectId:this.projectId,operationId:s.operationId(),title:proposed}});
      if(!active()||generation!==approvalGeneration||!p||!this.unchanged()){if(p)s.cancel(p.mutation.request.operationId);return;}
      this.preview=p;region.createEl('pre',{text:JSON.stringify(p.mutation,null,2),cls:'baton-preview'});
      status.setText('Review the exact selected title and destination before sending.');
      if(this.recovery){
        const password=region.createEl('label',{text:'Recovery passphrase'}).createEl('input',{type:'password'});
        button(region,'Save encrypted recovery before sending',()=>run(async()=>{
          const value=password.value;password.value='';const ok=await this.recovery!.saveBeforeConfirm(p,value);
          if(active())status.setText(ok?'Encrypted receipt recovery saved. Confirm separately to send.':'Recovery archive not saved; nothing sent.');
        }));
      }
      button(region,'Confirm reviewed title create',()=>run(async()=>{
        if(this.preview!==p||generation!==approvalGeneration||this.sent||!this.unchanged()||normalizeText(title.value)!==proposed){clear();status.setText('Local note or preview changed; nothing sent.');return;}
        this.preview=null;const r=await s.confirm(p,()=>active()&&generation===approvalGeneration&&!this.sent&&this.unchanged()&&normalizeText(title.value)===proposed);if(!active())return;
        if(!r){clear();status.setText('Preview expired or current local approval unavailable. Nothing sent.');return;}
        this.sent=true;
        if(r.state==='uncertain'){recover(p.mutation.request.operationId);return;}
        received(r);
      }));
      button(region,'Cancel preview',clear);
    }));
  }
  onClose(){this.epoch++;this.unregister?.();this.unregister=null;if(this.preview)this.session?.cancel(this.preview.mutation.request.operationId);this.preview=null;this.contentEl.empty();}
}