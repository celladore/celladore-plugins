import {inspect,parseTaskId,taskUrl,unfinishedFence,MAX_NOTE_LENGTH,START as V1_START,END as V1_END,type TaskId} from './link';
const START='<!-- baton-link:v2:start -->',END='<!-- baton-link:v2:end -->';
const MAX=24;
export interface NoteMapping {readonly noteId:string;readonly taskIds:readonly TaskId[]}
export type MappingState =
 | {kind:'unlinked'} | {kind:'legacy';taskId:TaskId}
 | {kind:'mapped';value:NoteMapping;from:number;to:number}
 | {kind:'conflict'};
function render(value:NoteMapping,newline:string){
  return [START,'Baton note ID: `'+value.noteId+'`',
    ...value.taskIds.map(id=>'Baton task: [Open in Baton]('+taskUrl(id)+') | local-unverified'),
    END].join(newline);
}
export function inspectMappings(note:string):MappingState{
  const from=note.indexOf(START),end=note.indexOf(END);
  if(from<0&&end<0){
    const state=inspect(note);
    return state.kind==='linked'?{kind:'legacy',taskId:state.taskId}:state;
  }
  if(note.length>MAX_NOTE_LENGTH || from<0||end<from||note.indexOf(START,from+START.length)>=0||
     note.indexOf(END,end+END.length)>=0||(from>0&&note[from-1]!=='\n'))return {kind:'conflict'};
  if(unfinishedFence(note.slice(0,from)))return {kind:'conflict'};
  const to=end+END.length;
  if(to<note.length&&!note.startsWith('\n',to)&&!note.startsWith('\r\n',to))return {kind:'conflict'};
  if((note.slice(0,from)+note.slice(to)).includes('<!-- baton-link:'))return {kind:'conflict'};
  const raw=note.slice(from,to).replace(/\r\n/g,'\n');
  const lines=raw.split('\n'),first=lines[1]??'';
  const prefix='Baton note ID: `';
  const noteId=first.startsWith(prefix)&&first.endsWith('`')?parseTaskId(first.slice(prefix.length,-1)):null;
  const ids:TaskId[]=[];
  for(const line of lines.slice(2,-1)){
    const start='Baton task: [Open in Baton](';
    const finish=') | local-unverified';
    const id=line.startsWith(start)&&line.endsWith(finish)?parseTaskId(line.slice(start.length,-finish.length)):null;
    if(!id||ids.includes(id))return {kind:'conflict'};
    ids.push(id);
  }
  if(!noteId||ids.length<1||ids.length>MAX)return {kind:'conflict'};
  const value={noteId,taskIds:ids};
  return raw===render(value,'\n')?{kind:'mapped',value,from,to}:{kind:'conflict'};
}
export type MappingPlan={kind:'change';from:number;to:number;text:string;value:NoteMapping|null}
 |{kind:'unchanged'}|{kind:'conflict'};
function boundedPatch(note:string,from:number,to:number,text:string,value:NoteMapping|null):MappingPlan{
  return note.length-(to-from)+text.length>MAX_NOTE_LENGTH?{kind:'conflict'}:{kind:'change',from,to,text,value};
}
export function planMapping(note:string,action:'add'|'unlink',taskId:TaskId,newId:()=>string):MappingPlan{
  if(parseTaskId(taskId)!==taskId)return {kind:'conflict'};
  const state=inspectMappings(note),nl=note.includes('\r\n')?'\r\n':'\n';
  if(state.kind==='conflict')return state;
  if(state.kind==='unlinked'){
    if(action==='unlink')return {kind:'unchanged'};
    if(unfinishedFence(note))return {kind:'conflict'};
    const noteId=parseTaskId(newId());
    if(!noteId)return {kind:'conflict'};
    const value={noteId,taskIds:[taskId]};
    const separation=note.length===0||note.endsWith(nl+nl)?'':note.endsWith(nl)?nl:nl+nl;
    return boundedPatch(note,note.length,note.length,separation+render(value,nl)+nl,value);
  }
  if(state.kind==='legacy'){
    if(action==='add'&&state.taskId===taskId)return {kind:'unchanged'};
    const from=note.indexOf(V1_START),to=note.indexOf(V1_END)+V1_END.length;
    if(action==='unlink')return state.taskId===taskId?
       boundedPatch(note,from,to,'',null):{kind:'unchanged'};
    const noteId=parseTaskId(newId());
    if(!noteId)return {kind:'conflict'};
    const value={noteId,taskIds:[state.taskId,taskId]};
    return boundedPatch(note,from,to,render(value,nl),value);
  }
  const ids=state.value.taskIds;
  if(action==='add'&&ids.includes(taskId)||action==='unlink'&&!ids.includes(taskId))return {kind:'unchanged'};
  const next=action==='add'?[...ids,taskId]:ids.filter(id=>id!==taskId);
  if(next.length>MAX)return {kind:'conflict'};
  const value=next.length?{noteId:state.value.noteId,taskIds:next}:null;
  return boundedPatch(note,state.from,state.to,value?render(value,nl):'',value);
}
// This session index only receives explicitly selected editor snapshots; calling
// code never enumerates the vault. Duplicate IDs conflict only across observed files.
export class MappingIndex {
  private rows=new Map<string,{file:object;path:string;ids:readonly TaskId[]}>();
  observe(value:NoteMapping,file:object,path:string):boolean {
    const prior=this.rows.get(value.noteId);
    if(prior&&prior.file!==file){this.remove(file);return false;}
    this.remove(file);
    this.rows.set(value.noteId,{file,path,ids:[...value.taskIds]});
    return true;
  }
  remove(file:object){for(const [id,row] of this.rows)if(row.file===file)this.rows.delete(id);}
  clear(){this.rows.clear();}
  list(){return Array.from(this.rows,([noteId,row])=>({noteId,path:row.path,taskIds:[...row.ids]}));}
  owns(noteId:string,file:object):boolean {const row=this.rows.get(noteId);return !row||row.file===file;}
}
