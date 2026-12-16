# Shared Slack gateway source

Run `npm ci && npm test` on Node 24. `npm start` applies additive PostgreSQL tables and listens on `PORT` (default 8080). The Dockerfile builds the same service. All required settings are listed in the parent README. The service is source only until a public HTTPS origin, database, secrets, and a real Slack app are provisioned.

## Routes

| Route | Authentication | Purpose |
| --- | --- | --- |
| `POST /admin/install` | `SLACK_OPERATOR_TOKEN` bearer | One-time Slack OAuth install URL |
| `GET /slack/oauth/callback` | One-time OAuth state | Store encrypted workspace bot credential |
| `POST /admin/channels` | Operator bearer | Verify an app-joined local channel; bind one Baton project and choose `enabled` explicitly |
| `GET /admin/delivery-problems` | Operator bearer | Inspect failed, ambiguous, and stale sending records |
| `POST /slack/commands` | Slack raw-body signature | Route `/celladore baton ...` to the Baton adapter |
| `POST /internal/notifications` | Product HMAC | Send a bounded Baton task event with a durable receipt |

Product HMAC headers are `X-Celladore-Timestamp` (Unix seconds) and `X-Celladore-Signature` (`v1=` plus SHA-256 HMAC hex of `timestamp + "." + exact_body`). The verification window is five minutes. For inbound commands, the gateway signs the exact JSON forwarded to the configured Baton adapter URL. For outbound notifications, Baton signs the JSON body to this gateway. `SLACK_BATON_SECRET` is the shared first-adapter key; future products receive separate keys and routes.

The outbound body is `{ product: "baton", eventId, projectId, taskId, teamId, eventType, destination, taskUrl, slackUserId?, title? }`. IDs are UUIDs except immutable Slack team and user IDs. `destination` is `channel` or `dm`; `title` is allowed only for a DM and is at most 160 characters. The task URL must match `BATON_APP_ORIGIN/tasks/<taskId>`. The gateway formats the Slack text; a product cannot submit an arbitrary message. An event ID and logical destination have one delivery record, and conflicting reuse is rejected. A provider-accepted receipt is returned on exact replay. Uncertain sends remain for operator reconciliation rather than automatic replay.

This MVP uses an operator token for installation and channel setup. After a channel is validated and stored, the gateway sends a signed mirror update to `SLACK_BATON_BINDING_URL` at Baton's `/internal/slack/channel`. If that update fails, repeat the same operator request; the gateway remains the delivery authority. Product adapters must enforce product identity, membership, consent, and task rules before forwarding a command response or notification; the gateway's HMAC proves which service sent the request, not that an end user is authorized.
