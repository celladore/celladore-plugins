---
name: sluice-setup
description: Use when setting up the Celladore Sluice CLI or checking whether a Sluice client profile can reach its configured gateway.
---

# Set up Celladore Sluice

1. Check that Node.js satisfies the CLI's documented engine requirement and that `sluice --version` works. If the CLI is absent, tell the user that they can install the published CLI with `npm install -g @celladore/sluice`, then check `sluice --version` again. Do not download or run a package as part of this skill.
2. Ask which existing Sluice client profile to inspect. Run `sluice doctor --json` in that profile's directory and report the specific check, error code, and remediation. Never print a key or token.
3. If the user wants a new profile, explain what `sluice init` or `sluice onboard` will write and where. Run it only after they choose the target directory and public gateway details.
4. `sluice login` currently validates the browser session but does not persist a token. Do not describe a successful login as a durable signed-in CLI session.
5. This plugin contains skills for the published CLI. It does not configure an MCP server or grant gateway access.
