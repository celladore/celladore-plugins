import {parseTaskId,type TaskId} from './link';
import {boundedText,validCriteria,CLOSEOUT_REQUIREMENTS,type Criterion,type CloseoutRequirement} from './contract';
export type Status='todo'|'inprogress'|'done';
export type Operation =
 | {kind:'create';projectId:TaskId;title:string}
 | {kind:'frame';projectId:TaskId;taskId:TaskId;expectedRevision:string;description:string;criteria:readonly Criterion[];closeoutRequirement:CloseoutRequirement}
 | {kind:'claim';projectId:TaskId;taskId:TaskId;expectedRevision:string}
 | {kind:'close';projectId:TaskId;taskId:TaskId;expectedRevision:string}
 | {kind:'verify';projectId:TaskId;taskId:TaskId;expectedRevision:string}
 | {kind:'handoff';projectId:TaskId;taskId:TaskId;expectedRevision:string;recipientId:TaskId;objective:string;criteria:string}
 | {kind:'acknowledge';projectId:TaskId;taskId:TaskId;expectedRevision:string;handoffId:TaskId}
 | {kind:'complete-handoff';projectId:TaskId;taskId:TaskId;expectedRevision:string;handoffId:TaskId};
export interface PersonalScope {issuer:string;accountId:TaskId;personId:TaskId;spaceId:TaskId;associationGeneration:TaskId}
export interface SafeTaskSnapshot {
  id:TaskId;projectId:TaskId;revision:string;title:string;status:Status;
  frame?:{description:string;criteria:readonly Criterion[];closeoutRequirement:CloseoutRequirement};
  evidence:readonly {id:TaskId;label:string;kind:'test'|'review'}[];
  decisions:readonly {id:TaskId;label:string;state:'pending'|'approved'}[];
  handoffs:readonly {id:TaskId;recipientId:TaskId;objective:string;criteria:string;state:'requested'|'acknowledged'|'completed'}[];
  dependencies:readonly TaskId[];
}
export type Outcome={kind:'accepted';task:SafeTaskSnapshot;receipt:string}
 | {kind:'uncertain'|'conflict'|'denied'|'unavailable';reason:string};
export interface FutureBatonTransport {
  readonly mode:'disabled'|'fixture'|'verified';
  execute(intent:Readonly<Intent>,signal:AbortSignal):Promise<Outcome>;
  lookup(operationId:TaskId,signal:AbortSignal):Promise<Outcome>;
}
export interface Intent {
  readonly operationId:TaskId;readonly scope:PersonalScope|null;
  readonly operation:Operation;readonly digest:string;readonly createdAt:number;
}
export type EntryState='local-draft'|'pending'|'accepted'|'uncertain'|'conflict'|'denied'|'unavailable'|'discarded'|'expired';
export interface Entry {intent:Intent;state:EntryState;attempts:number;nextAttemptAt:number;result?:Outcome}
const MAX=100,MAX_BYTES=1_048_576,TTL=24*60*60*1000;
const id=(value:unknown):value is TaskId=>typeof value==='string'&&parseTaskId(value)===value;
const field=(value:unknown,max:number)=>typeof value==='string'&&value.length>0&&value.length<=max&&value.trim()===value;
const revision=(value:unknown)=>typeof value==='string'&&value.length<=128&&/^[a-zA-Z0-9._:-]+$/.test(value);
const own=(value:object,names:string[])=>Object.keys(value).sort().join(',')===[...names].sort().join(',');
export function validOperation(op:Operation):boolean{
  if(!op||!id(op.projectId))return false;
  if(op.kind==='create')return own(op,['kind','projectId','title'])&&boundedText(op.title,256);
  if(!id(op.taskId)||!revision(op.expectedRevision))return false;
  if(op.kind==='frame')return own(op,['kind','projectId','taskId','expectedRevision','description','criteria','closeoutRequirement'])&&
    boundedText(op.description,4000)&&validCriteria(op.criteria)&&CLOSEOUT_REQUIREMENTS.includes(op.closeoutRequirement);
  if(op.kind==='claim'||op.kind==='close'||op.kind==='verify')return own(op,['kind','projectId','taskId','expectedRevision']);
  if(op.kind==='handoff')return own(op,['kind','projectId','taskId','expectedRevision','recipientId','objective','criteria'])&&
    id(op.recipientId)&&field(op.objective,500)&&field(op.criteria,1000);
  if(op.kind==='acknowledge'||op.kind==='complete-handoff')return own(op,['kind','projectId','taskId','expectedRevision','handoffId'])&&id(op.handoffId);
  return false;
}
const canonical=(value:unknown):string=>{
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  const o=value as Record<string,unknown>;
  return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';
};
export async function digest(value:unknown){
  const hash=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export function randomId():TaskId {const x=parseTaskId(globalThis.crypto.randomUUID());if(!x)throw new Error('ID unavailable');return x;}
export const disconnected:FutureBatonTransport=Object.freeze({
  mode:'disabled',
  async execute():Promise<Outcome>{return {kind:'unavailable',reason:'Connected authority is not enabled'};},
  async lookup():Promise<Outcome>{return {kind:'unavailable',reason:'Connected authority is not enabled'};}
});
export const FIXTURE_SCOPE=Object.freeze({
  issuer:'synthetic-fixture',
  accountId:'11111111-1111-4111-8111-111111111111' as TaskId,
  personId:'22222222-2222-4222-8222-222222222222' as TaskId,
  spaceId:'33333333-3333-4333-8333-333333333333' as TaskId,
  associationGeneration:'44444444-4444-4444-8444-444444444444' as TaskId
});
export const FIXTURE_PROJECT='55555555-5555-4555-8555-555555555555' as TaskId;
export const FIXTURE_TASK='66666666-6666-4666-8666-666666666666' as TaskId;
export const FIXTURE_RECIPIENT='77777777-7777-4777-8777-777777777777' as TaskId;
export const FIXTURE_REVIEW='88888888-8888-4888-8888-888888888888' as TaskId;
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
export class SessionOutbox {
  enabled=false;
  private entries=new Map<TaskId,Entry>();
  private previews=new Map<TaskId,Intent>();
  private inflight=new Set<TaskId>();
  private generation=0;
  private audit:Array<{operationId:TaskId;kind:Operation['kind'];state:EntryState;digest:string;at:number}>=[];
  private record(e:Entry){this.audit.push({operationId:e.intent.operationId,kind:e.intent.operation.kind,state:e.state,digest:e.intent.digest,at:this.now()});if(this.audit.length>MAX)this.audit.shift();}
  journal(){return this.audit.map(clone);}
  constructor(readonly mode:'local'|'fixture',private now=Date.now,private ids=randomId){}
  setEnabled(value:boolean){this.enabled=value;}
  get epoch(){return this.generation;}
  async preview(op:Operation):Promise<Intent>{
    if(!validOperation(op)||this.previews.size>=MAX)throw Error('Invalid or too many preview drafts');
    const scope=this.mode==='fixture'?FIXTURE_SCOPE:null;
    if(this.mode==='fixture'&&op.projectId!==FIXTURE_PROJECT)throw Error('Synthetic fixture only');
    const operationId=this.ids(),createdAt=this.now(),operation=clone(op),generation=this.generation;
    if(!id(operationId)||this.previews.has(operationId)||this.entries.has(operationId))throw Error('Operation identifier collision');
    const hash=await digest({operation,scope,operationId,createdAt});
    if(generation!==this.generation||this.previews.has(operationId)||this.entries.has(operationId))throw Error('Preview expired or identifier collision');
    const intent={operationId,scope,operation,createdAt,digest:hash};
    this.previews.set(operationId,clone(intent));
    return clone(intent);
  }
  cancelPreview(operationId:TaskId){this.previews.delete(operationId);}
  confirm(preview:Intent):Entry|null {
    const intended=this.previews.get(preview.operationId);
    if(!this.enabled||!intended||canonical(intended)!==canonical(preview)||this.now()-intended.createdAt>=TTL)return null;
    const entry:Entry={intent:clone(intended),state:this.mode==='fixture'?'pending':'local-draft',attempts:0,nextAttemptAt:0};
    if(this.entries.size>=MAX||new TextEncoder().encode(canonical([...this.entries.values(),entry])).length>MAX_BYTES)return null;
    this.previews.delete(preview.operationId);
    this.entries.set(preview.operationId,entry);this.record(entry);
    return clone(entry);
  }
  list(){
    if(this.mode==='local'){const now=this.now();for(const e of this.entries.values()){
      if(e.state==='local-draft'&&(e.intent.createdAt>now||now-e.intent.createdAt>=TTL)){e.state='expired';this.record(e);}
    }}
    return [...this.entries.values()].map(clone);
  }
  currentLocalDrafts(){return this.mode==='local'?this.list().filter(e=>e.state==='local-draft'):[];}
  // Import only reviewed, disconnected drafts. Never restore a real/synthetic
  // pending or accepted operation; no authority is recovered by decryption.
  async restoreLocalDrafts(values:unknown):Promise<boolean>{
    if(this.mode!=='local'||this.entries.size||this.previews.size||this.inflight.size||!Array.isArray(values)||values.length>MAX)return false;
    const generation=this.generation,now=this.now(),next=new Map<TaskId,Entry>();
    try{
      if(new TextEncoder().encode(canonical(values)).length>MAX_BYTES)return false;
      for(const candidate of values){
        if(!candidate||typeof candidate!=='object'||!own(candidate,['intent','state','attempts','nextAttemptAt'])||candidate.state!=='local-draft'||candidate.attempts!==0||candidate.nextAttemptAt!==0)return false;
        const i=candidate.intent;
        if(!i||typeof i!=='object'||!own(i,['operationId','scope','operation','createdAt','digest'])||!id(i.operationId)||i.scope!==null||!Number.isSafeInteger(i.createdAt)||i.createdAt>now||now-i.createdAt>=TTL||next.has(i.operationId)||!validOperation(i.operation)||!['create','frame','handoff'].includes(i.operation.kind))return false;
        if(i.digest!==await digest({operation:i.operation,scope:null,operationId:i.operationId,createdAt:i.createdAt}))return false;
        next.set(i.operationId,clone(candidate));
      }
      if(generation!==this.generation||this.entries.size||this.previews.size||this.inflight.size)return false;
      this.entries=next;this.enabled=false;for(const e of next.values())this.record(e);return true;
    }catch{return false;}
  }

  discard(key:TaskId){const e=this.entries.get(key);if(e&&e.state!=='accepted'&&e.state!=='uncertain'&&!this.inflight.has(key)){e.state='discarded';this.record(e);this.entries.delete(key);return true;}return false;}
  clear(){this.generation++;this.entries.clear();this.previews.clear();this.inflight.clear();this.audit=[];this.enabled=false;}
  // No real provider adapter is admitted in this source. Explicit simulate
  // button only, no background network, retries, credentials, or persistence.
  async simulate(key:TaskId,transport:FutureBatonTransport,signal:AbortSignal):Promise<Entry|null>{
    const e=this.entries.get(key);
    if(this.mode!=='fixture'||transport.mode!=='fixture'||!this.enabled||!e||signal.aborted||this.inflight.has(key))return null;
    if(e.state==='uncertain')return this.reconcile(key,transport,signal);
    if(e.state!=='pending'&&e.state!=='unavailable'||e.attempts>=3||this.now()<e.nextAttemptAt)return null;
    if(this.now()-e.intent.createdAt>=TTL){e.state='expired';this.record(e);return clone(e);}
    this.inflight.add(key);const generation=this.generation;
    e.state='uncertain';e.attempts++;this.record(e);
    try{
      const r=await transport.execute(clone(e.intent),signal);
      e.result=r;e.state=r.kind;
      if(r.kind==='unavailable')e.nextAttemptAt=this.now()+Math.min(60_000,1000*2**e.attempts);
    }catch{e.result={kind:'uncertain',reason:'Synthetic interruption; reconcile before retry'};}
    finally{if(generation===this.generation)this.inflight.delete(key);}
    if(generation!==this.generation)return null;this.record(e);return clone(e);
  }
  async reconcile(key:TaskId,transport:FutureBatonTransport,signal:AbortSignal):Promise<Entry|null>{
    const e=this.entries.get(key);
    if(this.mode!=='fixture'||transport.mode!=='fixture'||!this.enabled||!e||e.state!=='uncertain'||signal.aborted||this.inflight.has(key))return null;
    this.inflight.add(key);const generation=this.generation;
    try{const r=await transport.lookup(key,signal);e.result=r;e.state=r.kind==='unavailable'?'uncertain':r.kind;}
    catch{e.result={kind:'uncertain',reason:'Synthetic receipt unavailable'};}
    finally{if(generation===this.generation)this.inflight.delete(key);}
    if(generation!==this.generation)return null;this.record(e);return clone(e);
  }
}
/** Deliberately synthetic local simulation; never receives a real note/path/task.
 * Supports idempotent receipts and conditional task/handoff lifecycle. */
export class FixtureBaton implements FutureBatonTransport {
  readonly mode='fixture' as const;
  private tasks=new Map<TaskId,SafeTaskSnapshot>([[FIXTURE_TASK,{
    id:FIXTURE_TASK,projectId:FIXTURE_PROJECT,revision:'1',title:'Synthetic: verify a scoped handoff',
    status:'todo',evidence:[],decisions:[{id:FIXTURE_REVIEW,label:'Synthetic owner review',state:'pending'}],
    handoffs:[],dependencies:[]
  }]]);
  private receipts=new Map<TaskId,{digest:string;result:Outcome}>();
  private interrupt=false;private transient=false;
  constructor(private ids=randomId){}
  list(){return [...this.tasks.values()].map(clone);}
  interruptNextCommit(){this.interrupt=true;}
  failNextBeforeCommit(){this.transient=true;}
  async execute(intent:Intent,signal:AbortSignal):Promise<Outcome>{
    if(signal.aborted||canonical(intent.scope)!==canonical(FIXTURE_SCOPE)||!validOperation(intent.operation)||intent.operation.projectId!==FIXTURE_PROJECT)
      return {kind:'denied',reason:'Synthetic scope mismatch'};
    const actual=await digest({operation:intent.operation,scope:intent.scope,operationId:intent.operationId,createdAt:intent.createdAt});
    if(actual!==intent.digest)return {kind:'denied',reason:'Synthetic payload changed after preview'};
    const old=this.receipts.get(intent.operationId);
    if(old)return old.digest===actual?clone(old.result):{kind:'conflict',reason:'Same key different payload'};
    if(this.transient){this.transient=false;return {kind:'unavailable',reason:'Synthetic transient failure before commit'};}
    const op=intent.operation;
    let task:SafeTaskSnapshot;
    if(op.kind==='create'){
      task={id:this.ids(),projectId:op.projectId,revision:'1',title:op.title,status:'todo',evidence:[],decisions:[],handoffs:[],dependencies:[]};
    } else {
      const previous=this.tasks.get(op.taskId);
      if(!previous||previous.projectId!==op.projectId||previous.revision!==op.expectedRevision)return {kind:'conflict',reason:'Synthetic revision or scope changed'};
      task={...previous,revision:String(Number(previous.revision)+1)};
      if(op.kind==='frame'){
        if(task.frame||task.status!=='todo')return {kind:'conflict',reason:'Synthetic frame only once before claim'};
        task={...task,frame:{description:op.description,criteria:[...op.criteria],closeoutRequirement:op.closeoutRequirement}};
      }else if(op.kind==='claim'){
        if(!task.frame||task.status!=='todo')return {kind:'denied',reason:'Synthetic claim requires a framed ready task'};
        task={...task,status:'inprogress'};
      }else if(op.kind==='verify'){
        if(!task.evidence.length||task.status!=='inprogress')return {kind:'denied',reason:'Synthetic reviewer requires evidence'};
        task={...task,decisions:task.decisions.map(d=>({...d,state:'approved'})),evidence:[...task.evidence,{id:this.ids(),label:'Synthetic independent review receipt',kind:'review'}]};
      }else if(op.kind==='close'){
        if(task.status!=='inprogress'||!task.evidence.some(e=>e.kind==='review')||task.decisions.some(d=>d.state!=='approved'))return {kind:'denied',reason:'Synthetic evidence/review gate not satisfied'};
        task={...task,status:'done'};
      }else if(op.kind==='handoff'){
        if(task.status!=='inprogress')return {kind:'denied',reason:'Synthetic handoff requires active claimed task'};
        if(op.recipientId!==FIXTURE_RECIPIENT)return {kind:'denied',reason:'Synthetic recipient not approved'};
        task={...task,handoffs:[...task.handoffs,{id:this.ids(),recipientId:op.recipientId,objective:op.objective,criteria:op.criteria,state:'requested'}]};
      }else{
        const target=task.handoffs.find(h=>h.id===op.handoffId);
        if(!target||(op.kind==='acknowledge'?target.state!=='requested':target.state!=='acknowledged'))
          return {kind:'conflict',reason:'Synthetic handoff transition invalid'};
        task={...task,handoffs:task.handoffs.map(h=>h.id===op.handoffId?{...h,state:op.kind==='acknowledge'?'acknowledged':'completed'}:h)};
        if(op.kind==='complete-handoff')task={...task,evidence:[...task.evidence,{id:this.ids(),label:'Synthetic handoff receipt (not real evidence)',kind:'test'}]};
      }
    }
    this.tasks.set(task.id,task);
    const result:Outcome={kind:'accepted',task:clone(task),receipt:'synthetic:'+intent.operationId};
    this.receipts.set(intent.operationId,{digest:actual,result:clone(result)});
    if(this.interrupt){this.interrupt=false;return {kind:'uncertain',reason:'Synthetic timeout after commit; lookup receipt'};}
    return result;
  }
  async lookup(key:TaskId,signal:AbortSignal):Promise<Outcome>{
    return signal.aborted?{kind:'unavailable',reason:'Synthetic cancelled'}:clone(this.receipts.get(key)?.result??{kind:'unavailable',reason:'No synthetic receipt'});
  }
}

const FIXTURE_NOTE_BEGIN='<!-- baton-synthetic-status:start -->',FIXTURE_NOTE_END='<!-- baton-synthetic-status:end -->';
export interface FixtureWritebackPreview {base:string;taskId:TaskId;revision:string;from:number;to:number;text:string}
export class FixtureNote {
  private content='# Synthetic knowledge note\n\nThis note exists only in the local demonstration.\n';
  private expectedBlock:string|null=null;
  read(){return this.content;}
  simulateEdit(){this.content+='\nSynthetic concurrent editor change.\n';}
  preview(t:SafeTaskSnapshot):FixtureWritebackPreview|null {
    const from=this.content.indexOf(FIXTURE_NOTE_BEGIN),end=this.content.indexOf(FIXTURE_NOTE_END);
    if((from>=0)!==(end>=0)||from>=0&&end<from)return null;
    const to=end<0?this.content.length:end+FIXTURE_NOTE_END.length;
    if(from>=0&&this.content.slice(from,to)!==this.expectedBlock)return null;
    const block=[FIXTURE_NOTE_BEGIN,'SYNTHETIC ONLY - not a real note, task or evidence',
      'Task '+t.id+' | revision '+t.revision+' | status '+t.status,
      'Evidence: '+(t.evidence.map(e=>e.id+' ('+e.kind+')').join(', ')||'none'),
      'Decisions: '+(t.decisions.map(d=>d.id+' ('+d.state+')').join(', ')||'none'),
      'Handoffs: '+(t.handoffs.map(h=>h.id+' ('+h.state+')').join(', ')||'none'),FIXTURE_NOTE_END].join('\n');
    return {base:this.content,taskId:t.id,revision:t.revision,from:from<0?this.content.length:from,to,
      text:from<0?'\n'+block+'\n':block};
  }
  apply(preview:FixtureWritebackPreview,latest:SafeTaskSnapshot):boolean {
    if(preview.base!==this.content||preview.taskId!==latest.id||preview.revision!==latest.revision)return false;
    const current=this.preview(latest);
    if(!current||canonical(current)!==canonical(preview))return false;
    this.content=this.content.slice(0,current.from)+current.text+this.content.slice(current.to);
    this.expectedBlock=current.text.trim();
    return true;
  }
}
