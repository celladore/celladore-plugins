---
name: baton-workflow
description: Use whenever the Baton MCP tools are available and you start, hand off or finish meaningful work in a repository that Baton tracks, or the user mentions Baton, a Baton task or card, the task graph, or asks what to work on next. Keeps work visible in Baton and stops it being marked done without evidence.
---

# Working with Baton

Baton is Celladore's shared task graph: Organisation, then Portfolio, then Project, then Task, shown as a Kanban board that humans and agents both use. Authorized tools from the `baton` MCP server read that graph and, where both the host and current Baton grants permit it, write to it. If no connection or only read access is available, report the boundary rather than substitute a credential.

## Before meaningful work

1. Call `task_check` (or `search_tasks`) with the repository, feature or bug in question, to find existing work before creating anything. Duplicate cards are the most common mess.
2. If a matching task exists, read it with `get_task`: checklist, gates, agent messages and the comment summary. Agent messages and comments are separate stores, so an empty `agentMessages` says nothing about the comment thread.
3. If nothing matches and the work is worth tracking, check whether this connection exposes an authorized create tool. If it does, create the task in the right project with a clear title and enough context for a human to pick it up cold. Otherwise, tell the user what should be created and ask them to use an authorized Baton path.

## While working

- When the authorized write tools are available, log significant findings, decisions and blockers with `log_agent_message` as they happen, tick checklist items only when done, and use `update_task` or `move_task` to keep the column honest.
- If this connection is read-only, prepare the same evidence for the user without claiming a Baton write happened.

## Columns, as the team uses them

- **Planning**: still needs docs, research, decisions or specs.
- **Ready**: pointed, and assigned to a person and a release cycle.
- **In Progress**: work has started.
- **Validate**: the work is done and waits on evidence. A human tests it and uploads proof here.
- **Done**: only after evidence exists.

Agents tend to jump from In Progress straight to Done. Move finished work to **Validate**, not Done, unless the evidence is already attached.

## Handing off or finishing

Never mark work complete without evidence. Before an authorized `task_done` or move to Done, log one message that records:

- what changed, with the files or pull requests
- how it was verified (tests, builds, screenshots)
- blockers and the next action
- funding impact, where the work touches funding or runway

Follow the repository's merge policy. In Baton, self-review, passing test and build checks, and at least one completed automated review bot are required before merge.

## Read-only helpers

- `what_is_next` ranks the next startable task without taking a lease. Use it to suggest work, not to claim it.
- `get_org_roadmap`, `list_org_projects`, `search_org_tasks` and `get_org_health` pass org context through from mcp-org.
- `get_deep_link` returns a link a human can open on the board.
