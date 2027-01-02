---
description: Reconcile one Baton ticket and prepare a handoff note, without changing code
argument-hint: "[ticket-id]"
---

# /celladore-baton-taskgraph:reconcile-next — Reconcile one Baton ticket (repository read-only mode)

Use this command to reconcile one Baton ticket and produce a handoff note; it does not create a structured handoff record or assign a recipient. Repository files remain read-only; authorized Baton ticket-field updates and an agent message are part of this workflow.

## Usage

```
/celladore-baton-taskgraph:reconcile-next
/celladore-baton-taskgraph:reconcile-next <ticket-id>
```

## Required behavior

1. Do not implement code, touch infrastructure, or modify project source.
2. Process exactly one ticket per session unless the user explicitly asks to continue.
3. Confirm the ticket project and repository scope from its metadata before reviewing it.
4. Check the signed-in user's current authorization and available tools before attempting any Baton write. If no connection is available, stop and explain the blocker. If read-only or denied, prepare the handoff in the response; never claim it was logged. A written note is not a structured handoff or an approval. Do not bypass missing capabilities.

## Reconciliation flow

### 1) Select the next ticket

1. Resolve the project using `list_projects`; use its canonical UUID. If the project or capability is unclear, stop and explain it.
2. **If a ticket ID is provided:** select only that exact ticket. Run `get_task` for its full UUID. For a short ID, resolve it unambiguously within the visible project's task results first, without restricting lookup to open work; do not pass the short ID to OAuth or probe another project. If the exact ticket cannot be resolved, read, or confirmed in the intended project, stop and explain the blocker. Never rank or substitute another ticket, even if another result has higher priority.
3. **Only if no ticket ID is provided:** for native OAuth, use `list_tasks` with `status: todo` and `status: inprogress` (or `search_tasks` for a named issue) to find open work. A separately authorized service connection may use `task_check` only when discovered. Pick the single highest-priority candidate among the results; if no accessible candidate is found, stop and explain it.
4. For either selection path, read the selected ticket's current record and comment summary using the available authorized read tools. If the record or required comments are unavailable, stop and explain the blocker. Do not switch tickets until this one is closed out of the session.

### 2) Recheck session scope and project

1. Verify ticket metadata identifies the intended project and repository scope.
2. Verify title/context indicates no edits outside the declared scope.
3. If the scope conflicts with the current request or cannot be established, stop and return a drift note.

### 3) Reconciliation-only review

1. Review only reconciliation evidence and ticket fields.
2. Do not change code, configs, tests, docs, or branch state.
3. If existing fields still match evidence, write:
   - `reconciled; declared scope confirmed`
   - `no field changes needed`
4. If scope is now clear but execution gaps remain, log a minimal implementation framing:
   - one explicit next task
   - exact files/slots/locations to change
   - acceptance criterion for handoff
5. If drift is newly discovered and an authorized write tool is available, update only:
   - ticket status needed for it to remain actionable
   - minimal field set required to represent that drift (`status`, `controlledBy` if blocked, plus owner notes)

### 4) Log and close the reconciliation cycle

1. Use `log_agent_message` with an explicit reconciliation summary and evidence references only when authorized. Otherwise present that summary to the user and make clear it has not been written.
2. Include the exact phrase in the summary:
   - `ready for handoff to implementation later`
3. End with a crisp one-ticket conclusion.

## Exit condition for this command

- One-ticket reconciliation summary logged on the ticket if authorized; otherwise clearly marked as an unpersisted handoff.
- Explicit project/repository note: scope confirmed or re-framed for next action.
- No implementation done in this run.
- Ready-to-dispatch implementation note present: `ready for handoff to implementation later`.
