const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createHash,webcrypto}=require('node:crypto');globalThis.crypto??=webcrypto;
const {bindNativeLoopback,exchangeNativeCode,nativeHttpsFetch}=require('../dist/test/native-desktop.cjs');
const {PROPOSED_PROFILE:p}=require('../dist/test/contract.cjs');
const callback=(url,options={})=>new Promise((resolve,reject)=>{
 const req=http.get(url,options,res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));});req.on('error',reject);
});
const params=(auth,overrides={})=>new URLSearchParams({code:'synthetic-code',state:new URL(auth.authorizeUrl).searchParams.get('state'),iss:p.issuer,...overrides});
test('actual OS loopback binds numeric loopback only, rejects spoofed host and wrong state, consumes one matching code',async()=>{
 const auth=await bindNativeLoopback(p.readScopes);
 try{
  assert.match(auth.redirectUri,/^http:\/\/127\.0\.0\.1:[0-9]+\/oauth2redirect\/celladore-baton-obsidian$/);
  const wrong=await callback(auth.redirectUri+'?'+params(auth),{headers:{Host:'other.invalid'}});
  assert.equal(wrong.status,400);assert.doesNotMatch(wrong.body,/synthetic-code/);
  assert.equal((await callback(auth.redirectUri+'?'+params(auth,{state:'wrong'}))).status,400);
  const accepted=await callback(auth.redirectUri+'?'+params(auth));assert.equal(accepted.status,200);
  assert.equal(accepted.headers['cache-control'],'no-store');assert.doesNotMatch(accepted.body,/synthetic-code/);
  const form=await auth.waitForCode();assert.ok(form);
  assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'),new URL(auth.authorizeUrl).searchParams.get('code_challenge'));
  await assert.rejects(callback(auth.redirectUri+'?'+params(auth)));
 }finally{auth.cancel();}
});
test('matching wrong issuer consumes actual listener and one-use cancel returns null',async()=>{
 const auth=await bindNativeLoopback(p.readScopes);
 try{assert.equal((await callback(auth.redirectUri+'?'+params(auth,{iss:'https://wrong.invalid/'}))).status,400);assert.equal(await auth.waitForCode(),null);}finally{auth.cancel();}
 const cancelled=await bindNativeLoopback(p.readScopes);cancelled.cancel();assert.equal(await cancelled.waitForCode(),null);
});
test('token exchange candidate uses exact form and scope, returns opaque bootstrapped session with no bearer property',async()=>{
 const auth=await bindNativeLoopback(p.readScopes);let form;
 try{await callback(auth.redirectUri+'?'+params(auth));form=await auth.waitForCode();}finally{auth.cancel();}
 let calls=0;const n=Date.now();
 const transport=async(url,init)=>{
  calls++;assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
  if(url===p.issuer+'connect/token'){
   assert.equal(init.headers.Authorization,undefined);const sent=new URLSearchParams(init.body);
   assert.equal(sent.get('client_id'),p.presenter);assert.equal(sent.get('resource'),p.resource);assert.equal(sent.get('code'),'synthetic-code');
   assert.equal(sent.has('client_secret'),false);assert.equal(sent.get('redirect_uri'),auth.redirectUri);
   return new Response(JSON.stringify({access_token:'synthetic-bearer',expires_in:120,scope:p.readScopes.join(' '),token_type:'Bearer'}),
    {headers:{'content-type':'application/json','cache-control':'no-store',pragma:'no-cache'}});
  }
  assert.equal(url,p.resource);assert.equal(init.headers.Authorization,'Bearer synthetic-bearer');
  assert.deepEqual(JSON.parse(init.body),{operation:'getSession',input:{}});
  return new Response(JSON.stringify({result:{issuer:p.issuer,presenter:p.presenter,audience:p.resource,bindingRef:'d'.repeat(64),scopes:p.readScopes,tokenExpiresAt:new Date(n+120000).toISOString()}}),
   {headers:{'content-type':'application/json','cache-control':'no-store'}});
 };
 const result=await exchangeNativeCode(form,p.readScopes,transport,()=>n);
 assert.ok(result?.session);assert.equal(result.access_token,undefined);assert.equal(calls,2);assert.equal(form.toString(),'');
 assert.equal(await exchangeNativeCode(form,p.readScopes,transport,()=>n),null);
 result.close();
});
test('unreviewed native token response (scope drift, refresh or missing no-store) denied; no recipient override',async()=>{
 for(const variant of ['scope','refresh','header']){
  const auth=await bindNativeLoopback(p.readScopes);
  let form;try{await callback(auth.redirectUri+'?'+params(auth));form=await auth.waitForCode();}finally{auth.cancel();}
  const raw={access_token:'synthetic-bearer',expires_in:120,scope:p.readScopes.join(' '),token_type:'Bearer'};
  const headers={'content-type':'application/json','cache-control':'no-store',pragma:'no-cache'};
  if(variant==='scope')raw.scope+=' unrelated';
  if(variant==='refresh')raw.refresh_token='secret';
  if(variant==='header')delete headers['cache-control'];
  let calls=0;assert.equal(await exchangeNativeCode(form,p.readScopes,async()=>{calls++;return new Response(JSON.stringify(raw),{headers});}),null);
  assert.equal(calls,1);assert.equal(form.toString(),'');
 }
 await assert.rejects(nativeHttpsFetch('https://wrong.invalid/',{method:'POST',credentials:'omit',redirect:'error',body:'x',signal:new AbortController().signal}));
});