# Baton in Gemini CLI

This extension provides the Baton workflow skills in `skills/`. Use an existing authorized Baton MCP connection only after confirming its tools and project visibility. The package does not contain a credential or automatically connect an MCP server.

The hosted Gemini Enterprise OAuth client `celladore-baton-gemini-mcp` uses an Enterprise callback. It is not a Gemini CLI OAuth client. Do not reuse that client ID for a local callback or ask a user to paste a secret into chat. If no authorized MCP connection is available, explain the setup gate and keep task changes as a proposed handoff.