import {App,Editor,ItemView,MarkdownView,Modal,Notice,TFile,WorkspaceLeaf} from 'obsidian';
import {parseTaskId,taskUrl,type TaskId} from './link';
import {VALIDATION_METHODS,CLOSEOUT_REQUIREMENTS,normalizeText,type ValidationMethod,type CloseoutRequirement} from './contract';
import {inspectMappings,planMapping,MappingIndex,type MappingPlan} from './mappings';
import {SessionOutbox,FixtureBaton,FixtureNote,FIXTURE_TASK,FIXTURE_PROJECT,FIXTURE_RECIPIENT,randomId,
  type Operation,type Intent,type SafeTaskSnapshot,type Entry} from './workbench';

import {LocalArchive} from './vault-archive';

export const VIEW='celladore-baton-workbench';
export type Selection={view:MarkdownView;file:TFile;path:string;editor:Editor;original:string};
export function selected(editor:Editor,view:unknown):Selection|null{
  return view instanceof MarkdownView&&view.file instanceof TFile&&view.editor===editor?
    {view,file:view.file,path:view.file.path,editor,original:editor.getValue()}:null;
}
function stillSelected(app:App,s:Selection){
  const v=app.workspace.getActiveViewOfType(MarkdownView);
  return v===s.view&&v.file===s.file&&v.file.path===s.path&&v.editor===s.editor&&v.editor.getValue()===s.original;
}
function button(parent:HTMLElement,text:string,action:()=>void,cls?:string){
  const el=parent.createEl('button',{text,cls});el.addEventListener('click',action);return el;
}
function message(parent:HTMLElement,text:string){return parent.createEl('p',{text,cls:'baton-message',attr:{role:'status','aria-live':'polite'}});}
function input(parent:HTMLElement,title:string,placeholder=''){
  const label=parent.createEl('label',{text:title,cls:'baton-field'});
  return label.createEl('input',{type:'text',attr:{placeholder}});
}
function textarea(parent:HTMLElement,title:string,placeholder=''){
  const label=parent.createEl('label',{text:title,cls:'baton-field'});
  return label.createEl('textarea',{attr:{rows:'3',placeholder}});
}
export class WorkbenchState {
  readonly index=new MappingIndex();
  readonly local=new SessionOutbox('local');
  archive:LocalArchive|null=null;
  fixtureQueue=new SessionOutbox('fixture');
  fixture=new FixtureBaton();
  fixtureNote=new FixtureNote();
  demo=false;
  private listeners=new Set<()=>void>();
  onChange(f:()=>void){this.listeners.add(f);return ()=>this.listeners.delete(f);}
  changed(){for(const f of this.listeners)f();}
  observe(s:Selection){
    const current=inspectMappings(s.original);
    if(current.kind==='mapped'){
      const ok=this.index.observe(current.value,s.file,s.path);this.changed();return ok;
    }
    this.index.remove(s.file);this.changed();
    return current.kind!=='conflict';
  }
  startDemo(){this.demo=true;this.fixture=new FixtureBaton();this.fixtureNote=new FixtureNote();this.fixtureQueue=new SessionOutbox('fixture');this.fixtureQueue.setEnabled(true);this.changed();}
  stopDemo(){this.demo=false;this.fixtureQueue.clear();this.fixture=new FixtureBaton();this.fixtureNote=new FixtureNote();this.changed();}
  clear(){this.index.clear();this.local.clear();this.stopDemo();}
  dispose(){this.listeners.clear();this.clear();}
}
export class MappingModal extends Modal {
  private preview:MappingPlan|null=null;
  constructor(app:App,private s:Selection,private state:WorkbenchState){super(app);}
  onOpen(){
    this.titleEl.setText('Manage note task links');
    this.contentEl.addClass('baton-workbench');
    this.contentEl.createEl('p',{text:'Selected note (local only): '+this.s.path});
    this.contentEl.createEl('p',{text:'One note may have multiple explicit task links. This never modifies a remote task or sends note data.'});
    const current=inspectMappings(this.s.original);
    const valid=this.state.observe(this.s);
    if(!valid){message(this.contentEl,'Conflicting or copied managed note identity. Review manually.');return;}
    if(current.kind==='legacy')this.contentEl.createEl('p',{text:'Existing single link: '+current.taskId+'. Adding another explicitly upgrades only the managed block.'});
    if(current.kind==='mapped')for(const id of current.value.taskIds)this.contentEl.createEl('p',{text:'Local task: '+id});
    const task=input(this.contentEl,'Full task UUID or exact Baton link');
    const state=message(this.contentEl,'Choose add or unlink and preview the local patch.');
    const output=this.contentEl.createEl('pre',{cls:'baton-preview'});
    const apply=button(this.contentEl,'Apply reviewed local patch',()=>{
      const p=this.preview;this.preview=null;apply.disabled=true;
      if(!p||p.kind!=='change')return;
      if(!stillSelected(this.app,this.s)||p.value&&!this.state.index.owns(p.value.noteId,this.s.file)){
        state.setText('Note, content, or local mapping changed. Nothing written; preview again.');return;
      }
      const e=this.s.editor;
      e.replaceRange(p.text,e.offsetToPos(p.from),e.offsetToPos(p.to),'baton-manage-link');
      this.state.index.remove(this.s.file);
      if(p.value)this.state.index.observe(p.value,this.s.file,this.s.path);
      this.state.changed();new Notice('Local link mapping updated; no remote change.');this.close();
    },'mod-cta');
    apply.disabled=true;
    const reset=()=>{this.preview=null;apply.disabled=true;output.empty();};
    task.addEventListener('input',reset);
    const plan=(action:'add'|'unlink')=>{
      reset();const id=parseTaskId(task.value);
      if(!id){state.setText('Enter a canonical full UUID or exact link.');return;}
      const p=planMapping(this.s.original,action,id,randomId);
      if(p.kind==='conflict'){state.setText('Conflict or unsupported note; no change.');return;}
      if(p.kind==='unchanged'){state.setText('No change needed.');return;}
      this.preview=p;output.setText(p.text||'(Remove only the existing plugin-owned link block)');
      state.setText('This exact managed block change stays local. No note content or task metadata will be sent.');apply.disabled=false;
    };
    button(this.contentEl,'Preview add link',()=>plan('add'));
    button(this.contentEl,'Preview unlink',()=>plan('unlink'));
  }
  onClose(){this.preview=null;this.contentEl.empty();}
}
/** Actual selected note local-only draft. A marked excerpt is never copied
 * automatically; explicit selection action, exact preview and confirmation. */
export class LocalDraftModal extends Modal {
  private prepared:Intent|null=null;
  private epoch=0;
  constructor(app:App,private s:Selection,private state:WorkbenchState){super(app);}
  onOpen(){
    this.titleEl.setText('Prepare a Baton task draft (local only)');
    this.contentEl.addClass('baton-workbench');
    this.contentEl.createEl('p',{text:'Selected note: '+this.s.path+'. Connection disabled. No bytes will leave the device.'});
    this.contentEl.createEl('p',{text:'Create is title-only. A selected excerpt may be included only by the explicit selection button. Longer context is a separate frame draft.'});
    const project=input(this.contentEl,'Target project UUID (unverified; local draft only)');
    const title=input(this.contentEl,'Task title (up to 256 UTF-8 bytes)');
    const linked=inspectMappings(this.s.original);
    const task=input(this.contentEl,'Task UUID for frame or handoff draft');
    if(linked.kind==='legacy')task.value=linked.taskId;
    if(linked.kind==='mapped'&&linked.value.taskIds.length===1)task.value=linked.value.taskIds[0]!;
    const excerpt=textarea(this.contentEl,'Frame description or handoff objective (optional for title-only create)');
    const criteria=textarea(this.contentEl,'Acceptance criteria (one per line; frame 1-8)');
    const validationLabel=this.contentEl.createEl('label',{text:'Frame validation method (for each listed criterion)'});
    const validation=validationLabel.createEl('select');
    for(const value of VALIDATION_METHODS)validation.createEl('option',{text:value,value});
    validation.value='manual';
    const closeoutLabel=this.contentEl.createEl('label',{text:'Frame closeout requirement'});
    const closeout=closeoutLabel.createEl('select');
    for(const value of CLOSEOUT_REQUIREMENTS)closeout.createEl('option',{text:value,value});
    closeout.value='tests';
    const artifact=input(this.contentEl,'Optional required artifact reference (no upload)');
    const recipient=input(this.contentEl,'Handoff recipient UUID (unverified; local draft only)');
    const status=message(this.contentEl,'Choose a draft type and inspect the exact payload.');
    const preview=this.contentEl.createEl('pre',{cls:'baton-preview'});
    const clearPreview=()=>{
      this.epoch++;if(this.prepared)this.state.local.cancelPreview(this.prepared.operationId);
      this.prepared=null;preview.empty();confirm.disabled=true;
    };
    for(const el of [project,title,task,excerpt,criteria,recipient,validation,closeout,artifact])el.addEventListener('input',clearPreview);
    button(this.contentEl,'Use marked selection as title',()=>{
      clearPreview();if(!stillSelected(this.app,this.s)){status.setText('Note changed, reopen preview.');return;}
      const text=this.s.editor.getSelection().trim();
      if(!text||new TextEncoder().encode(text).length>256){status.setText('Select a non-sensitive excerpt up to 256 UTF-8 bytes, or type a title.');return;}
      title.value=text;status.setText('Marked excerpt copied locally; edit or redact before preview.');
    });
    button(this.contentEl,'Use marked selection as context',()=>{
      clearPreview();if(!stillSelected(this.app,this.s)){status.setText('Note changed, reopen preview.');return;}
      const text=this.s.editor.getSelection().trim();
      if(!text||text.length>4000){status.setText('Select a bounded non-sensitive excerpt or type context.');return;}
      excerpt.value=text;status.setText('Marked excerpt copied locally; edit or redact before preview.');
    });
    const opt=this.contentEl.createEl('label',{text:'Enable session-only local draft queue (not sent, lost on restart/disable or clear session)'});
    const check=opt.createEl('input',{type:'checkbox'});check.checked=this.state.local.enabled;
    check.addEventListener('change',()=>{this.state.local.setEnabled(check.checked);this.state.changed();});
    const confirm=button(this.contentEl,'Save reviewed draft locally',()=>{
      const p=this.prepared;
      if(!p||!stillSelected(this.app,this.s)){clearPreview();status.setText('Note changed or preview missing. Nothing saved.');return;}
      const saved=this.state.local.confirm(p);
      if(!saved){status.setText('Enable session queue and confirm current preview within its limits.');return;}
      this.prepared=null;confirm.disabled=true;this.state.changed();
      status.setText('Saved only as a session-local draft. No task created or updated.');new Notice('Baton draft saved locally; not sent.');
    },'mod-cta');confirm.disabled=true;
    const buildPreview=async(kind:'create'|'frame'|'handoff')=>{
      clearPreview();const stamp=this.epoch;
      const projectId=parseTaskId(project.value),taskId=parseTaskId(task.value),recipientId=parseTaskId(recipient.value);
      if(!projectId||kind!=='create'&&!taskId||kind==='handoff'&&!recipientId){status.setText('Required full UUID missing.');return;}
      const op:Operation=kind==='create'?{kind,projectId,title:normalizeText(title.value)}
        :kind==='frame'?{kind,projectId,taskId:taskId!,expectedRevision:'unverified-local',description:normalizeText(excerpt.value),criteria:criteria.value.split('\n').map(normalizeText).filter(Boolean).map(criteria=>({criteria,validationMethod:validation.value as ValidationMethod,...(normalizeText(artifact.value)?{requiredArtifact:normalizeText(artifact.value)}:{})})),closeoutRequirement:closeout.value as CloseoutRequirement}
        :{kind,projectId,taskId:taskId!,expectedRevision:'unverified-local',recipientId:recipientId!,objective:excerpt.value.trim(),criteria:criteria.value.trim()};
      try{
        const intent=await this.state.local.preview(op);
        if(stamp!==this.epoch){this.state.local.cancelPreview(intent.operationId);return;}
        this.prepared=intent;preview.setText(JSON.stringify(intent.operation,null,2));
        status.setText('Exact local draft payload only. No note path, title, body or vault identifier is automatically included. Review/redact; future live operation requires fresh authority and revision.');
        confirm.disabled=false;
      }catch{status.setText('Invalid or over-limit draft fields.');}
    };
    button(this.contentEl,'Preview title-only create draft',()=>void buildPreview('create'));
    button(this.contentEl,'Preview separate frame draft',()=>void buildPreview('frame'));
    button(this.contentEl,'Preview handoff draft',()=>void buildPreview('handoff'));
  }
  onClose(){this.epoch++;if(this.prepared)this.state.local.cancelPreview(this.prepared.operationId);this.prepared=null;this.contentEl.empty();}
}
class SyntheticPreview extends Modal {
  private entry:Intent|null=null;private closed=false;
  constructor(app:App,private state:WorkbenchState,private op:Operation){super(app);}
  onOpen(){
    this.titleEl.setText('SYNTHETIC preview (no network)');
    this.contentEl.createEl('p',{text:'Demonstration only. No real task, note, AI agent, account or evidence is involved.'});
    this.contentEl.createEl('pre',{text:JSON.stringify(this.op,null,2),cls:'baton-preview'});
    const status=message(this.contentEl,'Preparing local synthetic preview...');
    const b=button(this.contentEl,'Queue synthetic action',()=>{
      if(!this.entry||!this.state.demo)return;
      const entry=this.state.fixtureQueue.confirm(this.entry);
      if(!entry){status.setText('Synthetic preview unavailable; retry manually.');return;}
      this.entry=null;this.state.changed();this.close();
    },'mod-cta');b.disabled=true;
    const queue=this.state.fixtureQueue;
    void queue.preview(this.op).then(intent=>{
      if(this.closed||!this.state.demo||queue!==this.state.fixtureQueue){queue.cancelPreview(intent.operationId);return;}
      this.entry=intent;b.disabled=false;status.setText('Review exact synthetic action, then queue.');
    }).catch(()=>status.setText('Invalid synthetic action.'));
  }
  onClose(){this.closed=true;if(this.entry)this.state.fixtureQueue.cancelPreview(this.entry.operationId);this.entry=null;this.contentEl.empty();}
}
class FixtureReturnModal extends Modal {
  constructor(app:App,private state:WorkbenchState,private task:SafeTaskSnapshot){super(app);}
  onOpen(){
    this.titleEl.setText('SYNTHETIC status/evidence return');
    this.contentEl.createEl('p',{text:'Sample note only, kept in memory. No actual vault note is read or written.'});
    const note=this.state.fixtureNote,preview=note.preview(this.task);
    if(!preview){message(this.contentEl,'Synthetic managed block conflict.');return;}
    this.contentEl.createEl('pre',{text:preview.text,cls:'baton-preview'});
    const status=message(this.contentEl,'Review this sample managed-block patch.');
    button(this.contentEl,'Simulate concurrent note edit',()=>{note.simulateEdit();status.setText('Synthetic note changed; apply must refuse this preview.');});
    button(this.contentEl,'Apply to synthetic note',()=>{
      const latest=this.state.fixture.list().find(t=>t.id===this.task.id);
      if(!this.state.demo||this.state.fixtureNote!==note||!latest||!note.apply(preview,latest)){
        status.setText('Synthetic note or task revision changed. No writeback applied.');return;
      }
      this.state.changed();this.close();
    },'mod-cta');
  }
  onClose(){this.contentEl.empty();}
}
class ClearSessionModal extends Modal {
  constructor(app:App,private state:WorkbenchState){super(app);}
  onOpen(){this.titleEl.setText('Clear Baton local session?');
    this.contentEl.createEl('p',{text:'Discard session-only drafts, local index and synthetic demo. Existing note link blocks are not removed. No connected account or remote record exists here.'});
    button(this.contentEl,'Clear session',()=>{this.state.clear();this.close();});
    button(this.contentEl,'Cancel',()=>this.close());
  }
  onClose(){this.contentEl.empty();}
}
export class ArchiveModal extends Modal {
  private closed=false;
  constructor(app:App,private state:WorkbenchState){super(app);}
  onOpen(){
    this.titleEl.setText('Encrypted local draft archive');
    this.contentEl.createEl('p',{text:'Optional local vault plugin data only. Use a strong unique passphrase (at least 16 characters). The archive may sync with your vault; never include secrets. No account keys, note paths, fixture data or remote receipts are stored. Drafts expire after 24 hours. Only current drafts are saved; expired drafts are excluded and can be discarded. No automatic save, restore or send.'});
    const label=this.contentEl.createEl('label',{text:'Archive passphrase'}),secret=label.createEl('input',{type:'password',attr:{autocomplete:'new-password'}});
    const status=message(this.contentEl,'An existing archive is never overwritten. Restore only into an empty local session.');
    const run=async(action:'save'|'restore'|'erase')=>{
      if(this.closed||!this.state.archive)return;
      const pass=secret.value;secret.value='';for(const x of buttons)x.disabled=true;
      const result=action==='save'?await this.state.archive.save(pass):action==='restore'?await this.state.archive.restore(pass):await this.state.archive.erase();
      this.state.changed();if(this.closed)return;
      status.setText(result? (action==='save'?'Encrypted archive saved.':action==='restore'?'Restored as review-only local drafts; no automatic send.':'Encrypted archive removed from plugin storage. Backups/synced copies may remain.'):'No changes accepted. Check passphrase, expiry, existing archive, empty session or storage access.');
      for(const x of buttons)x.disabled=false;
    };
    const buttons=[button(this.contentEl,'Save new encrypted archive',()=>void run('save')),button(this.contentEl,'Restore local drafts',()=>void run('restore'))];
    const eraseLabel=this.contentEl.createEl('label',{text:'I explicitly want to remove the encrypted local archive (not existing note links)'});
    const ack=eraseLabel.createEl('input',{type:'checkbox'});
    const erase=button(this.contentEl,'Remove encrypted archive',()=>{if(ack.checked)void run('erase');});buttons.push(erase);
    this.contentEl.createEl('p',{text:'No automatic persistent outbox is enabled. Restored drafts require new explicit review and current real authority before any future connected operation.'});
  }
  onClose(){this.closed=true;this.contentEl.empty();}
}
export class WorkbenchView extends ItemView {
  private removeListener:(()=>void)|null=null;
  private filter='';
  private queueFilter='all';
  constructor(leaf:WorkspaceLeaf,private state:WorkbenchState){super(leaf);}
  getViewType(){return VIEW;}
  getDisplayText(){return 'Baton workbench';}
  getIcon(){return 'list-checks';}
  async onOpen(){this.removeListener=this.state.onChange(()=>this.render());this.render();}
  async onClose(){this.removeListener?.();this.removeListener=null;this.contentEl.empty();}
  private render(){
    const root=this.contentEl;root.empty();root.addClass('baton-workbench');
    root.createEl('h2',{text:'Baton workbench'});
    root.createEl('p',{text:'Disconnected | Personal Space only | Local draft mode',cls:'baton-badge baton-offline'});
    root.createEl('p',{text:'Use the command palette on an active note to link/manage tasks or prepare a draft. Only deliberately enrolled notes appear here; no vault scan.'});
    button(root,'Clear local session',()=>new ClearSessionModal(this.app,this.state).open());
    root.createEl('h3',{text:'Knowledge ↔ work links'});
    const filter=input(root,'Filter local links by note path or task ID');
    filter.value=this.filter;
    const list=root.createDiv({cls:'baton-list'});
    const rows=()=>{
      list.empty();const q=this.filter.toLowerCase();
      const links=this.state.index.list().filter(r=>!q||r.path.toLowerCase().includes(q)||r.taskIds.some(t=>t.includes(q)));
      if(!links.length)list.createEl('p',{text:'No matching explicitly indexed notes in this session.'});
      for(const r of links){
        const card=list.createDiv({cls:'baton-card'});
        card.createEl('strong',{text:r.path});card.createEl('p',{text:'Local note → '+r.taskIds.length+' task reference(s)'});
        for(const id of r.taskIds){const p=card.createEl('p');p.createEl('a',{text:id,href:taskUrl(id),attr:{target:'_blank',rel:'noopener noreferrer'}});p.createSpan({text:' · unverified'});}
      }
    };
    filter.addEventListener('input',()=>{this.filter=filter.value;rows();});rows();
    root.createEl('h3',{text:'Session drafts (not sent)'});
    if(this.state.archive)button(root,'Encrypted local draft archive',()=>new ArchiveModal(this.app,this.state).open());
    const local=this.state.local.list();
    if(!local.length)root.createEl('p',{text:'No saved drafts. Queue is memory-only, opt-in, never sends.'});
    if(local.some(e=>e.state==='expired'))root.createEl('p',{text:'Expired drafts cannot be archived or sent. Discard them to free queue space; only current drafts are archived.'});
    for(const e of local)this.entryCard(root,e,false);
    this.auditTrail(root,this.state.local);
    root.createEl('h3',{text:'Synthetic demonstration'});
    root.createEl('p',{text:'Try a self-contained sample graph with fake tasks, receipt conflicts and handoffs. Never uses your notes or real accounts.'});
    if(!this.state.demo){button(root,'Start synthetic sample workspace',()=>this.state.startDemo());return;}
    root.createEl('p',{text:'SYNTHETIC · not connected · not real evidence',cls:'baton-badge baton-synthetic'});
    button(root,'Reset/exit synthetic sample',()=>this.state.stopDemo());
    button(root,'Preview synthetic create',()=>this.synthetic({kind:'create',projectId:FIXTURE_PROJECT,title:'Synthetic: new follow-up task'}));
    for(const task of this.state.fixture.list())this.taskCard(root,task);
    root.createEl('h3',{text:'Synthetic knowledge note & backlinks'});
    root.createEl('pre',{text:this.state.fixtureNote.read(),cls:'baton-preview'});
    root.createEl('h3',{text:'Synthetic outbox & receipt reconciliation'});
    const select=root.createEl('select');
    for(const val of ['all','pending','accepted','uncertain','conflict','denied','unavailable','discarded','expired']){
      select.createEl('option',{text:val,value:val});}
    select.value=this.queueFilter;
    const queue=root.createDiv();
    const show=()=>{queue.empty();const entries=this.state.fixtureQueue.list().filter(e=>this.queueFilter==='all'||e.state===this.queueFilter);
      if(!entries.length)queue.createEl('p',{text:'No matching synthetic operations.'});
      for(const e of entries)this.entryCard(queue,e,true);
    };
    select.addEventListener('change',()=>{this.queueFilter=select.value;show();});show();
    this.auditTrail(root,this.state.fixtureQueue);
  }
  private auditTrail(root:HTMLElement,outbox:SessionOutbox){
    const audit=outbox.journal();if(!audit.length)return;const details=root.createEl('details');details.createEl('summary',{text:'Redacted session audit ('+audit.length+')'});
    for(const row of audit.slice(-10))details.createEl('p',{text:new Date(row.at).toISOString()+' · '+row.kind+' · '+row.state+' · '+row.digest.slice(0,12)});
  }
  private synthetic(op:Operation){new SyntheticPreview(this.app,this.state,op).open();}
  private taskCard(root:HTMLElement,t:SafeTaskSnapshot){
    const card=root.createDiv({cls:'baton-card'});
    card.createEl('h4',{text:t.title});
    card.createEl('p',{text:'SYNTHETIC · '+t.status+' · revision '+t.revision});
    const base={projectId:t.projectId,taskId:t.id,expectedRevision:t.revision};
    if(!t.frame)button(card,'Preview frame',()=>this.synthetic({...base,kind:'frame',description:'Synthetic scoped implementation',criteria:[{criteria:'Tests and explicit review are present',validationMethod:'automated_test'}],closeoutRequirement:'tests'}));
    else card.createEl('p',{text:'Frame: '+t.frame.description+' | '+t.frame.criteria.map(c=>c.criteria+' ('+c.validationMethod+')').join('; ')+' | closeout: '+t.frame.closeoutRequirement});
    if(t.frame&&t.status==='todo')button(card,'Preview claim',()=>this.synthetic({...base,kind:'claim'}));
    if(t.status==='inprogress'){
      button(card,'Preview handoff to sample agent',()=>this.synthetic({...base,kind:'handoff',recipientId:FIXTURE_RECIPIENT,objective:'Synthetic second-agent review',criteria:'Check the synthetic tests and report receipt'}));
      if(t.evidence.length)button(card,'Preview independent sample review',()=>this.synthetic({...base,kind:'verify'}));
      button(card,'Preview closeout',()=>this.synthetic({...base,kind:'close'}));
    }
    button(card,'Preview synthetic return to note',()=>new FixtureReturnModal(this.app,this.state,t).open());
    card.createEl('p',{text:'Dependencies: '+(t.dependencies.join(', ')||'none')});
    card.createEl('p',{text:'Decisions: '+(t.decisions.map(d=>d.label+' ('+d.state+')').join('; ')||'none')});
    card.createEl('p',{text:'Evidence references: '+(t.evidence.map(e=>e.label+' ['+e.id+']').join('; ')||'none')});
    for(const h of t.handoffs){
      const hcard=card.createDiv({cls:'baton-handoff'});
      hcard.createEl('strong',{text:h.state+' · '+h.objective});
      hcard.createEl('p',{text:h.criteria});
      if(h.state==='requested')button(hcard,'Preview sample acknowledge',()=>this.synthetic({...base,kind:'acknowledge',handoffId:h.id}));
      if(h.state==='acknowledged')button(hcard,'Preview sample completion',()=>this.synthetic({...base,kind:'complete-handoff',handoffId:h.id}));
    }
  }
  private entryCard(root:HTMLElement,e:Entry,fixture:boolean){
    const card=root.createDiv({cls:'baton-card'});
    card.createEl('strong',{text:e.intent.operation.kind+' · '+e.state+(fixture?' · SYNTHETIC':' · not sent')});
    card.createEl('pre',{text:JSON.stringify(e.intent.operation,null,2),cls:'baton-preview'});
    card.createEl('p',{text:'Operation '+e.intent.operationId+' · attempts '+e.attempts});
    if(!fixture)card.createEl('p',{text:'Created '+new Date(e.intent.createdAt).toISOString()+' | expires '+new Date(e.intent.createdAt+24*60*60*1000).toISOString()});
    if(e.result)card.createEl('p',{text:e.result.kind==='accepted'?e.result.receipt:e.result.reason});
    if(!['accepted','uncertain','discarded'].includes(e.state))button(card,'Discard local entry',()=>{
      (fixture?this.state.fixtureQueue:this.state.local).discard(e.intent.operationId);this.state.changed();
    });
    if(fixture&&['pending','unavailable','uncertain'].includes(e.state)){
      const run=async(interrupt:boolean,transient=false)=>{
        if(!this.state.demo)return;
        if(interrupt)this.state.fixture.interruptNextCommit();
        if(transient)this.state.fixture.failNextBeforeCommit();
        await this.state.fixtureQueue.simulate(e.intent.operationId,this.state.fixture,new AbortController().signal);
        this.state.changed();
      };
      button(card,e.state==='uncertain'?'Reconcile synthetic receipt':'Simulate send',()=>void run(false));
      if(e.state==='pending'){button(card,'Simulate timeout after commit',()=>void run(true));button(card,'Simulate temporary failure',()=>void run(false,true));}
      if(e.state==='unavailable')card.createEl('p',{text:'Synthetic retry not before '+new Date(e.nextAttemptAt).toISOString()+'; explicit retry only, max three attempts.'});
    }
  }
}
