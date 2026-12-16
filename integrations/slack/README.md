# One Celladore Slack app

The Celladore Slack integration is one app installed once per Slack workspace. It is separate from the Claude, Codex, Grok, and Gemini packages under `plugins/`. A shared gateway owns Slack OAuth, request verification, the bot credential, `/celladore`, workspace and channel configuration, delivery receipts, and rate limits. Product adapters own product authorization and mutations.

The first adapter is Baton. Its Slack MVP covers selected task alerts, opted-in assignee DMs, confirmed task creation, task status lookup, and governed status changes. Sluice and Docket may join through the same app only after their own authenticated product adapters and data handling checks are ready. They do not gain Slack access merely because an agent plugin exists.

## Source and deployment boundary

`python tooling/slack_manifest.py --origin https://<shared-gateway-host>` renders the single Slack app manifest. The command requires a real HTTPS origin and writes no credential. Use `--output` to save the generated JSON for review before creating or updating the Slack app. The gateway source is under `gateway/`. Its public DNS, database, and secrets are not provisioned yet; do not submit the manifest with a placeholder host.

The gateway runs on Node 24 with PostgreSQL. Required secrets are `DATABASE_URL`, `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET`, `SLACK_TOKEN_ENCRYPTION_KEY` (base64 for 32 bytes), `SLACK_OPERATOR_TOKEN`, and `SLACK_BATON_SECRET`. Required public settings are `SLACK_PUBLIC_ORIGIN`, `SLACK_BATON_ADAPTER_URL`, `SLACK_BATON_BINDING_URL`, and `BATON_APP_ORIGIN`. Store secrets in the deployment secret store. The operator token is for the controlled MVP install and channel API; replace it with organization authentication before self-service administration. `SLACK_BATON_SECRET` signs only the private gateway-to-Baton and Baton-to-gateway contract, never Slack requests.

The gateway accepts Slack requests only after validating the raw body, timestamp, and signature. It resolves the immutable Slack team and user IDs, then routes a signed internal request to the named product adapter. A product adapter rechecks its own current user link, project membership, and task permission; it never treats the Slack user name or email as authority. The gateway owns one workspace bot token and sends outbound messages for all products, with per-product channel and DM consent. Product events contain bounded display fields, an event ID, and a product link; they do not carry raw task rows, comments, credentials, or child data.

For Baton, the current product-local Slack PRs must be revised before merge: OAuth, Slack signing secret, bot token, and Slack API posting move to the shared gateway. Baton keeps its task event outbox, per-project permission checks, link codes, confirmations, governance rules, and audit trail. The gateway-to-Baton contract must be signed and replay resistant. No public Slack app or product adapter is activated by this manifest source.

## Release gates

1. Implement and deploy the shared gateway with storage, secret management, signed product-adapter transport, and an HTTPS origin.
2. Rebase the Baton Slack PRs onto the shared contract and pass CI plus review.
3. Render and inspect the manifest, create one Slack app, and install it in a representative workspace.
4. Verify one project channel alert, one opted-in DM, one confirmed task creation, one status lookup and change, revocation, deduplication, and provider receipts with synthetic data.
5. Add Sluice and Docket adapters one at a time with separate product acceptance. Preserve the same Slack app ID and workspace installation.
