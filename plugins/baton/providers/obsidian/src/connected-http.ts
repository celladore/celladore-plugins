import {PROPOSED_PROFILE,validCriteria,boundedText,CLOSEOUT_REQUIREMENTS,parseRevision,type ObsidianPersonalSyncPort} from './contract';
import {parseTaskId} from './link';
const p=PROPOSED_PROFILE;
const bearer=(v:string)=>typeof v==='string'&&v.length>=1&&v.length<=16384&&/^[A-Za-z0-9._~+/-]+=*$/.test(v);
const utf8=new TextEncoder();
const limit=512*1024;
const allowedOperations=[
  'getSession','listProjects','listTasks','getTask','createTask','readCreateReceipt','frameTask','readFrameReceipt',
  'selfClaimTask','readSelfClaimReceipt','listAdmittedAgents','delegateTask','readDelegationReceipt',
  'getOwnerAction','resolveOwnerDecision','verifyOwnerEvidence','closeOwnerTask',
  'readOwnerDecisionReceipt','readOwnerEvidenceReceipt','readOwnerCloseReceipt'
] as const;
type Method=typeof allowedOperations[number];
const isId=(x:unknown)=>typeof x==='string'&&parseTaskId(x)===x;
const revision=(x:unknown)=>typeof x==='string'&&parseRevision(x)!==null;
function validInput(method:Method,input:unknown){
  if(!input||typeof input!=='object'||Array.isArray(input))return false;
  const x=input as Record<string,unknown>,keys=Object.keys(x);
  const exact=(required:string[],optional:string[]=[])=>required.every(k=>keys.includes(k))&&keys.every(k=>required.includes(k)||optional.includes(k));
  const paging=()=>((x.limit===undefined||typeof x.limit==='number'&&Number.isInteger(x.limit)&&x.limit>=1&&x.limit<=50)&&
    (x.offset===undefined||typeof x.offset==='number'&&Number.isInteger(x.offset)&&x.offset>=0&&x.offset<=10000));
  if(method==='getSession')return exact([]);
  if(method==='listProjects')return exact([],['limit','offset'])&&paging();
  if(!isId(x.projectId))return false;
  if(method==='listTasks')return exact(['projectId'],['limit','offset'])&&paging();
  if(method==='listAdmittedAgents')return exact(['projectId']);
  if(method==='createTask'||method==='readCreateReceipt')return exact(['projectId','operationId','title'])&&isId(x.operationId)&&boundedText(x.title,256);
  if(!isId(x.taskId))return false;
  if(method==='getTask')return exact(['projectId','taskId'],['limit','offset'])&&paging();
  if(method==='getOwnerAction')return exact(['projectId','taskId','entityId','action'])&&isId(x.entityId)&&typeof x.action==='string'&&['decision_resolve','evidence_verify','close'].includes(x.action);
  if(!isId(x.operationId)||!revision(x.expectedRevision))return false;
  const base=['projectId','taskId','operationId','expectedRevision'];
  if(method==='selfClaimTask'||method==='readSelfClaimReceipt')return exact(base);
  if(method==='frameTask'||method==='readFrameReceipt')return exact([...base,'description','criteria','closeoutRequirement'])&&boundedText(x.description,4000)&&validCriteria(x.criteria)&&typeof x.closeoutRequirement==='string'&&CLOSEOUT_REQUIREMENTS.includes(x.closeoutRequirement as never);
  if(method==='delegateTask'||method==='readDelegationReceipt')return exact([...base,'admissionId'])&&isId(x.admissionId);
  if(method==='resolveOwnerDecision'||method==='readOwnerDecisionReceipt')return exact([...base,'decisionId','choice','rationale'])&&isId(x.decisionId)&&typeof x.choice==='string'&&['proceed','stop'].includes(x.choice)&&boundedText(x.rationale,1900);
  if(method==='verifyOwnerEvidence'||method==='readOwnerEvidenceReceipt')return exact([...base,'evidenceId','choice','rationale','observedDigestSha256'])&&isId(x.evidenceId)&&typeof x.choice==='string'&&['pass','reject'].includes(x.choice)&&boundedText(x.rationale,1000)&&revision(x.observedDigestSha256);
  if(method==='closeOwnerTask'||method==='readOwnerCloseReceipt')return exact([...base,'handoffId'])&&isId(x.handoffId);
  return false;
}
/** Proposed exact transport coordinated with Baton server candidate. Not used
 * by the installed plugin. No configurable host, cookie, query, redirect,
 * response logging or automatic retry. Token remains in closure and is lost
 * on close. This is not a bearer validation or ownership proof mechanism. */
export function proposedHttpPort(token:string,expiresAt:number,request:typeof fetch,now=Date.now):
  {port:ObsidianPersonalSyncPort;close():void} {
  if(typeof request!=='function'||!bearer(token)||!Number.isSafeInteger(expiresAt)||expiresAt<=now())throw Error('Connection unavailable');
  let secret=token,closed=false;
  const active=new Set<AbortController>();
  async function call<T>(operation:Method,input:unknown):Promise<T|null>{
    if(closed||now()>=expiresAt||active.size>=1||!allowedOperations.includes(operation)||!validInput(operation,input))return null;
    const body=JSON.stringify({operation,input});
    if(utf8.encode(body).length>32768)return null;
    const abort=new AbortController();active.add(abort);
    const timeout=setTimeout(()=>abort.abort(),Math.min(10000,Math.max(1,expiresAt-now())));
    try{
      const response=await request(p.resource,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json',Accept:'application/json'},
        credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',body,signal:abort.signal});
      if(closed||now()>=expiresAt||abort.signal.aborted||response.status!==200||
        response.redirected||(response.url&&response.url!==p.resource)||
        !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||'')||
        !/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')||'')||
        !response.body){void response.body?.cancel().catch(()=>{});return null;}
      const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
      let size=0,json='';
      try{for(;;){const r=await reader.read();if(r.done)break;
        size+=r.value.byteLength;if(size>limit||abort.signal.aborted||closed)return null;
        json+=decoder.decode(r.value,{stream:true});}
        json+=decoder.decode();
      }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
      if(closed||now()>=expiresAt||abort.signal.aborted)return null;
      const parsed=JSON.parse(json);
      return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&Object.keys(parsed).length===1&&Object.prototype.hasOwnProperty.call(parsed,'result')?parsed.result as T:null;
    }catch{return null;}
    finally{clearTimeout(timeout);active.delete(abort);abort.abort();}
  }
  const port:ObsidianPersonalSyncPort={
    getSession:q=>call('getSession',q),listProjects:q=>call('listProjects',q),listTasks:q=>call('listTasks',q),getTask:q=>call('getTask',q),
    create:q=>call('createTask',q),readCreateReceipt:q=>call('readCreateReceipt',q),
    frame:q=>call('frameTask',q),readFrameReceipt:q=>call('readFrameReceipt',q),
    selfClaimTask:q=>call('selfClaimTask',q),readSelfClaimReceipt:q=>call('readSelfClaimReceipt',q),
    listAdmittedAgents:q=>call('listAdmittedAgents',q),delegateTask:q=>call('delegateTask',q),readDelegationReceipt:q=>call('readDelegationReceipt',q),
    getOwnerAction:q=>call('getOwnerAction',q),resolveOwnerDecision:q=>call('resolveOwnerDecision',q),
    verifyOwnerEvidence:q=>call('verifyOwnerEvidence',q),closeOwnerTask:q=>call('closeOwnerTask',q),
    readOwnerDecisionReceipt:q=>call('readOwnerDecisionReceipt',q),readOwnerEvidenceReceipt:q=>call('readOwnerEvidenceReceipt',q),
    readOwnerCloseReceipt:q=>call('readOwnerCloseReceipt',q)
  };
  return {port:Object.freeze(port),close(){closed=true;secret='';for(const a of active)a.abort();}};
}