# Celladore Baton Task Graph for Claude

Baton is Celladore's shared task graph for people and external AI agents. The Claude Code package provides a hosted MCP connection and task workflows. With an authorized Baton workspace and the required current grants, you can find tasks, record progress and evidence, and hand work off from your conversation. Installing the package does not create an account, workspace, grant or subscription.

## What's included

- **Baton MCP server:** the hosted server at https://mcp.baton.celladoresystems.com/mcp
- **baton-workflow skill:** guides you to record work and evidence before claiming completion
- **baton-setup skill:** checks the connection and helps you sign in
- **Commands:** `/celladore-baton-taskgraph:next` finds a startable task without claiming it; `/celladore-baton-taskgraph:reconcile-next` reviews one task and records a handoff only when authorized write tools are available, without changing repository code

## Install

From a Claude Code session, add the public Celladore marketplace, then install:

```
/plugin marketplace add celladore/celladore-plugins
/plugin install celladore-baton-taskgraph@celladore
```

Or from a shell, in Claude Code versions supporting the one-step marketplace option:

```sh
claude plugin install celladore-baton-taskgraph --marketplace celladore/celladore-plugins
```

Reload plugins or start a new session, then open `/mcp` and select the Baton connection. Baton also has a published Community listing in Claude's official plugin directory. Directory versions are reviewed separately; the custom marketplace may contain a different version.

## Sign-in and access

Access to hosted Baton is by invitation and requires a verified sign-in and active Baton grants. Complete the OAuth sign-in in your browser yourself. The native package uses the public `celladore-claude-code` client, S256 PKCE, and loopback callback port 32403; it contains no client secret or shared agent key.

The MCP server's protected-resource metadata determines the active Identity issuer. The existing connection currently advertises `https://identity.mystira.app/`; migration to independent Celladore Identity is not yet verified. Do not replace that issuer or use the hosted claude.ai client's credentials as a workaround. The native Claude Code package's configured read/create/write scope request is a ceiling, not a grant. Public discovery may intentionally expose read only; the server checks your identity, local membership and applicable permissions on every task operation.

For the first connection, verify that the MCP server is authenticated as your own user and use a read-only task lookup for a project you are authorized to see. If the server exposes only read operations or a sign-in fails, report the actual blocker and do not claim any write occurred. Never paste a password, token, static agent key or authorization code into chat.

The Code package and marketplace install are distinct from connected workspace acceptance. Hosted claude.ai uses a separate presenter and member-write activation; Codex, Grok and Gemini have their own presenter and release requirements.

## Available task tools

The plugin discovers tools from the host; it does not bundle the entire Baton server catalog. The [current server source](https://github.com/celladore/baton/blob/b8f74870c618ae67cc70c92ea952cf98120cd430/backend/src/mcp/server.ts) has 116 MCP tools across all service roles. The per-user Claude OAuth lane has a maximum of 26, as shown below:

| Capability | Scope and tools |
| --- | --- |
| Read (14) | `baton.tasks.read`: `get_current_user`, `list_projects`, `list_tasks`, `list_my_tasks`, `search_tasks`, `what_is_next`, `get_task`, `list_comments`, `list_organizations`, `get_organization`, `list_portfolios`, `get_portfolio`, `get_hierarchy_rollup`, `list_hierarchy_tasks` |
| Create (1) | `baton.tasks.create` plus current project task-write authority: `create_task` (strict idempotent title/description/priority/trace schema) |
| Task changes (7) | `baton.tasks.write` plus project `tasks:write`: `update_task`, `move_task`, `task_done`, `add_checklist_item`, `complete_checklist_item`, `log_agent_message`, `add_comment` |
| Leases (3) | `baton.tasks.write` plus project `leases:manage`: `acquire_task_lease`, `heartbeat_task_lease`, `release_task_lease` |
| Evidence (1) | `baton.tasks.write` plus project `evidence:write`: `record_task_evidence` |

Use the actual discovered catalog and current project grant. Listing a write tool does not prove permission for a particular task. Use full UUIDs returned by read tools for OAuth calls. The remaining service tools include project and organization administration, structured handoff/decision and approval workflows, evidence or lease status lookups, relation/source-link and reconciliation controls, planning and model-quality utilities. They are not available through the current Claude OAuth lane; use an authorized Baton web workflow where appropriate. Never substitute a service credential for a missing member capability. A note is not a structured handoff, and agent-recorded evidence is not human validation.

## Data

The plugin talks to the Baton MCP server above and uses the Identity issuer advertised by that server for sign-in. It runs no local code and keeps no data of its own on your device.

What Claude sends to Baton:

- **Searches:** the project, repository, feature or bug names used to find existing tasks
- **Task changes:** the titles, descriptions, checklist ticks and column moves you make
- **Progress notes:** findings, decisions, blockers, changed files, pull request links and verification results logged against a task

Baton stores these tasks and notes on its server. Claude reads tasks, checklists and earlier notes back from Baton when it needs them. Claude Code also saves tool calls and their results, including Baton data, in its local session logs under `~/.claude/projects/`.

[Privacy](https://celladoresystems.com/plugins/privacy) · [Support](https://celladoresystems.com/plugins/support) · [Terms](https://celladoresystems.com/plugins/terms)

The [LICENSE](LICENSE) governs this plugin.
