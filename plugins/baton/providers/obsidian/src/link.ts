// Only stable, source-observed Baton task-detail routes. No network requests.
export const APP_ORIGIN = 'https://app.baton.celladoresystems.com';
export const START = '<!-- baton-link:v1:start -->';
export const END = '<!-- baton-link:v1:end -->';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MAX_NOTE_LENGTH = 1_000_000;
const EMPTY = '00000000-0000-0000-0000-000000000000';

export type TaskId = string & { readonly __taskId: unique symbol };
export function parseTaskId(input: string): TaskId | null {
  const value = input.trim();
  const prefix = APP_ORIGIN + '/tasks/';
  const id = value.startsWith(prefix) ? value.slice(prefix.length) : value;
  return UUID.test(id) && id !== EMPTY ? id as TaskId : null;
}
export function taskUrl(id: TaskId): string {
  return APP_ORIGIN + '/tasks/' + id;
}
function block(id: TaskId, newline: string): string {
  return [
    START,
    'Baton task: [Open in Baton](' + taskUrl(id) + ')',
    'Baton task ID: `' + id + '`',
    'Baton link status: Local only; not verified',
    END,
  ].join(newline);
}
export type LinkState =
  | {kind:'unlinked'}
  | {kind:'linked';taskId:TaskId}
  | {kind:'conflict'};
export function inspect(note: string): LinkState {
  if (note.length>MAX_NOTE_LENGTH) return {kind:'conflict'};
  const start = note.indexOf(START);
  const end = note.indexOf(END);
  // Even malformed or future version markers are a conflict, not permission
  // to append another block. Never attempt to repair user-edited metadata.
  if (start < 0 && end < 0) {
    return note.includes('<!-- baton-link:') ? {kind:'conflict'} : {kind:'unlinked'};
  }
  if (start < 0 || end < start || note.indexOf(START,start+START.length)>=0
      || note.indexOf(END,end+END.length)>=0
      || (start > 0 && note[start-1] !== '\n')) return {kind:'conflict'};
  if (unfinishedFence(note.slice(0,start))) return {kind:'conflict'};
  const after = end + END.length;
  if (after < note.length && !note.startsWith('\r\n',after) && !note.startsWith('\n',after)) return {kind:'conflict'};
  const raw = note.slice(start,after);
  const normalized = raw.replace(/\r\n/g,'\n');
  const lines = normalized.split('\n');
  const idLine = lines[2] ?? '';
  const id = parseTaskId(idLine.startsWith('Baton task ID: `') && idLine.endsWith('`')
    ? idLine.slice('Baton task ID: `'.length,-1) : '');
  if (!id || normalized !== block(id,'\n')
      || (note.slice(0,start)+note.slice(after)).includes('<!-- baton-link:')) return {kind:'conflict'};
  return {kind:'linked',taskId:id};
}

// Refuse to append within an unfinished top-level fenced code/frontmatter
// region. This conservative check does not attempt to repair a Markdown note.
export function unfinishedFence(note:string):boolean {
  let lines=note.split(/\r?\n/);
  if (lines[0]==='---') {
    const end=lines.findIndex((line,i)=>i>0&&(line==='---'||line==='...'));
    if(end<0)return true;
    lines=lines.slice(end+1);
  }
  let open:{marker:string;length:number}|null=null;
  for (const line of lines) {
    const match=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if(!match)continue;
    const marker=match[1]!;
    const suffix=match[2]!;
    if(open){
      if(marker[0]===open.marker && marker.length>=open.length && !suffix.trim())open=null;
    }else if(marker[0]==='~'||!suffix.includes('`')){
      open={marker:marker[0]!,length:marker.length};
    }
  }
  return open!==null;
}

export type LinkPlan =
  | {kind:'append';taskId:TaskId;append:string}
  | {kind:'unchanged';taskId:TaskId}
  | {kind:'conflict'};
export function planLink(note:string,id:TaskId):LinkPlan {
  if (parseTaskId(id)!==id) return {kind:'conflict'};
  const existing = inspect(note);
  if (existing.kind==='conflict') return existing;
  if (existing.kind==='linked') return existing.taskId===id
    ? {kind:'unchanged',taskId:id} : {kind:'conflict'};
  if (unfinishedFence(note)) return {kind:'conflict'};
  const newline = note.includes('\r\n') ? '\r\n' : '\n';
  const separator = note.length===0 || note.endsWith(newline+newline) ? ''
    : note.endsWith(newline) ? newline : newline+newline;
  const append=separator+block(id,newline)+newline;
  return note.length+append.length>MAX_NOTE_LENGTH?{kind:'conflict'}:{kind:'append',taskId:id,append};
}
