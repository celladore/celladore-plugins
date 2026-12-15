---
name: baton-setup
description: Check the Baton plugin connection and help the user sign in with their own account when the OAuth client is enabled.
---

# Set up Baton

1. Check whether the `baton` MCP server is connected. If it is, call a read-only tool such as `search_tasks` for a project the user names.
2. If sign-in is offered, let the user complete the browser flow. Do not request a password, authorization code, token, or agent key in the conversation.
3. If Identity rejects a client, identify the host and its actual client ID before reporting the activation blocker. Do not substitute another host's client ID. Native CLI OAuth and hosted connectors may use different callback contracts.
4. Once connected, explain that task visibility is limited by the user's current Baton project grants. Check available tools before offering any write workflow.
