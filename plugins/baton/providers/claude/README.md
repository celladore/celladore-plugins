# Celladore Baton Task Graph for Claude

Baton is Celladore's shared task graph for teams and their AI agents. This plugin connects Claude to Baton so you can find your next task, claim it, record progress and close it with evidence, without leaving the conversation.

## What's included

- **Baton MCP server:** the hosted server at https://mcp.baton.celladoresystems.com/mcp
- **baton-workflow skill:** keeps your work visible in Baton and stops a task being closed without evidence
- **baton-setup skill:** checks the connection and helps you sign in
- **Commands:** `/celladore-baton-taskgraph:next` shows the next task you can start, and `/celladore-baton-taskgraph:reconcile-next` reconciles one task and leaves a handoff without changing code

## Install

In Claude Code, run:

```
/plugin install celladore-baton-taskgraph --marketplace celladore/celladore-plugins
```

Then run `/mcp` and sign in to Baton.

## Sign-in and access

You sign in with your own Celladore account (OAuth with PKCE). What you can see and change depends on the permissions your Baton workspace gives you. The plugin holds no credentials.

## Data

The plugin talks only to the Baton MCP server above and the Celladore sign-in page. It runs no local code and keeps no data of its own on your device.

What Claude sends to Baton:

- **Searches:** the project, repository, feature or bug names used to find existing tasks
- **Task changes:** the titles, descriptions, checklist ticks and column moves you make
- **Progress notes:** findings, decisions, blockers, changed files, pull request links and verification results logged against a task

Baton stores these tasks and notes on its server. Claude reads tasks, checklists and earlier notes back from Baton when it needs them. Claude Code also saves tool calls and their results, including Baton data, in its local session logs under `~/.claude/projects/`.

[Privacy](https://celladoresystems.com/plugins/privacy) · [Support](https://celladoresystems.com/plugins/support) · [Terms](https://celladoresystems.com/plugins/terms)

The [LICENSE](LICENSE) governs this plugin.
