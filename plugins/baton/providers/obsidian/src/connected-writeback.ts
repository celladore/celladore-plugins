import {Modal,MarkdownView,type App} from 'obsidian';
import {parseTaskId,MAX_NOTE_LENGTH,unfinishedFence,type TaskId} from './link';
import {inspectMappings} from './mappings';
import {digest} from './workbench';
import {type ConnectedSession,type ReadbackTicket} from './connected';
import type {Selection,WorkbenchState} from './views';
const START='<!-- baton-connected-status:v1:start -->',END='<!-- baton-connected-status:v1:end -->';
const PREFIX='<!-- baton-connected-status:';
const hex=(s:string)=>/^[a-f0-9]{64}$/.test(s);
const token=(s:string)=>/^[a-zA-Z0-9_-]{1,100}$/.test(s)?s:'unrecognized';
export interface WritebackPlan {from:number;to:number;text:string;original:string;noteId:TaskId;taskId:TaskId}
/** One status block per mapped note in first connected slice. Strictly
 * separate from v2 link mapping; no arbitrary remote text or links rendered.
 * Integrity digest detects accidental local edits, not proof of authority.
 * Copied content is never treated as remote verification. */
export async function planWriteback(note:string,ticket:ReadbackTicket,tag:string):Promise<WritebackPlan|null>{
  if(note.length>MAX_NOTE_LENGTH||!hex(tag))return null;
  const state=inspectMappings(note),t=ticket.snapshot.task;
  if(state.kind!=='mapped'||!state.value.taskIds.includes(t.id))return null;
  const noteId=parseTaskId(state.value.noteId);
  if(!noteId||noteId!==ticket.noteId)return null;
  const from=note.indexOf(START),end=note.indexOf(END),nl=note.includes('\r\n')?'\r\n':'\n';
  let begin=note.length,to=note.length;
  if(from<0&&end<0){
    if(note.includes(PREFIX)||unfinishedFence(note))return null;
  }else{
    if(from<0||end<from||note.indexOf(START,from+START.length)>=0||note.indexOf(END,end+END.length)>=0||
       from>0&&note[from-1]!=='\n'||unfinishedFence(note.slice(0,from)))return null;
    begin=from;to=end+END.length;
    if(to<note.length&&!note.startsWith('\n',to)&&!note.startsWith('\r\n',to)||
       (note.slice(0,begin)+note.slice(to)).includes(PREFIX))return null;
    const lines=note.slice(begin,to).replace(/\r\n/g,'\n').split('\n');
    const stored=lines[lines.length-2];
    if(lines[1]!=='Snapshot only — recheck Baton before acting.'||lines[2]!=='Task: '+t.id||
       lines[3]!=='Note binding: '+tag||!stored?.startsWith('Block digest: ')||
       !hex(stored.slice(14))||await digest(lines.slice(1,-2).join('\n'))!==stored.slice(14))return null;
  }
  const fields=[
    'Snapshot only — recheck Baton before acting.','Task: '+t.id,'Note binding: '+tag,
    'Task revision: '+t.revision,'Status: '+token(t.status),
    ...ticket.snapshot.evidence.items.map(e=>'Evidence: '+e.id+' | '+token(e.kind)+' | '+token(e.verification)),
    ...ticket.snapshot.decisions.items.map(e=>'Decision: '+e.id+' | '+token(e.state)),
    ...ticket.snapshot.handoffs.items.map(e=>'Handoff: '+e.id+' | '+token(e.status))
  ];
  // Partial pages are intentionally not represented as complete inventories.
  if([ticket.snapshot.evidence,ticket.snapshot.decisions,ticket.snapshot.handoffs].some(p=>p.nextOffset!==null))fields.push('Only first page shown; more records in Baton.');
  fields.push('Not independent evidence verification.');
  const integrity=await digest(fields.join('\n'));
  const block=[START,...fields,'Block digest: '+integrity,END].join(nl);
  const text=from<0?(note.length===0||note.endsWith(nl+nl)?'':note.endsWith(nl)?nl:nl+nl)+block+nl:block;
  if(note.length-(to-begin)+text.length>MAX_NOTE_LENGTH)return null;
  return {from:begin,to,text,original:note,noteId,taskId:t.id};
}
export class ConnectedWritebackModal extends Modal {
  private epoch=0;
  private unregister:(()=>void)|null=null;
  private pending:{ticket:ReadbackTicket;plan:WritebackPlan}|null=null;
  constructor(app:App,private readonly selection:Selection,private readonly local:WorkbenchState,
    private readonly session:ConnectedSession|null){super(app);}
  private unchanged(plan?:WritebackPlan){
    const s=this.selection,v=this.app.workspace.getActiveViewOfType(MarkdownView);
    return v===s.view&&v.file===s.file&&v.file.path===s.path&&v.editor===s.editor&&v.editor.getValue()===s.original&&
      (!plan||this.local.index.owns(plan.noteId,s.file));
  }
  onOpen(){
    const root=this.contentEl;this.titleEl.setText('Refresh linked Baton status');
    const s=this.session,state=inspectMappings(this.selection.original);
    if(!s||state.kind!=='mapped'||!this.local.observe(this.selection)||!this.unchanged()){
      root.createEl('p',{text:'No current connected session or unambiguous v2 task mapping. Nothing written.'});return;
    }
    this.unregister=s.onInvalidate(()=>{this.epoch++;this.pending=null;root.empty();root.createEl('p',{text:'Current session unavailable. Snapshot cleared; nothing written.'});});
    const noteId=parseTaskId(state.value.noteId)!;
    root.createEl('p',{text:'Only the explicitly selected project and linked task identifiers are sent. No note content or path is sent.'});
    const project=root.createEl('label',{text:'Current project UUID'}).createEl('input',{type:'text'});
    const status=root.createEl('p',{attr:{role:'status','aria-live':'polite'}});
    const preview=root.createEl('pre');
    const apply=root.createEl('button',{text:'Apply reviewed local status block'});apply.disabled=true;
    const reset=()=>{this.epoch++;this.pending=null;preview.empty();apply.disabled=true;};
    project.addEventListener('input',reset);
    for(const taskId of state.value.taskIds){
      const button=root.createEl('button',{text:'Fetch and preview linked task '+taskId});
      button.addEventListener('click',()=>void (async()=>{
        reset();const epoch=this.epoch,projectId=parseTaskId(project.value);
        if(!projectId||projectId!==project.value||!this.unchanged())return;
        const ticket=await s.readback(projectId,taskId,noteId);
        if(!ticket||epoch!==this.epoch||!this.unchanged())return;
        const tag=await s.readbackTag(ticket);
        const plan=tag?await planWriteback(this.selection.original,ticket,tag):null;
        if(!plan||epoch!==this.epoch||!this.unchanged(plan)){status.setText('Conflict or unavailable snapshot. Nothing written.');return;}
        this.pending={ticket,plan};preview.setText(plan.text);status.setText('Reviewed snapshot only. No task, evidence or note changed yet.');apply.disabled=false;
      })().catch(()=>{status.setText('Unavailable. Nothing written.');}));
    }
    apply.addEventListener('click',()=>void(async()=>{
      const p=this.pending;this.pending=null;apply.disabled=true;
      const epoch=++this.epoch;
      if(!p||!this.unchanged(p.plan)||!await s.verifyReadback(p.ticket)||epoch!==this.epoch||!this.unchanged(p.plan)){
        status.setText('Remote or local state changed; nothing written. Preview again.');return;
      }
      const e=this.selection.editor;
      e.replaceRange(p.plan.text,e.offsetToPos(p.plan.from),e.offsetToPos(p.plan.to),'baton-connected-status');
      status.setText('Reviewed snapshot saved locally. Recheck Baton before acting.');this.close();
    })().catch(()=>{status.setText('Unavailable. Nothing written.');}));
  }
  onClose(){this.unregister?.();this.unregister=null;this.epoch++;this.pending=null;this.contentEl.empty();}
}