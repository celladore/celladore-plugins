import type {TaskId} from './link';

// SOURCE PROPOSAL from independently reviewed Baton-side dormant seam.
// These identifiers are not deployed, registered, enabled or invoked here.
export const PROPOSED_PROFILE=Object.freeze({
  issuer:'https://identity.celladoresystems.com/',
  presenter:'celladore-baton-obsidian',
  resource:'https://app.baton.celladoresystems.com/api/obsidian-sync',
  callbackPattern:'http://127.0.0.1:<ephemeral 1024..65535>/oauth2redirect/celladore-baton-obsidian',
  readScopes:['baton.tasks.read','baton.space.owner.read'] as const,
  createScope:'baton.tasks.create',
  frameScope:'baton.tasks.write',
  selfClaimScope:'baton.tasks.claim.self',
  delegateScope:'baton.tasks.delegate',
  decisionResolveScope:'baton.tasks.decision.resolve',
  evidenceVerifyScope:'baton.tasks.evidence.verify',
  closeScope:'baton.tasks.close',
});
export type ValidationMethod='manual'|'automated_test'|'artifact_review'|'metric';
export type CloseoutRequirement='tests'|'pr_merged'|'deployment_verified'|'screenshot_evidence'|'baton_update'|'handoff';
export const VALIDATION_METHODS:readonly ValidationMethod[]=['manual','automated_test','artifact_review','metric'];
export const CLOSEOUT_REQUIREMENTS:readonly CloseoutRequirement[]=['tests','pr_merged','deployment_verified','screenshot_evidence','baton_update','handoff'];
export interface Criterion {criteria:string;validationMethod:ValidationMethod;requiredArtifact?:string}
export type TaskRevision=string&{readonly __revision:unique symbol};
export function parseRevision(value:string):TaskRevision|null {return /^[0-9a-f]{64}$/.test(value)?value as TaskRevision:null;}
export interface PageRequest {limit?:number;offset?:number}
export interface Page<T>{items:readonly T[];nextOffset:number|null}
export interface ProjectItem {id:TaskId;name:string;status:string}
export interface TaskListItem {id:TaskId;projectId:TaskId;title:string;status:string;priority:string}
export interface TaskDetail extends TaskListItem {description:string|null;ownerType:string;revision:TaskRevision}
export interface EvidenceItem {id:TaskId;kind:string;verification:string;createdAt:string;verifiedAt:string|null}
export interface DecisionItem {id:TaskId;state:string;question:string;questionTruncated:boolean;revision:string}
export interface HandoffItem {id:TaskId;status:string;fromType:string;toType:string;createdAt:string;completedAt:string|null}
export interface ScopedTaskResult {task:TaskDetail;evidence:Page<EvidenceItem>;decisions:Page<DecisionItem>;handoffs:Page<HandoffItem>}
export interface CreateRequest {projectId:TaskId;operationId:TaskId;title:string}
export interface FrameRequest {projectId:TaskId;taskId:TaskId;operationId:TaskId;expectedRevision:TaskRevision;
  description:string;criteria:readonly Criterion[];closeoutRequirement:CloseoutRequirement}
export interface CreateOutcome {status:'created'|'replayed';operationId:TaskId;task:TaskDetail}
export interface FrameOutcome {status:'framed'|'replayed'|'conflict';operationId:TaskId;task:TaskDetail}
export interface RecordedReceipt {status:'recorded';operationId:TaskId;task:TaskDetail}
export interface SelfClaimRequest {projectId:TaskId;taskId:TaskId;operationId:TaskId;expectedRevision:TaskRevision}
export interface SelfClaimOutcome {status:'claimed'|'replayed'|'conflict';operationId:TaskId;task:TaskDetail}
export interface AdmittedAgent {admissionId:TaskId;label:string;expiresAt:string}
export interface DelegateRequest extends SelfClaimRequest {admissionId:TaskId}
export interface DelegateOutcome {status:'delegated'|'replayed'|'conflict';operationId:TaskId;task:TaskDetail;delegationId?:TaskId}
export interface RecordedDelegation {status:'recorded';operationId:TaskId;task:TaskDetail;delegationId:TaskId}
export type OwnerAction='decision_resolve'|'evidence_verify'|'close';
export interface OwnerActionQuery {projectId:TaskId;taskId:TaskId;action:OwnerAction;entityId:TaskId}
export interface OwnerActionContext {action:OwnerAction;entityId:TaskId;state:string;revision:TaskRevision;criterionId?:TaskId}
export interface ResolveOwnerDecision extends SelfClaimRequest {decisionId:TaskId;choice:'proceed'|'stop';rationale:string}
export interface VerifyOwnerEvidence extends SelfClaimRequest {evidenceId:TaskId;choice:'pass'|'reject';rationale:string;observedDigestSha256:TaskRevision}
export interface CloseOwnerTask extends SelfClaimRequest {handoffId:TaskId}
export interface OwnerOutcome {status:'resolved'|'verified'|'rejected'|'closed'|'conflict';operationId:TaskId;context:OwnerActionContext}
export interface RecordedOwnerReceipt {status:'recorded';operationId:TaskId;context:OwnerActionContext}

/** Exact future port only. Denial/unavailability null; no implemented HTTP
 * endpoint, credential storage, route or connection. No note identifiers. */
export interface PersonalSessionBinding {issuer:string;presenter:string;audience:string;bindingRef:string;scopes:readonly string[];tokenExpiresAt:string}
export interface ObsidianPersonalSyncPort {
  getSession(query:Record<string,never>):Promise<PersonalSessionBinding|null>;
  listProjects(query:PageRequest):Promise<Page<ProjectItem>|null>;
  listTasks(query:PageRequest&{projectId:TaskId}):Promise<Page<TaskListItem>|null>;
  getTask(query:PageRequest&{projectId:TaskId;taskId:TaskId}):Promise<ScopedTaskResult|null>;
  create(request:CreateRequest):Promise<CreateOutcome|null>;
  readCreateReceipt(request:CreateRequest):Promise<RecordedReceipt|null>;
  frame(request:FrameRequest):Promise<FrameOutcome|null>;
  readFrameReceipt(request:FrameRequest):Promise<RecordedReceipt|null>;
  selfClaimTask(request:SelfClaimRequest):Promise<SelfClaimOutcome|null>;
  readSelfClaimReceipt(request:SelfClaimRequest):Promise<RecordedReceipt|null>;
  listAdmittedAgents(query:{projectId:TaskId}):Promise<{items:readonly AdmittedAgent[]}|null>;
  delegateTask(request:DelegateRequest):Promise<DelegateOutcome|null>;
  readDelegationReceipt(request:DelegateRequest):Promise<RecordedDelegation|null>;
  getOwnerAction(query:OwnerActionQuery):Promise<OwnerActionContext|null>;
  resolveOwnerDecision(request:ResolveOwnerDecision):Promise<OwnerOutcome|null>;
  verifyOwnerEvidence(request:VerifyOwnerEvidence):Promise<OwnerOutcome|null>;
  closeOwnerTask(request:CloseOwnerTask):Promise<OwnerOutcome|null>;
  readOwnerDecisionReceipt(request:ResolveOwnerDecision):Promise<RecordedOwnerReceipt|null>;
  readOwnerEvidenceReceipt(request:VerifyOwnerEvidence):Promise<RecordedOwnerReceipt|null>;
  readOwnerCloseReceipt(request:CloseOwnerTask):Promise<RecordedOwnerReceipt|null>;

}
export const disabledPersonalSync:ObsidianPersonalSyncPort=Object.freeze({
  async getSession(){return null;},async listProjects(){return null;},async listTasks(){return null;},async getTask(){return null;},
  async create(){return null;},async readCreateReceipt(){return null;},
  async frame(){return null;},async readFrameReceipt(){return null;},
  async selfClaimTask(){return null;},async readSelfClaimReceipt(){return null;},async listAdmittedAgents(){return null;},async delegateTask(){return null;},async readDelegationReceipt(){return null;},async getOwnerAction(){return null;},async resolveOwnerDecision(){return null;},
  async verifyOwnerEvidence(){return null;},async closeOwnerTask(){return null;},async readOwnerDecisionReceipt(){return null;},
  async readOwnerEvidenceReceipt(){return null;},async readOwnerCloseReceipt(){return null;}
});
export const normalizeText=(text:string)=>text.replace(/\r\n?/g,'\n').normalize('NFC').trim();
export function boundedText(text:unknown,max:number):text is string {
  return typeof text==='string'&&text.length>0&&normalizeText(text)===text&&new TextEncoder().encode(text).length<=max;
}
export function validCriteria(values:unknown):values is readonly Criterion[]{
  if(!Array.isArray(values)||values.length<1||values.length>8)return false;
  const seen=new Set<string>();
  for(const value of values){
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['criteria','validationMethod','requiredArtifact'].includes(k))
      ||!boundedText(value.criteria,500)||seen.has(value.criteria)||!VALIDATION_METHODS.includes(value.validationMethod)
      ||(value.requiredArtifact!==undefined&&!boundedText(value.requiredArtifact,256)))return false;
    seen.add(value.criteria);
  }
  return true;
}
