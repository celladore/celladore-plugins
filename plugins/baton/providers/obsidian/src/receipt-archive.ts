import {recoveryShape,type ConnectedSession,type Preview,type ReceiptRecoveryRecord} from './connected';
const format='celladore-baton-receipt-recovery-v1',iterations=600000,max=32768;
const enc=new TextEncoder();
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const bytes=(value:string)=>Uint8Array.from(value.match(/../g)!,s=>parseInt(s,16));
export interface ReceiptEnvelope {format:typeof format;version:1;kdf:'PBKDF2-SHA256';iterations:600000;cipher:'AES-256-GCM';salt:string;iv:string;ciphertext:string}
const fields=['format','version','kdf','iterations','cipher','salt','iv','ciphertext'].sort().join(',');
function envelope(x:unknown):x is ReceiptEnvelope{
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!==fields)return false;
  const e=x as ReceiptEnvelope;
  return e.format===format&&e.version===1&&e.kdf==='PBKDF2-SHA256'&&e.iterations===iterations&&e.cipher==='AES-256-GCM'&&
    typeof e.salt==='string'&&/^[a-f0-9]{32}$/.test(e.salt)&&typeof e.iv==='string'&&/^[a-f0-9]{24}$/.test(e.iv)&&
    typeof e.ciphertext==='string'&&e.ciphertext.length>=32&&e.ciphertext.length<=2*(max+16)&&e.ciphertext.length%2===0&&/^[a-f0-9]+$/.test(e.ciphertext);
}
async function key(passphrase:string,salt:Uint8Array<ArrayBuffer>){
  if(typeof passphrase!=='string'||passphrase.length<16||enc.encode(passphrase).length>1024)throw Error('Invalid recovery passphrase');
  const data=enc.encode(passphrase);
  try{const material=await crypto.subtle.importKey('raw',data,'PBKDF2',false,['deriveKey']);
    return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }finally{data.fill(0);}
}
async function seal(record:ReceiptRecoveryRecord,passphrase:string):Promise<ReceiptEnvelope>{
  if(!recoveryShape(record))throw Error('Invalid recovery record');
  const data=enc.encode(JSON.stringify(record));if(data.length>max)throw Error('Recovery record too large');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  try{const k=await key(passphrase,salt),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(format),tagLength:128},k,data);
    return {format,version:1,kdf:'PBKDF2-SHA256',iterations,cipher:'AES-256-GCM',salt:hex(salt),iv:hex(iv),ciphertext:hex(new Uint8Array(cipher))};
  }finally{data.fill(0);}
}
async function unseal(e:unknown,passphrase:string):Promise<ReceiptRecoveryRecord>{
  if(!envelope(e))throw Error('Invalid recovery archive');
  const k=await key(passphrase,bytes(e.salt)),cipher=bytes(e.ciphertext);
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:enc.encode(format),tagLength:128},k,cipher);
  const data=new Uint8Array(raw);
  try{if(data.length>max)throw Error('Recovery archive too large');const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
    if(!recoveryShape(x))throw Error('Invalid recovery record');return x;
  }finally{data.fill(0);}
}
/** Store is distinct from disconnected drafts, keyed to the explicitly
 * selected vault. create must be atomic exclusive/no-clobber. No default
 * store exists; Obsidian sync/backups and multi-device custody require
 * independent host review. A restored record cannot authorize a mutation. */
export interface ReceiptArchiveStore {load():Promise<unknown>;create(value:ReceiptEnvelope):Promise<boolean>}
export class ReceiptArchive {
  private busy=false;
  constructor(private readonly store:ReceiptArchiveStore,private readonly session:ConnectedSession){}
  async saveBeforeConfirm(preview:Preview,passphrase:string):Promise<boolean>{
    if(this.busy)return false;this.busy=true;
    try{if(await this.store.load()!=null)return false;
      const r=await this.session.prepareReceiptRecovery(preview);if(!r)return false;
      const encrypted=await seal(r,passphrase);
      // Verify exact preview still current after expensive key derivation.
      const fresh=await this.session.prepareReceiptRecovery(preview);
      if(!fresh||JSON.stringify(fresh.mutation)!==JSON.stringify(r.mutation)||fresh.bindingRef!==r.bindingRef)return false;
      if(!await this.store.create(encrypted))return false;
      const actual=await this.store.load();return envelope(actual)&&JSON.stringify(actual)===JSON.stringify(encrypted);
    }catch{return false;}finally{this.busy=false;}
  }
  async restoreForReceiptOnly(passphrase:string):Promise<boolean>{
    if(this.busy)return false;this.busy=true;
    try{return await this.session.restoreReceiptRecovery(await unseal(await this.store.load(),passphrase));}
    catch{return false;}finally{this.busy=false;}
  }
}