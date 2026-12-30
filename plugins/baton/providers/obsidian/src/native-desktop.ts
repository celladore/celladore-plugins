import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {PROPOSED_PROFILE} from './contract';
import {prepareNativeAuthorization} from './native-auth';
import {proposedHttpPort} from './connected-http';
import {ConnectedSession} from './connected';
const p=PROPOSED_PROFILE;
const tokenEndpoint=new URL('connect/token',p.issuer).href;
const maxResponse=512*1024;
/** Actual native loopback-only listener, source candidate unmounted.
 * No browser launch or token handling occurs automatically. The caller must
 * explicitly open the returned fixed Identity authorize URL in the system
 * browser, then await one callback. Invalid unrelated requests do not consume
 * state, matching invalid callbacks terminate the transaction. */
export async function bindNativeLoopback(requested:readonly string[], now=Date.now){
  let auth:Awaited<ReturnType<typeof prepareNativeAuthorization>>|null=null;
  let complete!:(form:URLSearchParams|null)=>void;
  const outcome=new Promise<URLSearchParams|null>(resolve=>{complete=resolve;});
  let ended=false,timer:ReturnType<typeof setTimeout>|undefined;
  const end=(form:URLSearchParams|null)=>{
    if(ended)return;ended=true;clearTimeout(timer);auth?.invalidate();server.close();server.closeAllConnections();complete(form);
  };
  const reply=(res:ServerResponse,status:number)=>{
    res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache',
      'Content-Security-Policy':"default-src 'none'",'X-Content-Type-Options':'nosniff','Connection':'close',
      'Referrer-Policy':'no-referrer'});
    res.end(status===200?'Authorization received. Return to Obsidian.':'Authorization unavailable. Return to Obsidian.');
  };
  const server=createServer({maxHeaderSize:8192,requestTimeout:5000,headersTimeout:5000},(req:IncomingMessage,res:ServerResponse)=>{
    const a=auth,host=a?new URL(a.redirectUri).host:null;
    const hostCount=req.rawHeaders.filter((_,i)=>i%2===0&&req.rawHeaders[i]?.toLowerCase()==='host').length;
    if(ended||!a||req.socket.remoteAddress!=='127.0.0.1'||hostCount!==1||req.headers.host!==host||
        req.method!=='GET'||req.headers['transfer-encoding']||
        req.headers['content-length']&&req.headers['content-length']!=='0'||
        !req.url||req.url.length>32768||!req.url.startsWith('/oauth2redirect/celladore-baton-obsidian?')){
      reply(res,400);return;
    }
    const form=a.consume('http://'+host+req.url);
    if(form||a.finished()){
      // Send fixed text before closing the listener, never reflect code/state.
      res.once('finish',()=>end(form));reply(res,form?200:400);
    }else reply(res,400);
  });
  server.maxConnections=4;server.keepAliveTimeout=1000;
  try{
    await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve());});
    const address=server.address();
    if(!address||typeof address==='string'||address.address!=='127.0.0.1')throw Error('Loopback unavailable');
    auth=await prepareNativeAuthorization(address.port,requested,now);
    timer=setTimeout(()=>end(null),Math.max(1,auth.expiresAt-now()));
    server.on('error',()=>end(null));
    return {authorizeUrl:auth.authorizeUrl,redirectUri:auth.redirectUri,waitForCode:()=>outcome,cancel:()=>end(null)};
  }catch{end(null);throw Error('Native authorization unavailable');}
}
/** Native TLS request, never renderer fetch/Origin, no global proxy/cookie,
 * no arbitrary recipient or redirect, platform-trusted TLS verification.
 * No logging; body memory bounded. Source candidate, no live invocation. */
export const nativeHttpsFetch:typeof fetch=async(input,init)=>{
  const url=typeof input==='string'?input:input instanceof URL?input.href:null;
  if(url!==p.resource&&url!==tokenEndpoint||init?.method!=='POST'||init.credentials!=='omit'||init.redirect!=='error'||
    typeof init.body!=='string'||Buffer.byteLength(init.body)>32768||!init.signal||init.signal.aborted)throw Error('Native request unavailable');
  const body=init.body,headers=new Headers(init.headers),allowed=url===tokenEndpoint?['accept','content-type']:['accept','authorization','content-type'];
  let valid=true;headers.forEach((_,key)=>{if(!allowed.includes(key))valid=false;});
  if(!valid||headers.get('accept')!=='application/json'||headers.get('content-type')!==(url===tokenEndpoint?'application/x-www-form-urlencoded':'application/json')||
    url===p.resource&&!/^Bearer [A-Za-z0-9._~+/-]+=*$/.test(headers.get('authorization')||''))throw Error('Native request unavailable');
  const exactUrl=new URL(url);
  const wire:Record<string,string>={};headers.forEach((value,key)=>wire[key]=value);
  wire['content-length']=String(Buffer.byteLength(body));wire['accept-encoding']='identity';wire.connection='close';
  return new Promise<Response>((resolve,reject)=>{
    const abort=init.signal!;
    const req=httpsRequest(exactUrl,{method:'POST',headers:wire,rejectUnauthorized:true,servername:exactUrl.hostname,agent:false},
      res=>{
        if(!res.statusCode||res.statusCode>=300&&res.statusCode<400||res.headers['content-encoding']&&res.headers['content-encoding']!=='identity'){res.destroy();reject(Error('Native response unavailable'));return;}
        const chunks:Buffer[]=[];let length=0;
        res.on('data',(chunk:Buffer)=>{length+=chunk.length;if(length>maxResponse){res.destroy();reject(Error('Native response unavailable'));return;}chunks.push(chunk);});
        res.on('end',()=>{
          if(abort.aborted){reject(Error('Native request unavailable'));return;}
          const outHeaders=new Headers();
          for(const key of ['content-type','cache-control','pragma']){const value=res.headers[key];if(typeof value==='string')outHeaders.set(key,value);}
          try{resolve(new Response(new Uint8Array(Buffer.concat(chunks)),{status:res.statusCode!,headers:outHeaders}));}catch{reject(Error('Native response unavailable'));}
        });
        res.on('error',()=>reject(Error('Native response unavailable')));
      });
    const cancel=()=>req.destroy(Error('Native request unavailable'));
    abort.addEventListener('abort',cancel,{once:true});
    req.once('close',()=>abort.removeEventListener('abort',cancel));
    req.setTimeout(10000,cancel);req.on('error',()=>reject(Error('Native request unavailable')));
    req.end(body);
  });
};
const scopeSet=(xs:readonly unknown[])=>[...xs].sort().join(' ');
/** Prospective exact public-client token exchange. Identity has not yet
 * registered this profile; the conservative token response contract is a
 * candidate only. Tokens remain in a private port closure, not a modal,
 * note or archive. No refresh/id token or arbitrary endpoint accepted. */
export async function exchangeNativeCode(form:URLSearchParams,requested:readonly string[],transport:typeof fetch,now=Date.now){
  const fields:string[]=[];form.forEach((_,key)=>fields.push(key));
  const redirect=form.get('redirect_uri'),verifier=form.get('code_verifier'),code=form.get('code');
  const expected=['client_id','code','code_verifier','grant_type','redirect_uri','resource'].sort().join(',');
  if(fields.sort().join(',')!==expected||form.get('grant_type')!=='authorization_code'||form.get('client_id')!==p.presenter||
    form.get('resource')!==p.resource||!redirect||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{3,4}\/oauth2redirect\/celladore-baton-obsidian$/.test(redirect)||
    Number(new URL(redirect).port)<1024||Number(new URL(redirect).port)>65535||
    !verifier||!(/^[A-Za-z0-9_-]{43}$/.test(verifier))||!code||code.length>16384||!/^[\x21-\x7e]+$/.test(code))return null;
  const allowed=[...p.readScopes,p.createScope,p.frameScope,p.selfClaimScope,p.delegateScope,p.decisionResolveScope,p.evidenceVerifyScope,p.closeScope];
  if(!Array.isArray(requested)||new Set(requested).size!==requested.length||!p.readScopes.every(x=>requested.includes(x))||
    !requested.every(x=>allowed.includes(x as never)))return null;
  // Consume form in memory before network; no caller retries a code.
  const body=form.toString();for(const key of fields)form.delete(key);
  const abort=new AbortController(),started=now(),timer=setTimeout(()=>abort.abort(),10000);
  try{
    const r=await transport(tokenEndpoint,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
      body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
    if(abort.signal.aborted||r.status!==200||r.redirected||(r.url&&r.url!==tokenEndpoint)||
       !/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||'')||
       !/(?:^|,)\s*no-store\s*(?:,|$)/i.test(r.headers.get('cache-control')||'')||
       !/(?:^|,)\s*no-cache\s*(?:,|$)/i.test(r.headers.get('pragma')||'')||!r.body)return null;
    const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,json='';
    try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>32768||abort.signal.aborted)return null;json+=decoder.decode(chunk.value,{stream:true});}json+=decoder.decode();}
    finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
    const raw=JSON.parse(json);
    if(!raw||Object.keys(raw).sort().join(',')!=='access_token,expires_in,scope,token_type'||raw.token_type!=='Bearer'||
      !Number.isSafeInteger(raw.expires_in)||raw.expires_in<1||raw.expires_in>300||
      typeof raw.scope!=='string'||scopeSet(raw.scope.split(' '))!==scopeSet(requested)||
      typeof raw.access_token!=='string'||now()>=started+raw.expires_in*1000||abort.signal.aborted)return null;
    const expiresAt=started+raw.expires_in*1000;
    const candidate=proposedHttpPort(raw.access_token,expiresAt,transport,now);
    raw.access_token='';
    const original=candidate.port;
    const port={...original,getSession:async(q:Record<string,never>)=>{
      const binding=await original.getSession(q);
      return binding&&Array.isArray(binding.scopes)&&scopeSet(binding.scopes)===scopeSet(requested)&&
        Date.parse(binding.tokenExpiresAt)<=expiresAt+5000?binding:null;
    }};
    const session=await ConnectedSession.open(port,now);
    if(!session){candidate.close();return null;}
    return {session,close(){session.close();candidate.close();},expiresAt};
  }catch{return null;}finally{clearTimeout(timer);abort.abort();}
}