---
name: baton-workflow
description: Use whenever the Baton MCP tools are available and you start, hand off or finish meaningful work in a repository that Baton tracks, or the user mentions Baton, a Baton task or card, the task graph, or asks what to work on next. Keeps work visible in Baton and stops it being marked done without evidence.
---

# Working with Baton

Baton is Celladore's shared task graph: Organisation, then Portfolio, then Project, then Task, shown as a Kanban board that humans and agents both use. Authorized tools from the `baton` MCP server read that graph and, where both the host and current Baton grants permit it, write to it. If no connection or only read access is available, report the boundary rather than substitute a credential.

## Before meaningful work

1. For per-user OAuth use `get_current_user`, `list_projects` and `search_tasks` (query plus the canonical project UUID) before creating anything. Use `list_my_tasks` for "my" work. If a separately authorized service connection actually exposes `task_check`, that is another duplicate check. An empty accessible project list is not evidence that no matching task exists. Do not guess a user's identity or assume another connection is authorized.
2. If a matching task exists, read it with `get_task`: checklist, gates, agent messages and the comment summary. Agent messages and comments are separate stores, so an empty `agentMessages` says nothing about the comment thread.
3. If nothing matches and work is worth tracking, create only where the current project permits it and the tool is exposed. OAuth `create_task` has a strict schema: `projectId` (UUID), `idempotencyKey` (stable for this one intended creation), `title`, optional `description`, `priority` and `traceId`. Do not pass assignment, parent, planning or admin fields from the wider service schema. If permission is missing, prepare the proposed task without pretending it was saved.
4. Before beginning work, acquire an exclusive lease with `acquire_task_lease` if available and granted. OAuth acts as the signed-in person: use `holderType: user`, omit `holderId`; use the returned lease ID/token only for lease operations and keep the token out of comments, summaries and logs. If another holder owns the lease or authorization is denied, do not start as if a lease was granted. If leases are unavailable, report the limitation and do not claim exclusive ownership.

## While working

- Heartbeat an acquired lease using `heartbeat_task_lease` before the granted duration expires; use `release_task_lease` when finished or handing off. Treat expiry, lease conflicts and permission denials as real blockers.
- When authorized write tools are available, record significant findings, decisions and blockers with `log_agent_message`; use `add_comment` for discussion, and `add_checklist_item` / `complete_checklist_item` for actual checklist work. Use `update_task` or `move_task` to keep status honest. A cross-project move is consequential: confirm both targets and the intended effect, then use the available dry-run before an authorized move.
- Where `record_task_evidence` is exposed and the project grants evidence writes, attach real receipts with the required task UUID, kind, URI, label and stable idempotency key. A successful log message is not proof of a saved evidence receipt.
- If this connection is read-only, prepare the same evidence for the user without claiming a Baton write happened.

## Columns, as the team uses them

- **Planning**: still needs docs, research, decisions or specs.
- **Ready**: pointed, and assigned to a person and a release cycle.
- **In Progress**: work has started.
- **Validate**: the work is done and waits on evidence. A human tests it and uploads proof here.
- **Done**: only after evidence exists.

Agents tend to jump from In Progress straight to Done. Finished work belongs in **Validate** using `update_task` with `status: inprogress` and `confidence: waiting_on_evidence`, not a fictional `validate` status. A person must validate it; evidence the agent recorded does not replace that check.

## Handing off or finishing

Never mark work complete without evidence and the required human validation/approvals. If the session exposes only a subset of tools, use the actual available review state and ask the authorized user to check unresolved closeout gates in Baton. A logged handoff note is not a created/acknowledged handoff record. Only use dedicated `create_task_handoff`, decision or closeout tools when they are actually exposed and separately authorized; they are not part of the current per-person OAuth catalog. Before an authorized `task_done` following human validation, log one message that records:

- what changed, with the files or pull requests
- how it was verified (tests, builds, screenshots)
- blockers and the next action
- funding impact, where the work touches funding or runway

Follow the repository's merge policy. In Baton, self-review, passing test and build checks, and at least one completed automated review bot are required before merge.

## Read-only helpers

- `what_is_next` requires a project UUID and `audience: agent` or `audience: human`. It ranks tasks without taking a lease.
- For hierarchy, use discovered `list_organizations`, `get_organization`, `list_portfolios`, `get_portfolio`, `list_projects`, `get_hierarchy_rollup` and `list_hierarchy_tasks` within the user's accessible projects. Use `list_comments` when the task's comment summary is truncated.
- Additional organization roadmap/health, deep-link, relation, decision, evidence-list, structured handoff, reconciliation and administrative tools are only available on separately authorized catalogs today. Do not assert that native OAuth has them, and do not ask for a service key to bypass this boundary.
