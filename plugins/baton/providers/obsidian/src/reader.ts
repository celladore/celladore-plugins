import type {TaskId} from './link';

// Future reviewed adapter only. It may receive a task UUID, never the note,
// path, title, selected text, attachments, workspace ID or credentials.
// No live transport implementation exists in this package.
export type TaskStatus = 'todo' | 'inprogress' | 'done';
export interface EvidenceReference {
  readonly id: string;
  readonly uri: string;
}
export interface TaskSnapshot {
  readonly taskId: TaskId;
  readonly status: TaskStatus;
  readonly checkedAt: string;
  readonly evidenceLinks: readonly EvidenceReference[];
}
export type ReadResult =
  | {kind:'unavailable' | 'denied'}
  | {kind:'snapshot';source:'synthetic-fixture' | 'verified-remote';snapshot:TaskSnapshot};

export interface TaskReadAdapter {
  readonly mode: 'disabled' | 'fixture' | 'reviewed';
  readTask(request: Readonly<{taskId:TaskId}>, signal:AbortSignal):Promise<ReadResult>;
}

export const disabledReader:TaskReadAdapter = Object.freeze({
  mode:'disabled',
  async readTask():Promise<ReadResult> { return {kind:'unavailable'}; }
});

// The only production reader is disabled. The guard also supports an explicit
// synthetic fixture in tests without granting or writing anything.
export async function readAfterPreview(reader:TaskReadAdapter, taskId:TaskId,
  approvedTaskId:TaskId|null, signal:AbortSignal):Promise<ReadResult> {
  if (reader.mode==='disabled' || approvedTaskId!==taskId || signal.aborted) return {kind:'unavailable'};
  // Remote mode intentionally not implemented or accepted until the exact
  // personal OAuth/current-grant/evidence disclosure contract is reviewed.
  if (reader.mode!=='fixture') return {kind:'unavailable'};
  try {
    const result=await reader.readTask(Object.freeze({taskId}),signal);
    if (signal.aborted || result.kind!=='snapshot' || result.source!=='synthetic-fixture'
        || result.snapshot.taskId!==taskId) return {kind:'unavailable'};
    return result;
  } catch {
    return {kind:'unavailable'};
  }
}
