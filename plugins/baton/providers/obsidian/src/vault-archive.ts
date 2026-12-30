import {SessionOutbox,type Entry} from './workbench';
// User-reviewed local drafts only. A password is never retained or stored.
const MEDIA='celladore-baton-local-drafts-v1',ITERATIONS=600_000,MAX=1_048_576;
const encoder=new TextEncoder();
export interface Envelope {format:typeof MEDIA;version:1;kdf:'PBKDF2-SHA256';iterations:600000;cipher:'AES-256-GCM';salt:string;iv:string;ciphertext:string}
const fields=['format','version','kdf','iterations','cipher','salt','iv','ciphertext'].sort().join(',');
const hex=(v:Uint8Array)=>Array.from(v,n=>n.toString(16).padStart(2,'0')).join('');
function bytes(hexValue:string){if(hexValue.length%2||!(/^[0-9a-f]+$/).test(hexValue))throw Error('Invalid envelope');return Uint8Array.from(hexValue.match(/../g)!,v=>parseInt(v,16));}
function password(p:string){if(typeof p!=='string'||p.length<16||encoder.encode(p).length>1024)throw Error('Use a passphrase of at least 16 characters.');return encoder.encode(p);}
async function key(p:string,salt:Uint8Array<ArrayBuffer>){const input=password(p);try{const material=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}finally{input.fill(0);}}
function valid(e:unknown):e is Envelope{if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).sort().join(',')!==fields)return false;const v=e as Envelope;return v.format===MEDIA&&v.version===1&&v.kdf==='PBKDF2-SHA256'&&v.iterations===ITERATIONS&&v.cipher==='AES-256-GCM'&&typeof v.salt==='string'&&/^[0-9a-f]{32}$/.test(v.salt)&&typeof v.iv==='string'&&/^[0-9a-f]{24}$/.test(v.iv)&&typeof v.ciphertext==='string'&&v.ciphertext.length>=32&&v.ciphertext.length<=2*(MAX+16)&&v.ciphertext.length%2===0&&/^[0-9a-f]+$/.test(v.ciphertext);}
export async function sealDrafts(entries:readonly Entry[],passphrase:string):Promise<Envelope>{
  const validation=new SessionOutbox('local');if(!await validation.restoreLocalDrafts(entries))throw Error('Only current local drafts can be archived');
  const plaintext=encoder.encode(JSON.stringify(entries));if(plaintext.length>MAX)throw Error('Archive too large');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  try{const secret=await key(passphrase,salt);const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(MEDIA),tagLength:128},secret,plaintext);return {format:MEDIA,version:1,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,cipher:'AES-256-GCM',salt:hex(salt),iv:hex(iv),ciphertext:hex(new Uint8Array(encrypted))};}finally{plaintext.fill(0);validation.clear();}
}
export async function unsealDrafts(envelope:unknown,passphrase:string):Promise<unknown>{
  if(!valid(envelope))throw Error('Unsupported or damaged archive');
  const salt=bytes(envelope.salt),iv=bytes(envelope.iv),ciphertext=bytes(envelope.ciphertext);
  const secret=await key(passphrase,salt);const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(MEDIA),tagLength:128},secret,ciphertext);
  const plaintext=new Uint8Array(raw);try{if(plaintext.length>MAX)throw Error('Archive too large');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plaintext));}finally{plaintext.fill(0);}
}
export interface ArchiveStore {load():Promise<unknown>;save(value:Envelope|null):Promise<void>}
// A single writer per loaded plugin instance. Never silently overwrite a
// saved archive or a nonempty session. External device/vault sync is unsupported.
export class LocalArchive {
  private busy=false;
  constructor(private readonly store:ArchiveStore,private readonly local:SessionOutbox){}
  async save(passphrase:string):Promise<boolean>{if(this.busy)return false;this.busy=true;try{if(await this.store.load()!=null)return false;const entries=this.local.currentLocalDrafts();if(!entries.length)return false;const envelope=await sealDrafts(entries,passphrase);if(await this.store.load()!=null||JSON.stringify(this.local.currentLocalDrafts())!==JSON.stringify(entries))return false;await this.store.save(envelope);const observed=await this.store.load();return valid(observed)&&JSON.stringify(observed)===JSON.stringify(envelope);}catch{return false;}finally{this.busy=false;}}
  async restore(passphrase:string):Promise<boolean>{if(this.busy)return false;this.busy=true;try{const epoch=this.local.epoch;const encrypted=await this.store.load();const values=await unsealDrafts(encrypted,passphrase);return epoch===this.local.epoch&&await this.local.restoreLocalDrafts(values);}catch{return false;}finally{this.busy=false;}}
  // Explicitly confirmed removal is the recovery path even for corrupt or
  // unsupported plugin-owned data; do not parse or decrypt it first.
  async erase():Promise<boolean>{if(this.busy)return false;this.busy=true;try{await this.store.save(null);return await this.store.load()==null;}catch{return false;}finally{this.busy=false;}}
}
