import {PROPOSED_PROFILE,boundedText,validCriteria,CLOSEOUT_REQUIREMENTS,parseRevision,
  type ObsidianPersonalSyncPort,type CreateRequest,type FrameRequest,type SelfClaimRequest,type DelegateRequest,
  type ResolveOwnerDecision,type VerifyOwnerEvidence,type CloseOwnerTask,type TaskDetail,type OwnerActionContext,
  type AdmittedAgent,type PersonalSessionBinding,type OwnerActionQuery,type PageRequest,type Page,type ScopedTaskResult,type ProjectItem,type TaskListItem} from './contract';
import {parseTaskId,type TaskId} from './link';
import {digest,randomId} from './workbench';

// Candidate controller. It is intentionally not registered with the plugin;
// only a separately authenticated transport can instantiate a session. Neither
// the vault, a note, a token claim nor a local preference establishes authority.
interface CurrentConnection {
  readonly bindingRef:string;
  readonly expiresAt:number;
  readonly grantedScopes:readonly string[];
  readonly port:ObsidianPersonalSyncPort;
}
export type Mutation =
  | {kind:'create';request:CreateRequest}
  | {kind:'frame';request:FrameRequest}
  | {kind:'claim';request:SelfClaimRequest}
  | {kind:'delegate';request:DelegateRequest}
  | {kind:'decision';request:ResolveOwnerDecision}
  | {kind:'verify';request:VerifyOwnerEvidence}
  | {kind:'close';request:CloseOwnerTask};
export type Preview={readonly mutation:Mutation;readonly digest:string;readonly expiresAt:number};
type State='recorded'|'conflict'|'uncertain';
export interface ReceiptRecoveryRecord {version:1;bindingRef:string;mutation:Mutation;preparedAt:number;digest:string}
export interface ReadbackTicket {readonly snapshot:ScopedTaskResult;readonly noteId:TaskId;readonly expiresAt:number}
export interface ReceiptState {state:State;operationId:TaskId;task?:TaskDetail;context?:OwnerActionContext;delegationId?:TaskId}
const p=PROPOSED_PROFILE;
const capability={create:p.createScope,frame:p.frameScope,claim:p.selfClaimScope,delegate:p.delegateScope,
  decision:p.decisionResolveScope,verify:p.evidenceVerifyScope,close:p.closeScope} as const;
const id=(x:unknown):x is TaskId=>typeof x==='string'&&parseTaskId(x)===x;
const rev=(x:unknown)=>typeof x==='string'&&parseRevision(x)!==null;
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const exact=(x:unknown, keys:readonly string[], optional:readonly string[]=[]):x is Record<string,unknown>=>{
  if(!x||typeof x!=='object'||Array.isArray(x))return false;
  const fields=Object.keys(x);
  return keys.every(k=>fields.includes(k))&&fields.every(k=>keys.includes(k)||optional.includes(k));
};
const str=(x:unknown,max:number)=>typeof x==='string'&&new TextEncoder().encode(x).length<=max;
const date=(x:unknown):x is string=>typeof x==='string'&&x.length<=35&&Number.isFinite(Date.parse(x));
const task=(x:unknown,projectId:TaskId,taskId?:TaskId):x is TaskDetail=>
  exact(x,['id','projectId','title','status','priority','description','ownerType','revision'])&&
  id(x.id)&&(!taskId||x.id===taskId)&&x.projectId===projectId&&str(x.title,4096)&&str(x.status,100)&&
  str(x.priority,100)&&(x.description===null||str(x.description,16384))&&str(x.ownerType,100)&&rev(x.revision);
const page=(x:unknown,check:(v:unknown)=>boolean)=>exact(x,['items','nextOffset'])&&
  Array.isArray(x.items)&&x.items.length<=50&&x.items.every(check)&&
  (x.nextOffset===null||Number.isSafeInteger(x.nextOffset)&&Number(x.nextOffset)>=0&&Number(x.nextOffset)<=10000);
const pageQuery=(q:PageRequest)=>exact(q,[],['limit','offset'])&&
  (q.limit===undefined||typeof q.limit==='number'&&Number.isInteger(q.limit)&&q.limit>=1&&q.limit<=50)&&
  (q.offset===undefined||typeof q.offset==='number'&&Number.isInteger(q.offset)&&q.offset>=0&&q.offset<=10000);
const valid=(m:Mutation)=> {
  if(!exact(m,['kind','request'])||!m.request||!id(m.request.operationId)||!id(m.request.projectId))return false;
  const r=m.request,b=['projectId','taskId','operationId','expectedRevision'];
  if(m.kind==='create')return exact(r,['projectId','operationId','title'])&&boundedText(m.request.title,256);
  if(!('taskId'in r)||!id(r.taskId)||!rev(r.expectedRevision))return false;
  switch(m.kind){
    case 'frame':return exact(r,[...b,'description','criteria','closeoutRequirement'])&&boundedText(m.request.description,4000)&&validCriteria(m.request.criteria)&&CLOSEOUT_REQUIREMENTS.includes(m.request.closeoutRequirement);
    case 'claim':return exact(r,b);
    case 'delegate':return exact(r,[...b,'admissionId'])&&id(m.request.admissionId);
    case 'decision':return exact(r,[...b,'decisionId','choice','rationale'])&&id(m.request.decisionId)&&['proceed','stop'].includes(m.request.choice)&&boundedText(m.request.rationale,1900);
    case 'verify':return exact(r,[...b,'evidenceId','choice','rationale','observedDigestSha256'])&&id(m.request.evidenceId)&&['pass','reject'].includes(m.request.choice)&&boundedText(m.request.rationale,1000)&&rev(m.request.observedDigestSha256);
    case 'close':return exact(r,[...b,'handoffId'])&&id(m.request.handoffId);
    default:return false;
  }
};
const context=(x:unknown,q:OwnerActionQuery):x is OwnerActionContext=>exact(x,['action','entityId','state','revision'],['criterionId'])&&
  x.action===q.action&&x.entityId===q.entityId&&str(x.state,100)&&rev(x.revision)&&
  (q.action==='evidence_verify'?id(x.criterionId):x.criterionId===undefined);
const ownerQuery=(m:Extract<Mutation,{kind:'decision'|'verify'|'close'}>):OwnerActionQuery=>({
  projectId:m.request.projectId,taskId:m.request.taskId,
  action:m.kind==='decision'?'decision_resolve':m.kind==='verify'?'evidence_verify':'close',
  entityId:m.kind==='decision'?m.request.decisionId:m.kind==='verify'?m.request.evidenceId:m.request.handoffId});
export function recoveryShape(x:unknown):x is ReceiptRecoveryRecord {
  try{return exact(x,['version','bindingRef','mutation','preparedAt','digest'])&&x.version===1&&rev(x.bindingRef)&&rev(x.digest)&&
    Number.isSafeInteger(x.preparedAt)&&valid(x.mutation as Mutation);}
  catch{return false;}
}
function bindingValid(x:unknown,now:number):x is PersonalSessionBinding {
  return exact(x,['issuer','presenter','audience','bindingRef','scopes','tokenExpiresAt'])&&x.issuer===p.issuer&&x.presenter===p.presenter&&x.audience===p.resource&&
    rev(x.bindingRef)&&date(x.tokenExpiresAt)&&Date.parse(x.tokenExpiresAt)>now&&Array.isArray(x.scopes)&&
    new Set(x.scopes).size===x.scopes.length&&p.readScopes.every(s=>(x.scopes as unknown[]).includes(s))&&
    x.scopes.every(s=>typeof s==='string'&&[...p.readScopes,...Object.values(capability)].includes(s as never));
}
/** Dedicated session only. The injected native authority must first verify
 * current account/person/space. This controller never claims that a token or
 * this local scope is authorization; Baton rechecks authority per operation.
 * State is memory-only; no offline replay, note writes or agent invocation. */
export class ConnectedSession {
  private closed=false;
  private listeners=new Set<()=>void>();
  private expiryTimer:ReturnType<typeof setTimeout>|undefined;
  private pending=new Map<TaskId,Preview>();
  private uncertain=new Map<TaskId,Mutation>();
  private used=new Set<TaskId>();
  private busy=false;
  private readbacks=new WeakMap<ReadbackTicket,{digest:string;tag:string}>();
  private readonly connection:CurrentConnection;
  private constructor(connection:CurrentConnection,private now=Date.now,private ids=randomId){
    this.connection={bindingRef:connection.bindingRef,expiresAt:connection.expiresAt,grantedScopes:[...connection.grantedScopes].sort(),port:connection.port};
  }
  /** Obtain the opaque session binding from the protected server bootstrap,
   * not user input or a bearer claim. No raw owner identifiers leave Baton. */
  static async open(port:ObsidianPersonalSyncPort,now=Date.now,ids=randomId):Promise<ConnectedSession|null>{
    try{const x=await port.getSession({});if(!bindingValid(x,now()))return null;
      return new ConnectedSession({bindingRef:x.bindingRef,expiresAt:Date.parse(x.tokenExpiresAt),grantedScopes:x.scopes,port},now,ids);
    }catch{return null;}
  }
  private current(scope?:string){
    if(!this.closed&&this.now()>=this.connection.expiresAt)this.close();
    return !this.closed&&(!scope||this.connection.grantedScopes.includes(scope));
  }
  /** UI-only invalidation signal. No background polling or provider request. */
  onInvalidate(listener:()=>void):()=>void{
    if(!this.current()){listener();return ()=>{};}
    this.listeners.add(listener);
    if(!this.expiryTimer){
      this.expiryTimer=setTimeout(()=>this.close(),Math.min(2147483647,Math.max(0,this.connection.expiresAt-this.now())));
      if(typeof this.expiryTimer==='object')this.expiryTimer.unref?.();
    }
    return ()=>{this.listeners.delete(listener);if(!this.listeners.size){clearTimeout(this.expiryTimer);this.expiryTimer=undefined;}};
  }
  private redact(){for(const listener of [...this.listeners]){try{listener();}catch{/* subscriber cannot alter authority */}}}
  private async checkCurrent(scope?:string){
    if(!this.current(scope))return false;
    try{
      const x=await this.connection.port.getSession({});
      if(!this.current(scope)||!bindingValid(x,this.now())){this.redact();return false;}
      if(x.bindingRef!==this.connection.bindingRef||Date.parse(x.tokenExpiresAt)!==this.connection.expiresAt||
          JSON.stringify([...x.scopes].sort())!==JSON.stringify(this.connection.grantedScopes)){
        this.close();return false;
      }
      return true;
    }catch{this.redact();return false;}
  }
  close(){if(this.closed)return;this.closed=true;clearTimeout(this.expiryTimer);this.expiryTimer=undefined;this.pending.clear();this.uncertain.clear();this.used.clear();this.readbacks=new WeakMap();this.redact();this.listeners.clear();}
  async listProjects(q:PageRequest={}):Promise<Page<ProjectItem>|null>{
    if(!this.current()||!pageQuery(q))return null;
    try{if(!await this.checkCurrent())return null;const r=await this.connection.port.listProjects(copy(q));return await this.checkCurrent()&&page(r,x=>exact(x,['id','name','status'])&&id(x.id)&&str(x.name,1024)&&str(x.status,100))&&(r!.nextOffset===null||r!.nextOffset>(q.offset??0))?copy(r!):null;}catch{return null;}
  }
  async listTasks(projectId:TaskId,q:PageRequest={}):Promise<Page<TaskListItem>|null>{
    if(!this.current()||!id(projectId)||!pageQuery(q))return null;
    try{if(!await this.checkCurrent())return null;const r=await this.connection.port.listTasks({...copy(q),projectId});return await this.checkCurrent()&&page(r,x=>exact(x,['id','projectId','title','status','priority'])&&id(x.id)&&x.projectId===projectId&&str(x.title,4096)&&str(x.status,100)&&str(x.priority,100))&&(r!.nextOffset===null||r!.nextOffset>(q.offset??0))?copy(r!):null;}catch{return null;}
  }
  async read(projectId:TaskId,taskId:TaskId,q:PageRequest={}):Promise<ScopedTaskResult|null>{
    if(!this.current()||!id(projectId)||!id(taskId)||!pageQuery(q))return null;
    try{if(!await this.checkCurrent())return null;const r=await this.connection.port.getTask({...copy(q),projectId,taskId});return await this.checkCurrent()&&
      exact(r,['task','evidence','decisions','handoffs'])&&task(r.task,projectId,taskId)&&
      page(r.evidence,x=>exact(x,['id','kind','verification','createdAt','verifiedAt'])&&id(x.id)&&str(x.kind,100)&&str(x.verification,100)&&date(x.createdAt)&&(x.verifiedAt===null||date(x.verifiedAt)))&&
      page(r.decisions,x=>exact(x,['id','state','question','questionTruncated','revision'])&&id(x.id)&&str(x.state,100)&&str(x.question,4096)&&typeof x.questionTruncated==='boolean'&&str(x.revision,64))&&
      page(r.handoffs,x=>exact(x,['id','status','fromType','toType','createdAt','completedAt'])&&id(x.id)&&str(x.status,100)&&str(x.fromType,100)&&str(x.toType,100)&&date(x.createdAt)&&(x.completedAt===null||date(x.completedAt)))&&[r.evidence,r.decisions,r.handoffs].every(v=>(v as Page<unknown>).nextOffset===null||(v as Page<unknown>).nextOffset!>(q.offset??0))?copy(r) as ScopedTaskResult:null;
    }catch{return null;}
  }
  /** A writeback ticket is generated only by a current verified read and is
   * valid only within this session. A separately fetched changed snapshot
   * invalidates it, even if task revision did not change with child rows. */
  async readback(projectId:TaskId,taskId:TaskId,noteId:TaskId):Promise<ReadbackTicket|null>{
    if(!id(noteId))return null;
    const snapshot=await this.read(projectId,taskId);
    if(!snapshot||!this.current())return null;
    const ticket:ReadbackTicket=Object.freeze({snapshot,noteId,expiresAt:Math.min(this.now()+120000,this.connection.expiresAt)});
    const [hash,tag]=await Promise.all([digest(snapshot),digest({kind:'obsidian-note-binding-v1',bindingRef:this.connection.bindingRef,noteId})]);
    if(!this.current()||this.now()>=ticket.expiresAt)return null;
    this.readbacks.set(ticket,{digest:hash,tag});return ticket;
  }
  async readbackTag(ticket:ReadbackTicket):Promise<string|null>{
    const fact=this.readbacks.get(ticket);
    return fact&&this.current()&&this.now()<ticket.expiresAt&&await digest(ticket.snapshot)===fact.digest?fact.tag:null;
  }
  async verifyReadback(ticket:ReadbackTicket):Promise<boolean>{
    const fact=this.readbacks.get(ticket);
    if(!fact||!await this.readbackTag(ticket))return false;
    const current=await this.read(ticket.snapshot.task.projectId,ticket.snapshot.task.id);
    if(!current||!this.current()||this.now()>=ticket.expiresAt)return false;
    const ok=await digest(current)===fact.digest;
    if(!ok||!this.current()||this.now()>=ticket.expiresAt||this.readbacks.get(ticket)!==fact)return false;
    this.readbacks.delete(ticket);return true;
  }
  async admittedAgents(projectId:TaskId):Promise<readonly AdmittedAgent[]|null>{
    if(!this.current(p.delegateScope)||!id(projectId))return null;
    try{if(!await this.checkCurrent(p.delegateScope))return null;const r=await this.connection.port.listAdmittedAgents({projectId});return await this.checkCurrent(p.delegateScope)&&exact(r,['items'])&&Array.isArray(r.items)&&r.items.length<=20&&
      r.items.every(x=>exact(x,['admissionId','label','expiresAt'])&&id(x.admissionId)&&str(x.label,1024)&&date(x.expiresAt)&&Date.parse(x.expiresAt)>this.now())?copy(r.items):null;}catch{return null;}
  }
  async readOwnerAction(q:OwnerActionQuery):Promise<OwnerActionContext|null>{
    if(!exact(q,['projectId','taskId','action','entityId'])||!id(q.projectId)||!id(q.taskId)||!id(q.entityId))return null;
    const scope=q.action==='decision_resolve'?p.decisionResolveScope:q.action==='evidence_verify'?p.evidenceVerifyScope:q.action==='close'?p.closeScope:null;
    if(!scope||!this.current(scope))return null;
    try{if(!await this.checkCurrent(scope))return null;const r=await this.connection.port.getOwnerAction(copy(q));return await this.checkCurrent(scope)&&context(r,q)?copy(r):null;}catch{return null;}
  }
  /** Preview is a pure local intent. User must explicitly confirm this exact
   * immutable payload; callers cannot substitute another operation on retry. */
  async preview(m:Mutation):Promise<Preview|null>{
    if(!valid(m)||this.uncertain.size||!this.current(capability[m.kind])||this.pending.size+this.used.size>=100||this.pending.has(m.request.operationId)||this.used.has(m.request.operationId))return null;
    const mutation=copy(m),key=mutation.request.operationId,expiresAt=Math.min(this.connection.expiresAt,this.now()+120000);
    const hash=await digest({mutation,bindingRef:this.connection.bindingRef,expiresAt});
    if(!this.current(capability[m.kind])||this.now()>=expiresAt||this.pending.has(key)||this.used.has(key))return null;
    const r={mutation,digest:hash,expiresAt};this.pending.set(key,copy(r));return copy(r);
  }
  /** Optional explicit encrypted recovery export BEFORE a mutation may be
   * sent. A restored record is receipt-lookup-only, even if the operation
   * was never actually dispatched or a subsequent authorization changed. */
  async prepareReceiptRecovery(preview:Preview):Promise<ReceiptRecoveryRecord|null>{
    const key=preview?.mutation?.request?.operationId,old=this.pending.get(key);
    if(!old||this.busy||this.uncertain.size||this.now()>=old.expiresAt||!this.current(capability[old.mutation.kind]))return null;
    if(preview.digest!==old.digest||await digest({mutation:preview.mutation,bindingRef:this.connection.bindingRef,expiresAt:preview.expiresAt})!==old.digest)return null;
    const record={version:1 as const,bindingRef:this.connection.bindingRef,mutation:copy(old.mutation),preparedAt:this.now()};
    const hash=await digest(record);
    return this.current(capability[old.mutation.kind])&&this.now()<old.expiresAt&&this.pending.get(key)===old&&!this.busy&&!this.uncertain.size?
      {...record,digest:hash}:null;
  }
  async restoreReceiptRecovery(x:unknown):Promise<boolean>{
    if(!recoveryShape(x)||this.busy||this.pending.size||this.uncertain.size||x.bindingRef!==this.connection.bindingRef||
       this.used.has(x.mutation.request.operationId)||!this.current(capability[x.mutation.kind]))return false;
    const record=copy(x),op=record.mutation.request.operationId;
    const fresh=()=>record.preparedAt<=this.now()&&this.now()-record.preparedAt<86400000;
    if(!fresh())return false;
    this.busy=true;
    try{
      const {digest:hash,...fields}=record;
      if(await digest(fields)!==hash||!await this.checkCurrent(capability[record.mutation.kind])||
          !fresh()||this.pending.size||this.uncertain.size||this.used.has(op))return false;
      this.used.add(op);this.uncertain.set(op,record.mutation);return true;
    }catch{return false;}finally{this.busy=false;}
  }
  pendingReceipts(){return this.current()?[...this.uncertain.keys()]:[];}
  operationId(){return this.ids();}
  cancel(operationId:TaskId){this.pending.delete(operationId);}
  async confirm(preview:Preview,stillApproved:()=>boolean=()=>true):Promise<ReceiptState|null>{
    const approved=()=>{try{return stillApproved()===true;}catch{return false;}};
    const key=preview?.mutation?.request?.operationId,old=this.pending.get(key);
    if(!old||!approved()||this.uncertain.size||this.busy||this.now()>=old.expiresAt||!this.current(capability[old.mutation.kind]))return null;
    if(preview.digest!==old.digest||await digest({mutation:preview.mutation,bindingRef:this.connection.bindingRef,expiresAt:preview.expiresAt})!==old.digest)return null;
    if(!approved()||this.busy||this.uncertain.size||this.pending.get(key)!==old||this.now()>=old.expiresAt||!this.current(capability[old.mutation.kind]))return null;
    // Reserve before the first asynchronous call. Unknown response never
    // resubmits a mutation; only exact receipt lookup can resolve it.
    this.pending.delete(key);this.used.add(key);
    return this.run(old.mutation,false,old.expiresAt,approved);
  }
  async reconcile(operationId:TaskId):Promise<ReceiptState|null>{
    const m=this.uncertain.get(operationId);
    return !m||this.busy||!this.current(capability[m.kind])?null:this.run(m,true);
  }
  private async run(m:Mutation,lookup:boolean,approvalDeadline?:number,approved:()=>boolean=()=>false):Promise<ReceiptState|null>{
    const port=this.connection.port,r=m.request,op=r.operationId;
    this.busy=true;
    let dispatched=false;
    try{
      if(!await this.checkCurrent(capability[m.kind]))return null;
      if(!lookup){
        if(approvalDeadline===undefined||this.now()>=approvalDeadline||!approved())return null;
        this.uncertain.set(op,m);
      }
      dispatched=true;
      let out:unknown;
      switch(m.kind){
        case 'create':out=await (lookup?port.readCreateReceipt(m.request):port.create(m.request));break;
        case 'frame':out=await (lookup?port.readFrameReceipt(m.request):port.frame(m.request));break;
        case 'claim':out=await (lookup?port.readSelfClaimReceipt(m.request):port.selfClaimTask(m.request));break;
        case 'delegate':out=await (lookup?port.readDelegationReceipt(m.request):port.delegateTask(m.request));break;
        case 'decision':out=await (lookup?port.readOwnerDecisionReceipt(m.request):port.resolveOwnerDecision(m.request));break;
        case 'verify':out=await (lookup?port.readOwnerEvidenceReceipt(m.request):port.verifyOwnerEvidence(m.request));break;
        case 'close':out=await (lookup?port.readOwnerCloseReceipt(m.request):port.closeOwnerTask(m.request));break;
      }
      if(!await this.checkCurrent(capability[m.kind]))return {state:'uncertain',operationId:op};
      const uncertain={state:'uncertain' as const,operationId:op};
      if(!exact(out,['status','operationId'],['task','context','delegationId'])||out.operationId!==op)return uncertain;
      const conflict=!lookup&&out.status==='conflict';
      const statuses=m.kind==='create'?['created','replayed']:m.kind==='frame'?['framed','replayed']:m.kind==='claim'?['claimed','replayed']:
        m.kind==='delegate'?['delegated','replayed']:m.kind==='decision'?['resolved']:m.kind==='verify'?[m.request.choice==='pass'?'verified':'rejected']:['closed'];
      if(!conflict&&(lookup?out.status!=='recorded':!statuses.includes(out.status as string)))return uncertain;
      let result:ReceiptState;
      if(m.kind==='decision'||m.kind==='verify'||m.kind==='close'){
        if(!exact(out,['status','operationId','context'])||!context(out.context,ownerQuery(m)))return uncertain;
        result={state:conflict?'conflict':'recorded',operationId:op,context:copy(out.context)};
      }else{
        const delegated=m.kind==='delegate'&&!conflict;
        if(!exact(out,delegated?['status','operationId','task','delegationId']:['status','operationId','task'])||
           !task(out.task,r.projectId,'taskId'in r?r.taskId:undefined)||delegated&&!id(out.delegationId))return uncertain;
        result={state:conflict?'conflict':'recorded',operationId:op,task:copy(out.task),...(delegated?{delegationId:out.delegationId as TaskId}:{})};
      }
      this.uncertain.delete(op);return result;
    }catch{return dispatched?{state:'uncertain',operationId:op}:null;}
    finally{this.busy=false;}
  }
}