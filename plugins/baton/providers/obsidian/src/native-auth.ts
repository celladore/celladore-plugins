import {PROPOSED_PROFILE} from './contract';
const p=PROPOSED_PROFILE;
const scopes=[...p.readScopes,p.createScope,p.frameScope,p.selfClaimScope,p.delegateScope,p.decisionResolveScope,p.evidenceVerifyScope,p.closeScope];
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const callbackPath='/oauth2redirect/celladore-baton-obsidian';
/** Proposed native public client OAuth state preparation. The host must first
 * bind a dedicated loopback-only listener to its own OS-allocated port, then
 * explicitly launch the system browser; this module does neither. No mobile,
 * embedded browser, token inspection, secret or refresh-token storage. */
export async function prepareNativeAuthorization(port:number,requested:readonly string[],now=Date.now){
  if(!Number.isInteger(port)||port<1024||port>65535||!Array.isArray(requested)||
     new Set(requested).size!==requested.length||!p.readScopes.every(x=>requested.includes(x))||
     !requested.every(x=>scopes.includes(x as never)))throw Error('Invalid native profile');
  const redirectUri='http://127.0.0.1:'+port+callbackPath,state=random();
  let verifier=random(),consumed=false;
  const expiresAt=now()+120000,scope=[...requested].sort().join(' ');
  const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const authorize=new URL('connect/authorize',p.issuer);
  authorize.search=new URLSearchParams({response_type:'code',client_id:p.presenter,redirect_uri:redirectUri,
    resource:p.resource,scope,state,code_challenge:challenge,code_challenge_method:'S256',prompt:'consent'}).toString();
  const invalidate=()=>{consumed=true;verifier='';};
  return {authorizeUrl:authorize.href,redirectUri,expiresAt,invalidate,finished:()=>consumed,
    /** Parse only callback from the bound native listener. Invalid unrelated
     * callbacks cannot consume the authenticated transaction. State-matching
     * callback consumes once, even if its supplied issuer/code is invalid. */
    consume(callback:string):URLSearchParams|null{
      if(consumed||now()>=expiresAt){invalidate();return null;}
      let u:URL;try{u=new URL(callback);}catch{return null;}
      if(!callback.startsWith(redirectUri+'?')||u.origin+u.pathname!==redirectUri||u.username||u.password||u.hash||u.searchParams.getAll('state').length!==1||
        u.searchParams.get('state')!==state)return null;
      const keys:string[]=[];u.searchParams.forEach((_,key)=>keys.push(key));keys.sort();
      const code=u.searchParams.get('code');
      const saved=verifier;invalidate();
      if(keys.join(',')!=='code,iss,state'||u.searchParams.get('iss')!==p.issuer||
        !code||code.length>16384||!/^[\x21-\x7e]+$/.test(code))return null;
      return new URLSearchParams({grant_type:'authorization_code',client_id:p.presenter,redirect_uri:redirectUri,
        code,code_verifier:saved,resource:p.resource});
    }
  };
}