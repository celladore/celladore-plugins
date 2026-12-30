---
name: baton-setup
description: Check the Baton plugin connection and help the user sign in with their own account when the OAuth client is enabled.
---

# Set up Baton

1. Check whether the `baton` MCP server is connected through the user's own authorized account. If it is, use an available identity/read-only tool to verify the current user and, with the user's permission, look up a known authorized project. A shared service credential or agent key is not proof of a signed-in person.
2. If sign-in is offered, let the user complete the browser flow. Do not request a password, authorization code, token, or agent key in the conversation.
3. If Identity rejects a client, identify the host, advertised issuer and its actual client ID before reporting the activation blocker. Do not substitute an issuer, another host's client ID, token, or agent key. Native CLI OAuth and hosted connectors may use different callback contracts. The native Claude Code package uses `celladore-claude-code`; migration to independent Celladore Identity requires separate verified activation.
4. Once connected, explain that task visibility is limited by the user's current Baton project grants. Use the actual discovered tool catalog: list presence means a tool can be requested, not that the particular project grants the action. In a per-user OAuth session call `get_current_user` and `list_projects`; use `list_my_tasks` for "my" tasks, never guess the actor from names. Retain full UUIDs from returned records for OAuth calls.
5. Check the required project grant before attempting a requested write, using the authorized Baton access UI if necessary. Accept an authorization denial; do not probe another project, retry with a different credential, or claim a mutation happened. On read-only connections, provide an unpersisted plan. Administration and capabilities that are absent from the actual tool catalog belong in the authorized Baton web workflow rather than a fabricated tool call.
