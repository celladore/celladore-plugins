---
name: docket-setup
description: Use when checking a Docket CLI installation, browser sign-in, API reachability, or an existing authorized Docket MCP connection.
---

# Set up Celladore Docket

1. Check whether `celladore-docket --version` works. If absent, offer the documented `npx @celladore/docket --help` or npm installation.
2. Run `celladore-docket doctor --json` and report the configured endpoint and specific failed check. `status --json` may provide service and configuration status.
3. `celladore-docket login` opens a browser session. It does not copy a cookie or token into the CLI. Never request a credential in chat or claim that browser sign-in authorized CLI or MCP calls.
4. If the user already has an authorized Docket MCP connection, use its read-only tools. The current MCP server requires a separate bearer secret and the plugin does not distribute it. Otherwise, use only the CLI operations that the user's credential permits.
5. `init` writes a local profile. Explain the target path before running it. Do not enable custom authenticated endpoints or change cost data as part of setup.
