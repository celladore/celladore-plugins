import {Modal,type App} from 'obsidian';
import {type ConnectedSession,type Mutation,type Preview} from './connected';
import type {ReceiptArchive} from './receipt-archive';
import {type TaskId} from './link';
import {normalizeText,parseRevision,VALIDATION_METHODS,CLOSEOUT_REQUIREMENTS,type ValidationMethod,type CloseoutRequirement,
  type ScopedTaskResult,type OwnerAction} from './contract';
/** Connected UI composition candidate. The released command passes null;
 * only a future reviewed host can supply a freshly bootstrapped session.
 * Nothing here reads a vault, starts token acquisition, executes an agent,
 * fetches an artifact or updates a note. */
export class ConnectedWorkflowModal extends Modal {
  private epoch=0;
  private projectId:TaskId|null=null;
  private task:ScopedTaskResult|null=null;
  private preview:Preview|null=null;
  private uncertain:TaskId|null=null;
  private busy=false;
  private unregister:(()=>void)|null=null;
  constructor(app:App,private readonly session:ConnectedSession|null,private readonly recovery?:ReceiptArchive){super(app);}
  private button(root:HTMLElement,text:string,callback:()=>void){const e=root.createEl('button',{text});e.addEventListener('click',callback);return e;}
  private field(root:HTMLElement,label:string){return root.createEl('label',{text:label,cls:'baton-field'}).createEl('input',{type:'text'});}
  private choose<T extends string>(root:HTMLElement,label:string,values:readonly T[]){const s=root.createEl('label',{text:label,cls:'baton-field'}).createEl('select');for(const v of values)s.createEl('option',{text:v,value:v});return s;}
  onOpen(){
    this.titleEl.setText('Baton connected workflow');
    this.render();
    this.unregister=this.session?.onInvalidate(()=>{
      this.unregister?.();this.unregister=null;this.epoch++;if(this.preview)this.session?.cancel(this.preview.mutation.request.operationId);this.preview=null;
      this.projectId=null;this.task=null;this.uncertain=null;this.contentEl.empty();
      this.contentEl.createEl('p',{text:'Current session unavailable. Previously displayed remote data was cleared. Reopen only after current authorization.'});
    })??null;
  }
  private render(){
    const s=this.session,root=this.contentEl;root.empty();root.addClass('baton-workbench');
    if(!s){
      root.createEl('p',{text:'Connected workflow is unavailable. Native Identity registration, authenticated transport and current Baton admission are not enabled.'});
      root.createEl('p',{text:'Use the local draft workbench; no remote task or real evidence is verified.'});
      return;
    }
    const epoch=++this.epoch;
    const status=root.createEl('p',{text:'No action has been sent.',attr:{role:'status','aria-live':'polite'}});
    const result=root.createEl('pre',{cls:'baton-preview'});
    const active=()=>epoch===this.epoch;
    const run=(work:()=>Promise<void>)=>{if(this.busy||!active())return;this.busy=true;void work().catch(()=>{if(active())status.setText('Unavailable; no new operation will be retried.');}).finally(()=>{this.busy=false;});};
    this.uncertain=this.uncertain??s.pendingReceipts()[0]??null;
    if(this.uncertain){
      const op=this.uncertain;status.setText('Unknown remote outcome. No new mutation allowed. Operation '+op);
      this.button(root,'Read exact receipt (no retry)',()=>run(async()=>{
        const r=await s.reconcile(op);if(!active())return;
        if(r?.state==='recorded'||r?.state==='conflict'){this.uncertain=null;this.task=null;this.render();}
        else status.setText('Receipt unavailable or session changed. Do not resubmit this operation.');
      }));
      return;
    }
    if(this.recovery){
      const pass=root.createEl('label',{text:'Recovery archive passphrase'}).createEl('input',{type:'password'});
      this.button(root,'Restore encrypted receipt only',()=>run(async()=>{
        const value=pass.value;pass.value='';
        const ok=await this.recovery!.restoreForReceiptOnly(value);if(!active())return;
        if(ok)this.render();else status.setText('Recovery unavailable; nothing was sent.');
      }));
    }
    const previewRegion=root.createDiv();let formGeneration=0;
    const clear=()=>{formGeneration++;if(this.preview)s.cancel(this.preview.mutation.request.operationId);this.preview=null;previewRegion.empty();};
    const input=(parent:HTMLElement,label:string)=>{const field=this.field(parent,label);field.addEventListener('input',clear);return field;};
    const choiceField=<T extends string>(parent:HTMLElement,label:string,values:readonly T[])=>{const field=this.choose(parent,label,values);field.addEventListener('change',clear);return field;};
    const review=(operation:Mutation)=>run(async()=>{
      clear();const generation=formGeneration;const p=await s.preview(operation);if(!active()||generation!==formGeneration){if(p)s.cancel(p.mutation.request.operationId);return;}
      if(!p){status.setText('No preview: current scope or input unavailable.');return;}
      this.preview=p;status.setText('Review the exact selected fields and recipient before confirming.');
      previewRegion.createEl('pre',{text:JSON.stringify(p.mutation,null,2),cls:'baton-preview'});
      const confirm=this.button(previewRegion,'Confirm this exact remote action',()=>run(async()=>{
        if(this.preview!==p||generation!==formGeneration)return;
        confirm.disabled=true;this.preview=null;
        const r=await s.confirm(p,()=>active()&&generation===formGeneration);
        if(!active())return;
        if(!r){previewRegion.empty();status.setText('Preview expired or current local approval unavailable. Nothing sent. Review again.');return;}
        if(r.state==='uncertain'){this.uncertain=p.mutation.request.operationId;this.render();return;}
        previewRegion.empty();this.task=null;
        status.setText(r.state==='conflict'?'Conflict: remote revision changed. Reload before another action.':'Server-confirmed receipt. Reload current task before another action.');
        result.setText(JSON.stringify(r,null,2));
        // Disable every old action until fresh selection; do not implicitly
        // link, rewrite the note or infer evidence/agent completion.
        for(const e of actions)e.disabled=true;
      }));
      if(this.recovery){
        const pass=previewRegion.createEl('label',{text:'Recovery archive passphrase (at least 16 characters)'}).createEl('input',{type:'password'});
        this.button(previewRegion,'Save encrypted recovery before sending',()=>run(async()=>{
          const value=pass.value;pass.value='';
          const ok=await this.recovery!.saveBeforeConfirm(p,value);if(!active())return;
          status.setText(ok?'Encrypted receipt recovery saved. Confirm separately to send.':'Recovery archive not saved; no action sent.');
        }));
      }
      this.button(previewRegion,'Cancel preview',clear);
    });
    const actions:HTMLButtonElement[]=[];
    const projects=(offset=0)=>run(async()=>{
      clear();const page=await s.listProjects({offset});if(!active())return;
      if(page===null){status.setText('Current project list unavailable.');return;}
      result.empty();
      for(const project of page.items)this.button(result,project.name+' ('+project.id+')',()=>{
        if(!active()||this.busy)return;clear();this.projectId=project.id;this.task=null;this.render();
      });
      if(page.nextOffset!==null)this.button(result,'Next project page',()=>projects(page.nextOffset!));
      status.setText('Select one current project. Empty list does not grant access.');
    });
    this.button(root,'Load current personal projects',()=>projects());
    if(!this.projectId)return;
    const projectId=this.projectId;
    root.createEl('p',{text:'Selected project: '+projectId});
    const tasks=(offset=0)=>run(async()=>{
      clear();const page=await s.listTasks(projectId,{offset});if(!active())return;
      if(page===null){status.setText('Current task list unavailable.');return;}
      result.empty();
      for(const item of page.items)this.button(result,item.title+' ('+item.id+')',()=>run(async()=>{
        const t=await s.read(projectId,item.id);if(!active())return;
        if(!t){status.setText('Task unavailable.');return;}this.task=t;this.render();
      }));
      if(page.nextOffset!==null)this.button(result,'Next task page',()=>tasks(page.nextOffset!));
    });
    this.button(root,'Load current tasks',()=>tasks());
    const title=input(root,'New task title (typed explicitly, not copied from notes)');
    actions.push(this.button(root,'Preview title-only task',()=>review({kind:'create',request:{projectId,operationId:s.operationId(),title:normalizeText(title.value)}})));
    if(!this.task)return;
    const current=this.task.task,taskId=current.id;
    root.createEl('h3',{text:current.title+' — '+current.status});
    root.createEl('p',{text:'Current task revision: '+current.revision});
    root.createEl('p',{text:'Evidence, decisions and handoffs below are current server projections, not independent artifact verification.'});
    const base=()=>({projectId,taskId,operationId:s.operationId(),expectedRevision:current.revision});
    const description=input(root,'Frame description');
    const criterion=input(root,'Acceptance criterion');
    const method=choiceField(root,'Verification method',VALIDATION_METHODS);
    const closeout=choiceField(root,'Closeout requirement',CLOSEOUT_REQUIREMENTS);
    actions.push(this.button(root,'Preview frame',()=>review({kind:'frame',request:{...base(),description:normalizeText(description.value),
      criteria:[{criteria:normalizeText(criterion.value),validationMethod:method.value as ValidationMethod}],closeoutRequirement:closeout.value as CloseoutRequirement}})));
    actions.push(this.button(root,'Preview self-claim',()=>review({kind:'claim',request:base()})));
    actions.push(this.button(root,'Load admitted agents',()=>run(async()=>{
      const rows=await s.admittedAgents(projectId);if(!active())return;
      result.empty();if(!rows){status.setText('No current permitted agent selection.');return;}
      for(const agent of rows){const b=this.button(result,'Preview delegation: '+agent.label,()=>review({kind:'delegate',request:{...base(),admissionId:agent.admissionId}}));actions.push(b);}
      status.setText('Delegation authorizes a selected task; it does not execute an agent.');
    })));
    const owner=(action:OwnerAction,entityId:TaskId)=>run(async()=>{
      clear();const child=await s.readOwnerAction({projectId,taskId,entityId,action});if(!active())return;
      result.empty();if(!child){status.setText('Owner review unavailable.');return;}
      result.createEl('p',{text:child.action+' | '+child.state+' | revision '+child.revision});
      const childBase=()=>({...base(),expectedRevision:child.revision});
      if(action==='decision_resolve'){
        const rationale=input(result,'Your decision rationale');
        for(const choice of ['proceed','stop'] as const)actions.push(this.button(result,'Preview decision: '+choice,()=>review({kind:'decision',request:{...childBase(),decisionId:entityId,choice,rationale:normalizeText(rationale.value)}})));
      }else if(action==='evidence_verify'){
        const rationale=input(result,'Your evidence review rationale');
        const digest=input(result,'Independently observed artifact SHA-256 (do not paste keys)');
        for(const choice of ['pass','reject'] as const)actions.push(this.button(result,'Preview evidence: '+choice,()=>{
          const observedDigestSha256=parseRevision(digest.value);if(!observedDigestSha256){status.setText('Exact independently observed SHA-256 required.');return;}
          review({kind:'verify',request:{...childBase(),evidenceId:entityId,choice,rationale:normalizeText(rationale.value),observedDigestSha256}});
        }));
      }else actions.push(this.button(result,'Preview close after human review',()=>review({kind:'close',request:{...childBase(),handoffId:entityId}})));
    });
    for(const item of this.task.decisions.items){root.createEl('p',{text:'Decision: '+item.state+' — '+item.question});actions.push(this.button(root,'Review decision '+item.id,()=>owner('decision_resolve',item.id)));}
    for(const item of this.task.evidence.items){root.createEl('p',{text:'Evidence: '+item.kind+' — '+item.verification});actions.push(this.button(root,'Review evidence '+item.id,()=>owner('evidence_verify',item.id)));}
    const next=[this.task.evidence.nextOffset,this.task.decisions.nextOffset,this.task.handoffs.nextOffset].filter((n):n is number=>n!==null);
    if(next.length)this.button(root,'Next evidence, decision and handoff page',()=>run(async()=>{
      clear();const t=await s.read(projectId,taskId,{offset:Math.min(...next)});if(!active())return;
      if(!t){status.setText('Current task page unavailable.');return;}this.task=t;this.render();
    }));
    for(const item of this.task.handoffs.items){root.createEl('p',{text:'Handoff: '+item.status+' — '+item.fromType+' to '+item.toType});actions.push(this.button(root,'Review closeout '+item.id,()=>owner('close',item.id)));}
  }
  onClose(){
    this.unregister?.();this.unregister=null;this.epoch++;if(this.preview)this.session?.cancel(this.preview.mutation.request.operationId);this.preview=null;
    this.contentEl.empty();
  }
}