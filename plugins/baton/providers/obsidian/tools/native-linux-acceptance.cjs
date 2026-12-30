// Actual native desktop DOM and keyboard interactions, not a stubbed Obsidian host.
// Only invoked by native-linux-acceptance.sh on a fresh GitHub-hosted VM.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');

const vault = process.env.BATON_NATIVE_VAULT;
const binary = process.env.BATON_NATIVE_OBSIDIAN;
const keyboard = process.env.BATON_XDOTOOL;
const port = 9229;
const origin = 'http://127.0.0.1:' + port;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.equal(process.env.RUNNER_OS, 'Linux');
assert.ok(vault && binary && keyboard && process.env.DISPLAY);
assert.ok(fs.realpathSync(vault).startsWith(fs.realpathSync(process.env.RUNNER_TEMP) + path.sep + 'baton-native.'));
const first = path.join(vault, 'Synthetic-note.md');
const second = path.join(vault, 'Synthetic-second-note.md');
const original = fs.readFileSync(first, 'utf8');
const originalSecond = fs.readFileSync(second, 'utf8');
assert.equal(fs.existsSync(path.join(vault, '.obsidian', 'community-plugins.json')), false);
const id1 = '11111111-1111-4111-8111-111111111111';
const id2 = '22222222-2222-4222-8222-222222222222';

let child, cdp;
const appConsole=[];
const checks = [];
function passed(label) { checks.push(label); console.log('PASS native Linux: ' + label); }
async function wait(label, fn, timeout=25000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { const found = await fn(); if (found) return found; }
    catch (error) { last = error; }
    await delay(250);
  }
  throw Error('Timed out: ' + label + (last ? ' (' + last.message + ')' : ''));
}
async function targets() {
  const response = await fetch(origin + '/json/list', {signal: AbortSignal.timeout(2000)});
  assert.ok(response.ok);
  return (await response.json()).filter(t => t.type === 'page' &&
    /^ws:\/\/127\.0\.0\.1:9229\/devtools\/page\/[A-Za-z0-9]+$/.test(t.webSocketDebuggerUrl) &&
    /^(app:\/\/obsidian\.md\/|file:\/\/)/.test(t.url));
}
class Session {
  constructor(ws){ this.ws=ws; this.sequence=0; this.pending=new Map();
    ws.addEventListener('message', ({data})=>{ const m=JSON.parse(data);
      if(m.id && this.pending.has(m.id)){ const {resolve,reject,timer}=this.pending.get(m.id); clearTimeout(timer); this.pending.delete(m.id); m.error ? reject(Error(m.error.message)) : resolve(m.result); }
      // Failure evidence: the synthetic app's own errors and warnings.
      if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;appConsole.push('exception: '+(d.exception?.description??d.text));}
      if(m.method==='Runtime.consoleAPICalled'&&['error','warning','assert'].includes(m.params.type))
        appConsole.push(m.params.type+': '+m.params.args.map(a=>a.value??a.description??a.type).join(' '));
      if(appConsole.length>60)appConsole.splice(0,appConsole.length-60);
    });
  }
  static async connect(target) {
    const ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ const timer=setTimeout(()=>reject(Error('CDP socket timeout')),4000); ws.addEventListener('open',()=>{clearTimeout(timer); resolve();},{once:true}); ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('CDP socket failed'));},{once:true}); });
    return new Session(ws);
  }
  send(method,params={},timeout=4000) {
    const id=++this.sequence;
    return new Promise((resolve,reject)=>{ const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('CDP timeout: '+method));},timeout); this.pending.set(id,{resolve,reject,timer}); this.ws.send(JSON.stringify({id,method,params})); });
  }
  async evaluate(fn,...args) {
    const expression='('+fn.toString()+')(...'+JSON.stringify(args)+')';
    const result=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error('Native DOM query failed');
    return result.result.value;
  }
  close(){this.ws.close();}
  async body(){return this.evaluate(()=>document.body?.innerText??'');}
  async point(selector,label,scope='body') {
    return this.evaluate((selector,label,scope)=>{
      const root=document.querySelector(scope);
      if(!root)return null;
      const normalize=x=>(x??'').trim().replace(/\s+/g,' ');
      const visible=el=>{ const b=el.getBoundingClientRect(); return b.width>0&&b.height>0&&getComputedStyle(el).visibility!=='hidden'; };
      const matches=[...root.querySelectorAll(selector)].filter(el=>visible(el)&&
        (label===null||normalize(el.innerText)===label||normalize(el.getAttribute('aria-label'))===label));
      if(matches.length!==1)return null;
      const element=matches[0]; if(element.disabled)return null;
      element.scrollIntoView({block:'center',inline:'center'});
      const r=element.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};
    },selector,label,scope);
  }
  async click(selector,label=null,scope='body',timeout=4000){
    const point=await wait('unique visible control '+(label??selector),()=>this.point(selector,label,scope));
    await this.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point},timeout);
    await this.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point},timeout);
    await this.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point},timeout);
  }
  async key(key,code,modifiers=0){
    const windowsVirtualKeyCode={KeyA:65,KeyP:80,Escape:27,Enter:13}[code];
    assert.ok(windowsVirtualKeyCode,'Unsupported native keyboard shortcut');
    await this.send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers,windowsVirtualKeyCode});
    await this.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers,windowsVirtualKeyCode});
  }
  async type(value){await this.send('Input.insertText',{text:value});}
  async field(selector,value,scope='.modal'){
    await this.click(selector,null,scope);
    await this.key('a','KeyA',2);
    await this.type(value);
  }
  async contains(text){await wait('visible text '+text,async()=> (await this.body()).includes(text));}
}
// The Settings window of the same spawned app: exactly one loopback page
// titled "Settings - ..." whose document is Obsidian's settings view.
async function settingsWindow(requireView=true) {
  const response=await fetch(origin+'/json/list',{signal:AbortSignal.timeout(2000)});
  assert.ok(response.ok);
  const found=(await response.json()).filter(t=>t.type==='page'&&t.url==='about:blank'&&/^Settings - /.test(t.title)&&
    /^ws:\/\/127\.0\.0\.1:9229\/devtools\/page\/[A-Za-z0-9]+$/.test(t.webSocketDebuggerUrl));
  if(!requireView)return found.length>0;
  if(found.length!==1)return null;
  const s=await Session.connect(found[0]);
  if(await s.evaluate(()=>!!document.querySelector('.vertical-tab-nav-item')))return s;
  s.close();return null;
}
async function pageWith(predicate) {
  for(const target of await targets()){
    const s=await Session.connect(target);
    if(await predicate(s)){return s;}
    s.close();
  }
  return null;
}
function xdo(...args) { execFileSync(keyboard,args,{timeout:7000,stdio:'ignore'}); }
// Failure evidence: the whole Xvfb screen (fixture-only), when ImageMagick
// is present on the hosted image. Printed in chunks for the job log.
function screenShot(label) {
  try {
    const data=execFileSync('import',['-window','root','-quality','35','jpg:-'],{timeout:10000,maxBuffer:8e6}).toString('base64');
    const parts=data.match(/.{1,6000}/g)??[];
    parts.forEach((part,i)=>console.log('XSHOT '+label+' '+(i+1)+'/'+parts.length+' '+part));
  } catch(e) { console.log('X screen capture unavailable: '+e.message.split('\n')[0]); }
}
function xdoText(...args) {
  try { return execFileSync(keyboard,args,{timeout:7000,encoding:'utf8'}).trim(); }
  catch { return ''; }
}
// Visible X windows of the exact spawned app (no window manager under Xvfb).
function appWindows() {
  try { return execFileSync(keyboard,['search','--onlyvisible','--pid',String(child.pid)],{timeout:7000,encoding:'utf8'}).split('\n').filter(id=>/^[0-9]+$/.test(id)); }
  catch { return []; }
}
async function command(name){
  // Open the palette from its visible ribbon control; the Mod hotkeys sent
  // through DevTools were not acted on by the app on the hosted runners.
  await cdp.click('.clickable-icon','Open command palette');
  await wait('command palette',()=>cdp.point('.prompt input',null));
  console.log('Command palette open for '+name);
  await cdp.field('input',name,'.prompt');
  // A suggestion's title can hold a plugin prefix in its own element (shown
  // as "Prefix: name" by CSS) and a hotkey hint beside it, so rebuild it.
  const find=()=>cdp.evaluate(name=>{
    const titleOf=item=>{
      const title=item.querySelector('.suggestion-title')??item;
      const prefix=title.querySelector('.suggestion-prefix');
      const rest=[...title.childNodes].filter(n=>n!==prefix).map(n=>n.textContent).join('');
      return ((prefix?prefix.textContent.trim()+': ':'')+rest).trim().replace(/\s+/g,' ');
    };
    const matches=[...document.querySelectorAll('.prompt .suggestion-item')].filter(e=>titleOf(e)===name);
    if(matches.length!==1)return null;
    const r=matches[0].getBoundingClientRect();
    return {selected:matches[0].classList.contains('is-selected'),x:r.x+r.width/2,y:r.y+r.height/2};
  },name);
  const found=await wait('unique visible command '+name,find,8000);
  if(found.selected){
    await cdp.key('Enter','Enter');
    const closed=await wait('command palette closed',()=>cdp.evaluate(()=>!document.querySelector('.prompt')),3000).catch(()=>false);
    console.log('Command '+name+' run by Enter; palette closed: '+closed);
    if(closed)return;
  }
  const point={x:found.x,y:found.y};
  await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
  await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
}
async function waitFile(expect) {
  await wait('native editor persisted synthetic note',()=>expect(fs.readFileSync(first,'utf8')),12000);
}
// Observe only process IDs returned by the exact native browser's own
// loopback DevTools session. The renderer may be reparented across PID
// namespaces, so traversing Linux child lists alone is not reliable.
// This is not a sandbox certification. Same rule as the Windows smoke: a
// browser-wide sandbox-disable flag is a hard stop; vendor-created renderer
// flags (Electron adds them for renderers the app runs without a sandbox) are
// recorded, never presented as a safety assurance.
let browserSandboxDisableObserved=false;
async function inspectNativeRenderers(rootPid) {
  if(browserSandboxDisableObserved) throw Error('Explicit browser-wide sandbox-disable flag observed; refusing UI');
  const version=await fetch(origin+'/json/version',{signal:AbortSignal.timeout(2000)}).then(r=>{
    if(!r.ok)throw Error('Native browser version query failed');
    return r.json();
  });
  assert.match(version.webSocketDebuggerUrl??'',/^ws:\/\/127\.0\.0\.1:9229\/devtools\/browser\/[A-Za-z0-9-]+$/);
  const session=await Session.connect(version);
  let entries;
  try { entries=(await session.send('SystemInfo.getProcessInfo')).processInfo; }
  finally { session.close(); }
  if(!Array.isArray(entries))throw Error('Native process observation unavailable');
  const browsers=entries.filter(p=>p.type==='browser');
  if(browsers.length!==1||browsers[0].id!==rootPid)throw Error('Native observation did not identify spawned browser PID');
  const renderers=[];
  for(const entry of entries) {
    const pid=entry.id;
    if(!Number.isInteger(pid)||pid<=0)throw Error('Invalid browser process observation');
    try {
      // Chromium can rewrite its process title, merging argv fields. Check
      // both whitespace and NUL boundaries rather than exact argv tokens.
      const args=fs.readFileSync('/proc/'+pid+'/cmdline','utf8');
      if(!args.replace(/\0/g,'').trim())throw Error('Native process arguments unavailable');
      const vendorDisableFlagObserved=/(?:^|[\s\0])--(?:no-sandbox|disable-(?:setuid|seccomp-filter|namespace)-sandbox)(?=$|[\s\0=])/.test(args);
      if(pid===rootPid&&vendorDisableFlagObserved){
        browserSandboxDisableObserved=true;
        throw Error('Explicit browser-wide sandbox-disable flag observed; refusing UI');
      }
      if(entry.type!=='renderer')continue;
      // Renderer type comes from the verified owned browser's process list.
      const status=fs.readFileSync('/proc/'+pid+'/status','utf8');
      const number=key=>Number(status.match(new RegExp('^'+key+':\\s+(\\d+)','m'))?.[1]);
      const ns=status.match(/^NSpid:\s+([0-9\s]+)$/m)?.[1].trim().split(/\s+/);
      renderers.push({vendorDisableFlagObserved,runnerUid:number('Uid')===process.getuid(),
        noNewPrivileges:number('NoNewPrivs')===1,seccompFilter:number('Seccomp')===2,
        nestedPidNamespace:!!ns&&ns.length>1});
    } catch(error) {
      if(error.code==='ENOENT'||error.code==='ESRCH')return null;
      throw error;
    }
  }
  if(!renderers.length)return null;
  if(!renderers.every(r=>r.runnerUid))throw Error('Native renderer UID did not match unprivileged runner');
  return renderers;
}

async function reportNativeRendererPhase(label){
  const observed=await wait('actual native renderer process flags '+label,()=>inspectNativeRenderers(child.pid));
  const established=observed.every(r=>r.noNewPrivileges&&r.seccompFilter&&r.nestedPidNamespace);
  console.log('Native renderer observation '+label+': '+JSON.stringify({observed,namespaceAndSeccompEstablished:established,browserDisableFlag:false}));
  if(!established)console.log('Vendor-default renderer namespace/seccomp proof not established; no renderer security assurance claimed.');
}

async function main(){
  const absent=await fetch(origin+'/json/list',{signal:AbortSignal.timeout(1000)}).then(()=>false,()=>true);
  assert.ok(absent,'Dedicated loopback port must be unused before native launch');
  child=spawn(binary,['--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--disable-gpu','--disable-background-networking','--proxy-server=http://127.0.0.1:9'],{stdio:'inherit'});
  cdp=await wait('fresh native vault manager',()=>pageWith(async s=>(await s.body()).includes('Open folder as vault')),40000);
  await cdp.send('Runtime.enable');
  const listeners=execFileSync('ss',['-ltn'],{encoding:'utf8'}).split('\n').filter(s=>s.includes(':'+port+' '));
  assert.ok(listeners.length>0&&listeners.every(s=>/127\.0\.0\.1:9229\s/.test(s)),'Native debug transport not restricted to loopback');
  await reportNativeRendererPhase('vault manager');
  passed('official Obsidian desktop GUI launched in fresh isolated profile');
  // The native GTK picker is modal: the renderer does not answer the CDP
  // mouse event until it closes. Drive the owned dialog concurrently.
  const before=new Set(appWindows());
  const open=cdp.click('button','Open','body',45000);
  const picker=(async()=>{
    const dialog=await wait('owned native folder picker window',()=>appWindows().find(id=>!before.has(id)),15000);
    console.log('Native folder picker window: '+JSON.stringify(xdoText('getwindowname',dialog)));
    // No window manager under Xvfb: give the exact new app window focus.
    xdo('windowfocus','--sync',dialog);
    await delay(500);
    console.log('Focused window before typing: '+JSON.stringify(xdoText('getwindowfocus','getwindowname')));
    // Native OS folder picker: use keyboard, never a path outside the fixture.
    // Return in the GTK location entry closes this picker without a
    // selection; press the dialog's own Open button by its mnemonic (Alt+O).
    xdo('key','ctrl+l'); xdo('type','--clearmodifiers',vault);
    await delay(400);
    xdo('key','alt+o');
    await wait('native folder picker closed',()=>!appWindows().includes(dialog),8000).catch(()=>{});
    if(appWindows().includes(dialog))screenShot('picker-open');
    if(appWindows().includes(dialog))throw Error('Native folder picker did not close after entering the synthetic fixture');
    console.log('Native folder picker closed after entering the synthetic fixture');
  })();
  const [mouseResult,pickerResult]=await Promise.allSettled([open,picker]);
  if(pickerResult.status!=='fulfilled')throw pickerResult.reason;
  // The old manager target may close as the new vault opens; the following
  // vault renderer and note checks, not this acknowledgement, prove it.
  if(mouseResult.status!=='fulfilled')console.log('Vault manager mouse response ended after native picker: '+mouseResult.reason.message);
  // Keep the manager session open until the vault opens, to record its errors.
  const manager=cdp; cdp=null;
  const registryFile=path.join(process.env.XDG_CONFIG_HOME,'obsidian','obsidian.json');
  let registryText='(absent)';
  try {
    await wait('native vault registry contains exactly fixture',()=>{
      registryText=fs.readFileSync(registryFile,'utf8');
      const vaults=Object.values(JSON.parse(registryText).vaults??{});
      return vaults.length===1&&typeof vaults[0].path==='string'&&fs.realpathSync(vaults[0].path)===fs.realpathSync(vault);
    },20000);
  } catch(error) {
    console.error('Native vault registry: '+registryText.slice(0,600));
    console.error('Native app windows: '+JSON.stringify(appWindows().map(id=>xdoText('getwindowname',id))));
    try { for(const t of await targets()){ const s=await Session.connect(t); try { console.error('Native page '+t.url+': '+(await s.body()).slice(0,400)); } finally { s.close(); } } } catch(e) { console.error('Native page read failed: '+e.message); }
    throw error;
  }
  passed('actual native vault manager registered only the exact synthetic fixture');
  manager.close();
  cdp=await wait('synthetic vault file explorer',()=>pageWith(async s=>(await s.body()).includes('Synthetic-note')),35000);
  // The new vault window may not hold OS focus after the native picker;
  // bring this exact page forward and let it behave as focused.
  await cdp.send('Runtime.enable');
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  console.log('Vault page focused: '+await cdp.evaluate(()=>document.hasFocus()));
  await reportNativeRendererPhase('synthetic vault');
  await cdp.click('.nav-file-title-content','Synthetic-note');
  // Settings -> community plugins, exactly one built candidate; this is consented
  // only for this fresh fixture. Use the real settings interface, not config edits.
  // The profile gear is hidden until hover on a fresh hosted profile; use
  // the app's own Open settings command from the real command palette.
  await command('Open settings');
  // Obsidian 1.16 opens Settings in its own app window (an about:blank
  // child page of the same app), not as a modal in the vault page.
  const settings=await wait('native settings window',settingsWindow,15000);
  await settings.click('.vertical-tab-nav-item','Community plugins');
  // Obsidian 1.16 labels this "Exit Restricted mode" (older: "Turn on community plugins").
  const enable=await wait('community plugins enable control',async()=>
    (await settings.point('button','Exit Restricted mode'))??(await settings.point('button','Turn on community plugins')));
  for(const type of ['mouseMoved','mousePressed','mouseReleased'])
    await settings.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...enable});
  await wait('local Baton candidate',async()=> (await settings.body()).includes('Local task-link and draft workbench'));
  const toggle=await settings.evaluate(()=>{
    // 1.16 shows the installed plugin's name with its version and author.
    const row=[...document.querySelectorAll('.setting-item')].filter(e=>/^Baton(\s+v\S+)?(\s+By Celladore Systems)?$/.test((e.querySelector('.setting-item-name')?.innerText??'').trim().replace(/\s+/g,' ')));
    if(row.length!==1)return null;
    const t=row[0].querySelector('.checkbox-container');if(!t)return null;
    const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
  });
  assert.ok(toggle,'Exactly one local Baton enable toggle must be present');
  await settings.send('Input.dispatchMouseEvent',{type:'mouseMoved',...toggle});
  await settings.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...toggle});
  await settings.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...toggle});
  await wait('only Baton enabled',()=>JSON.stringify(JSON.parse(fs.readFileSync(path.join(vault,'.obsidian','community-plugins.json'),'utf8')))==='["celladore-baton"]');
  // The Settings window ignores Escape; close it with its own title bar control.
  // Its renderer frame goes away mid-click, so the click may not be acknowledged.
  await settings.click('.titlebar-button','Close window').catch(error=>console.log('Settings window close click ended: '+error.message));
  await wait('native settings window closed',async()=>!(await settingsWindow(false)),10000);
  settings.close();
  await cdp.click('.nav-file-title-content','Synthetic-note');
  await command('Baton: Link selected note to a Baton task');
  await cdp.contains('Link note to Baton task');
  assert.equal(await cdp.evaluate(()=>document.activeElement?.tagName),'INPUT','Initial modal field focus');
  await cdp.field('input[type=text]',id1);
  await cdp.click('button','Preview local link','.modal');
  await cdp.contains('Task is not verified.');
  assert.equal(fs.readFileSync(first,'utf8'),original);
  // Change input after preview; apply must be disabled and note untouched.
  await cdp.field('input[type=text]',id2);
  assert.equal(await cdp.evaluate(()=>[...document.querySelectorAll('.modal button')].find(b=>b.innerText==='Apply local link')?.disabled),true);
  assert.equal(fs.readFileSync(first,'utf8'),original);
  passed('real link modal keyboard focus, preview-only and stale preview invalidation');
  await cdp.field('input[type=text]',id1);
  await cdp.click('button','Preview local link','.modal');
  await cdp.click('button','Apply local link','.modal');
  await waitFile(text=>text.startsWith(original.trimEnd())&&text.includes(id1));
  const saved=fs.readFileSync(first,'utf8');
  assert.ok(!saved.includes(id2));
  assert.equal(fs.readFileSync(second,'utf8'),originalSecond);
  passed('real editor link write persisted only in selected synthetic note');
  await command('Baton: Preview linked Baton task status');
  await cdp.contains('Status and evidence: not verified.');
  assert.equal(await cdp.evaluate(()=>[...document.querySelectorAll('.modal button')].find(b=>b.innerText==='Refresh status (unavailable)')?.disabled),true);
  await cdp.key('Escape','Escape');
  passed('actual native status UI is explicitly disconnected');
  await command('Baton: Open Baton workbench');
  await cdp.contains('Disconnected | Personal Space only | Local draft mode');
  // The workbench view re-renders while it settles, which can replace the
  // button under a click; press it again until the synthetic sample shows.
  await wait('synthetic sample workspace started',async()=>{
    if((await cdp.body()).includes('SYNTHETIC'))return true;
    const point=await cdp.point('button','Start synthetic sample workspace');
    if(point)for(const type of ['mouseMoved','mousePressed','mouseReleased'])
      await cdp.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});
    await delay(800);
    return (await cdp.body()).includes('SYNTHETIC');
  });
  await reportNativeRendererPhase('workbench');
  passed('actual native workbench loaded with synthetic-only status');
  assert.equal(fs.readFileSync(first,'utf8'),saved);
  assert.equal(fs.readFileSync(second,'utf8'),originalSecond);
  cdp.close(); cdp=null;
  child.kill('SIGTERM');
  await new Promise(resolve=>child.once('exit',resolve));
  child=null;
  console.log('Native Linux smoke passed '+checks.length+' explicit checks. Full multi-link, archive, restart, handoff and Windows acceptance remain separately pending.');
}
// Failure evidence only: a small JPEG of each synthetic app page, printed in
// chunks so it can be rebuilt from the job log. Fixture-only content.
async function dumpScreens(){
  try {
    for(const t of await targets()){
      const s=await Session.connect(t);
      try {
        const {data}=await s.send('Page.captureScreenshot',{format:'jpeg',quality:35},8000);
        const parts=data.match(/.{1,6000}/g)??[];
        parts.forEach((part,i)=>console.error('SCREEN '+t.id+' '+(i+1)+'/'+parts.length+' '+part));
      } finally { s.close(); }
    }
  } catch(e) { console.error('Screen capture failed: '+e.message); }
}
main().catch(async error=>{
  console.error(error.message);
  await dumpScreens();
  console.error('Synthetic app console: '+JSON.stringify(appConsole.map(x=>x.slice(0,300))));
  if(cdp){try{console.error('Synthetic window text:',(await cdp.body()).slice(0,1500));}catch{}}
  if(cdp){try{console.error('Visible labelled controls:',JSON.stringify(await cdp.evaluate(()=>[...document.querySelectorAll('[aria-label]')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0;}).map(e=>e.className.split(' ')[0]+':'+e.getAttribute('aria-label')).slice(0,60))));}catch{}}
  process.exitCode=1;
}).finally(()=>{
  cdp?.close();
  if(child&&child.exitCode===null&&child.signalCode===null){
    // A native modal can ignore SIGTERM; never let it hold the job open.
    child.kill('SIGTERM');
    setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');},5000).unref();
  }
});
