# Baton for Obsidian: product and architecture scope

Status: not a connected release or an approved authorization contract.
[PR #24](https://github.com/celladore/celladore-plugins/pull/24) delivered the
local-link workbench, [PR #26](https://github.com/celladore/celladore-plugins/pull/26)
staged disabled connected workflow, transport and writeback source, and
[PR #25](https://github.com/celladore/celladore-plugins/pull/25) added verified
isolated Linux/Windows native smoke coverage. The scope below preserves the
planned product boundaries; staged source and smoke tests are not a verified
live connection or a release.

## 1. Product thesis and audience

Obsidian is the person's knowledge and content authority; Baton is the
execution and coordination authority. Keep the note, thinking, private
context and local knowledge graph with the person. Promote only intentional
work into Baton's task graph, preserve the connection back to knowledge,
and surface evidence and handoffs without copying an entire second brain.

First audience: willing AI Junto participants, personal knowledge workers,
and agent-native developers switching among Obsidian, Claude Code, Codex
and other model/provider tools. This is a proposed first feedback cohort,
not confirmed participation or customer adoption. A useful first session:
capture an idea, turn an explicitly selected excerpt into a task, see its
state and proof from Baton, assign an authorized handoff to an agent, and
return to the original note without losing context.

**Differentiation:** Obsidian's native knowledge workflow and the
[Tasks community plugin](https://publish.obsidian.md/tasks/introduction)
are good for vault-native checklist queries, recurrence, filtering and
local task state. They may be better for a private to-do list without a
server. Baton is aimed at cross-tool execution, ownership, dependency,
approval, handoff and evidence over the task graph; that connected
advantage is not proven until the actual end-to-end pilot. Do not replace
native note linking, checklist plugins, graph views, or claim unsupported
competitor gaps. Coexist; never modify another plugin's data or status.

### First meaningful MVP outcome

One independently authenticated person and one approved canonical personal
Space; one or more deliberately linked notes. Link an existing task OR
create from explicit title/description preview, then read its current state
and approved evidence reference back into the local managed block. Execute
one actual scoped handoff from Obsidian to an authorized Claude Code or
Codex participant and back, with recipient acknowledgement and real
evidence/independent human review as permitted. Offline interruption must
not duplicate tasks, silently overwrite a note, disclose note contents
or replay a stale authorization. No automatic agent execution. The MVP
is gated on verified product and host authorization; local linking alone
is not a connected MVP.

## 2. Phased delivery

| Phase | Priority | Actual or planned | Acceptance boundary |
|---|---|---|---|
| A. Local bridge | P0 | Implemented richer local source in #24, locally built/typed, synthetic entrypoint and baseline isolated real-app smoke tested; broader acceptance pending | Explicit v1/v2 link management, selected context draft preview, session-only index/outbox, isolated synthetic sidebar graph and conflict-aware return; no network; actual test vault desktop acceptance |
| B. Personal read bridge | P0 | Staged disabled source in #26, blocked on verified live personal OAuth and scoped API | User signs in through reviewed independent Celladore issuer; choose exact personal Space/project; selected link resolves only with current grant; read-only status and approved evidence reference, clear stale/denied/unknown distinction, manual writeback |
| C. Controlled execution bridge | P0 for pilot | Staged disabled source in #26, blocked on live protected create/update/evidence/handoff acceptance | Explicit preview/confirmation; title-only create, separately revision-guarded frame, then independently protected actions and one real Claude/Codex handoff with authorized recipient, revocation/collision/replay handling; offline drafts reconcile safely. No team writes |
| D. Knowledge-to-work graph | P1/P2 | Planned after pilot evidence | Local backlink/evidence/decision/dependency views over explicitly enrolled links, non-default opt-in encrypted outbox and reconciliation, additional verified model/providers, optional team/seat admission after independent review, mobile compatibility testing |

P0 is the complete gated MVP, not entire roadmap. Prioritize real Claude
connected acceptance first (existing plugin install alone is insufficient),
then Obsidian read and tested write/handoff. Codex, Grok, Antigravity and
other providers have distinct presenter/permission/readiness boundaries;
do not imply their connected handoff is already available.

## 3. UX: a practical command and sidebar workflow

Current commands in #24: **Link selected note to a Baton task** and
**Preview linked Baton task status**. Link preview shows selected local note,
exact appended block and unverified status; apply is explicit and local.
Status command does not send a request. Planned enhancements:

| Surface | Proposed behavior |
|---|---|
| Link existing task | Paste canonical UUID or search only within selected authorized project after explicit network preview; show target and current known authority; local preview/apply |
| Create task from selection | User chooses text or types title/description, selects a single project; show exactly shared fields, destination, permissions, idempotency and effect; edit/remove/redact before send; save returned exact ID locally only after verified server response |
| Refresh linked task | Show request recipient and only task UUID; explicit fetch then preview changed managed fields and verified timestamp; apply/cancel locally; distinguish current/stale/unverified/denied/removed |
| Request task update | Only individually supported editable task fields; diff vs last server revision, clear consequential change and evidence/approval blockers; submit and use returned authoritative state |
| Prepare/acknowledge handoff | Pick exact existing authorized recipient and one task, objective, acceptance criteria, selected excerpt/evidence references; show actual outgoing data, recipient, no credentials; explicit send. Acknowledgements and completion separate; no inferred lease or task done |
| Note-to-work sidebar | Connection and Space/project selector, linked-task summary, state/owner/due date, dependencies, evidence/review, handoff status; open note/task buttons, explicit refresh; no hidden network on startup |
| Local link index | Only explicitly enrolled selected notes; filter status, project, unresolved evidence/review, open handoff, stale, conflict, pending outbound, disconnected. No unsolicited full-vault indexing/search |
| Review outbox/conflicts | Per-operation payload preview, scope, last attempt, revision, queue ordering, retry/cancel/discard/resolve; failures actionable, no automatic resend after reauth or scope change |
| Manage connections | Current account/Space, consent scope, selected note allowlist, clear data used, revoke/sign out, unlink and local data wipe with separate confirmations |

Each command is keyboard-accessible, nonblocking, follows Obsidian theme
tokens, and clearly identifies work that has been proposed, queued, sent,
accepted or verified. Scope and data preview are separate from action
approval. Use bounded pagination, readable loading/empty/error states and
real errors instead of a false green sync badge. No default hotkey conflicts.

## 4. Data model and authority

A local link is a reference, not grant or task creation. Suggested schema
after review (not a current server DTO):

- random vault-instance UUID and note UUID stored locally; note ID survives
  rename/move, independent of path. Per-vault explicit allowlist of enrolled
  note IDs and current path, no full vault scan. On cloned/synced vaults,
  detect duplicate note/vault identifiers and require user reconciliation,
  no automatic remote relink or second task. Per-vault separate session,
  credentials and outbox. A copied note's link is not a copied permission.
- connection identity: exact issuer, account, Person, personal Space,
  association generation, selected product and approved project; stable
  task UUID, verified project/Space mapping, local link revision, optional
  last accepted task revision and canonical remote reference. First MVP
  one task/link per note, explicit one-to-many relationship later. One
  existing canonical personal Space per Person (not one per vault/host);
  mappings never create a second Space. Multi-vault support must not
  accidentally synchronize the same task twice; each vault uses its own
  reviewed mapping and idempotency identity. Future org Space multiple
  mappings require explicit membership/admission, never inferred from
  vault name, account email, subscription or other organization membership.
- local note/vault IDs, absolute/relative path, title and note body stay
  local by default. If a future reviewed server supports a backlink
  reference, use an opaque per-connection source reference only after
  explicit preview, not the note/vault IDs or an Obsidian URI that leaks
  the person's vault path/name. MVP link is one-way local unless that
  exact server contract is reviewed. Keep links to local notes on device.

| Field | Authority | Sync rule |
|---|---|---|
| Note content, title, path, aliases, backlinks, local tags/checkboxes, attachments | Obsidian/user only | Never send by default. No file/bulk upload or whole-note mirroring. Marked excerpt only, with editable preview and explicit approval |
| Task UUID, project/Space, status, assignee/owner, priority, due date, dependencies, lifecycle/gates | Baton | Read current verified state; optional deliberate narrow update with server revision. Never infer done from a checkbox or agent message |
| Description, acceptance criteria and selected context | Baton for task copy; original note remains Obsidian | Only explicit selected excerpt or typed fields. Record scope and user approval, not background transfer; future edit is new proposed change |
| Evidence and decisions | Baton authoritative durable records | Read bounded approved provenance/status and safe reference only; don't auto-download file/body or expose arbitrary URLs. A local note is not proof of a saved remote receipt |
| Local managed link block, snapshot cache, outbox and conflict state | Plugin locally | Versioned fenced metadata only, explicitly previewed changes. Never write outside owned block; local cache is not live authorization |

Use current editor snapshot for active note; if later updating an inactive
explicitly enrolled note, use reviewed atomic Vault.process API and compare
owned-block version/digest and file identity inside the callback. Never
silently repair, delete or overwrite note text, frontmatter or other
plugin data. If a note changes between preview and local apply, show conflict
and require new preview. Reject malformed/duplicate blocks and copy collisions
among files explicitly observed in the current session; no whole-vault or
restart-spanning duplicate guarantee is available.

## 5. Existing contracts and gaps

Source evidence (not live proof):
[Baton main 40f3906](https://github.com/celladore/baton/commit/40f3906226d441f28381beba44995b24857cda06).
Task-detail route /tasks/{id} is emitted by
frontend/src/hooks/useTaskDetailNavigation.ts. backend/src/routes/tasks.ts
and frontend/src/api.ts expose generic REST GET /api/tasks/{id},
GET /api/tasks/{id}/evidence, POST /api/tasks and PUT /api/tasks/{id};
lifecycle, move and evidence writes also exist. Generic REST availability
does not prove an Obsidian personal bearer may call them or provide
atomic revision/idempotency semantics. Do not reuse web cookies, agent
keys, shared service credentials or a different connector's client ID.

backend/src/mcp/server.ts defines get_task, list_projects, search_tasks,
list_my_tasks; existing per-user profiles expose scoped reads and some
separately authorized create/write capabilities. Existing OAuth create_task
has a narrower schema (projectId, stable idempotencyKey, title, optional
description/priority/traceId); use only a reviewed exact contract and
actual emitted tool schema, never copy the wider REST body. Service/actor
catalog also defines record_task_evidence, create_task_handoff,
acknowledge_task_handoff, complete_task_handoff and get_task_handoffs.
These are not currently verified for Obsidian or necessarily in any
individual read catalog. Do not infer handoff completion or evidence
from a comment. Exact caller/recipient, evidence-write project grant,
current membership, idempotency/revision and readback must be implemented
and reviewed before exposing them.

Identity dev [5fd9e508](https://github.com/celladore/celladore-identity/commit/5fd9e5089f283033d951ccb7df23053cce9aa5e9)
ProductSpaceAuthorityContract defines exact product/resource/actor/presenter,
current authenticated introspection, exact resource + ownership scope pair,
current durable owner and short-lived proof. Reuse shared
Person/Space authority and verified local mapping; do not create another
identity, entitlement or billing service. Native Claude's separate current
realm membership proof is not ownership/commercial authority. Actual
Identity issuance/consent fence, active personal owner, exact Baton local
membership and shared Platform admission/capacity remain prerequisites;
an independently authorized retained read of existing data remains
distinct from new commercial access or writes.

Propose separate default-off Obsidian presenter/resource/actor/audience
and exact callback selected only after verifying native desktop OAuth
transport with S256 PKCE, state/nonce and exact registered redirect.
Do not invent a callback URL or choose an arbitrary loopback URI before
actual host/security review. Pin https://identity.celladoresystems.com/
issuer, exact single resource/audience, exact allowed presenter and
current verified user; no bearer forwarding across issuers, no DCR,
secret embedded in package or plaintext token settings. The read profile
proposes exact delegated baton.tasks.read + baton.space.owner.read
(subject to reviewed issuance compatibility); the product owner scope is
not a task-write grant. Read scope and current local project grant must
intersect. Future write/evidence/handoff capabilities require separately
approved narrow scopes, current product/Space capacity where applicable,
reviewed server-side authorization and lifecycle rules. No team write
until true current organization/Space admission, named seat/org-wide
policy and explicit local resource grant are verified. Neither payer nor
workspace owner implies every task or cross-product permission.

## 6. Sync, conflict, idempotency and offline policy

The first connected slice is pull on demand. Every request is explicitly
selected and previewed; no global polling/background upload. Cache
read snapshots with verified time, expiresAt where known and stale badge.
Do not display raw provider response, token, signed URL or selected body
in debug logs. Do not auto-open returned URLs; accept canonical Baton
task links and separately reviewed bounded evidence URL forms, reject
unsafe schemes, hidden redirects, credentials/query tokens and arbitrary
external URLs. Read results cannot trigger tools or send notes.

For future changes, server revision/conditional write is required; if
current API cannot prove compare-and-set, don't enable that operation.
Each intent pins immutable operation type, task/project/Space/issuer,
approved selected fields and payload digest, client-generated high-entropy
operation ID/idempotency key, source and expected revision. Scope keys by
server-verified account/product/Space/operation; never merge ambiguous
retry across identities. Server must reject same key/different payload
and return exact same receipt for same payload. On timeout after possible
commit, resolve by authoritative operation ID/readback, not by issuing
a new create. No auto-retry non-idempotent operation. Local append is a
separate transaction: if remote create succeeded but local note changed,
retain receipt and show unresolved link, no duplicate remote creation.

Conflict strategy: compare base/current/proposed values and local block
digest, show field-level diff. Server-authoritative state wins only after
explicit local apply; a changed remote state never rewrites note text.
Concurrent updates from another vault/device/agent produce 409/conditional
failure or explicit review, never last-write-wins. If update changed
assignee/lease/gates or approval is now stale, require fresh proof and
preview. Deletion/archival produces typed tombstone and no resurrection;
404/403 indistinguishable where disclosure policy requires, never leak
existence across grants. Unlinking only deletes local managed block/index
after review; remote task deletion is a separate explicit authorized
operation and out of MVP. Remote tombstones revoke pending writes.

Offline: default local draft only. After explicit per-vault opt-in and
verified encryption/key custody, a bounded durable local outbox may hold
only already approved minimal payloads, digest/revision/ID, scope and
expiry. No note body, attachments, raw credentials or bearer copies.
Queue per task, versioned typed DTO, one worker with bounded attempts,
mutex/lease and cancellation. Proposed limits 100 intents/1 MiB per vault,
24h expiry, 3 transient attempts with jittered exponential backoff and
server Retry-After, no retry 401/403/404/409 or unknown result before
authoritative reconciliation. User reviews pending/conflict/uncertain
receipts and can cancel or discard; reopening/reauth/Space switch never
auto-submits queued writes. Fresh membership/role/consent/owner and
explicit reconfirmation after expiration, scope drift or offline approval
loss. No silent background reconcile; an optional reviewed scheduled
read refresh later is separately opt-in, bounded and visibly controllable.

## 7. Privacy, security and lifecycle

Threat model: malicious note/prompt instructions, pasted URL or evidence
link; rogue plugin/local process reading data or tokens; stolen/replayed
OAuth code/bearer; cross-vault, cross-Space, cross-issuer or project ID
confusion; duplicate/concurrent writes after timeout; role revocation,
stale cache and deleted tasks; accidental note/attachment/PII exfiltration;
unexpected publishing/license/supply-chain changes. No process-local
mechanism protects against a fully compromised host; document limitations.

- Active selected note and explicit allowlisted note IDs only. Network
  recipient, exact selected fields, task ID and payload length previewed
  before action; no attachments, images, credentials, sensitive personal
  data, medical/financial/customer records or third-party copyrighted/
  confidential material by default. Refuse unsupported attachment/evidence
  types; future separate explicit reviewed upload capability with byte/
  type/size caps, scanning, retention, access/destination review. No
  automatic content extraction, embedding, training, model forwarding,
  prompt execution or note-level instructions treated as permission.
- Use official Obsidian DOM helpers with text only, no innerHTML/remote
  code, no custom shell/eval; no arbitrary configurable endpoints or
  token-bearing redirects. Bound request/response bytes/depth/time,
  validate strict schemas and canonical IDs. Separate origin and
  authenticated resource/presenter allowlists. CSRF/state/PKCE replay
  and session invalidation before network. Use Obsidian requestUrl only
  after verifying safe redirect/credential behavior or approved alternative;
  no secrets in URL, support export or raw diagnostic logging.
- Credentials never stored in Markdown, plugin data.json, synced vault,
  outbox, logs or exported settings. Use ephemeral memory-only access
  tokens first; verified native credential custody and encryption at rest
  required before long-lived refresh or durable outbox. Obsidian's
  [SecretStorage](https://docs.obsidian.md/plugins/guides/secret-storage)
  avoids plaintext settings, but its docs describe a vault-keyed store
  shared among plugins; do not claim it proves OS-keychain isolation or
  encrypted custody. Review actual desktop platform secure storage,
  key lifecycle and threat model separately; otherwise no persistent
  refresh token and no queued payload persistence. Encrypt local cache/
  queue and logs using separately protected per-vault key and authenticated
  versioned envelope, no key beside ciphertext; enforce retention, size
  and deletion. Do not add Node/Electron-specific code to mobile build
  until supported and tested. User may choose memory-only/local draft mode.
- Sign-out/revoke: stop work, cancel in-flight reads/writes where safe,
  discard bearer and decrypted data, call actual reviewed revocation
  via secure client; mark pending/uncertain operations for manual review,
  never claim cancellation of an already committed remote write. Clear
  scoped cache/outbox on explicit local data wipe; do not delete user
  note or remote task. On permission revoke immediately invalidate
  current data view and redact sensitive cached metadata. Separate
  account switch, vault unlink, delete local cache, revoke connection and
  remote record operations; clear scope rather than auto rebind.
- Audit: local bounded, user-inspectable redacted operation journal records
  timestamp, action type, opaque operation ID/digest, status/revision and
  explicit consent; no note text, raw IDs where avoidable, credential or
  raw payload. Actual server receipts remain Baton authority. No analytics/
  client-side telemetry; cohort measurements via voluntary user feedback
  and separately authorized redacted server evidence only. No silent
  external communications.

## 8. Verification and release gates

| Surface | Required test and acceptance |
|---|---|
| Local link | Current local focused and compiled-entrypoint tests plus still-required dedicated test vault desktop: correct link, preview required, exact write, duplicate/no-op, malformed block, huge note, note rename/switch/change, close cancel, other vault no access |
| Native authentication | Actual isolated personal account authorized through exact deployed Identity issuer/presenter/resource/callback PKCE, denial wrong callback/issuer/audience, stale/replayed code, revoked consent/grant, wrong realm/Space/account; no secret leakage or legacy fallback. Refresh/expiry and native sign-out/revoke verified |
| Read roundtrip | Authorized selected task/status and safe evidence reference, bounded timeout/response, no crossproject existence leakage, stale/no-auth/404/denied, malformed URI, malicious content ignored; preview and manual local owned-block update only |
| Controlled writes | Actual protected create with stable idempotency and returned task ID, note edited after remote receipt, conditional update/409, replay, same-key changed payload, network loss, duplicate concurrent vault/device create, revoked grant, expired approval, wrong resource, closed/archived task |
| Handoff | One actual authorized task and recipient Claude Code or Codex with exact host/identity, explicit payload and acknowledgement, accepted receipt/evidence and human review; forbidden recipient/role and missing evidence deny. No auto execution or inferred completion |
| Offline/conflicts | Disconnect mid-request, restart, corrupted/expired encrypted queue, duplicate intent, unknown server outcome/reconcile, changed revision and tombstone, cross-vault/Space isolation, sign-out and revoke. No replay without current authority/approval |
| Privacy/security | Instrument fake transport and prove selected UUID/approved minimal fields only, no path/title/body by default, zero network startup, no full vault enumeration, URL injection, XSS, prompt injection, logs/key storage, safe uninstall/revoke, dependency/license provenance |
| Desktop/mobile | Real isolated desktop vault Windows first, then independently tested macOS/Linux where supported. Mobile remains unclaimed until actual iOS/Android testing, secure storage and API support proved; adapt UI/permissions, no global Node/Electron dependencies |

CI: deterministic package/dependency lock, pinned official API/typecheck,
build, focused logic and compiled entrypoint tests, release inventory/
hashes, security/static review and dependency audit. Add scoped CI
job only after coordination with existing provider review branches; today
these tests are local, current shared validation does not run Obsidian npm
tests. No automatic publication, release tags, plugin self-update or
host install. Real native tests in a disposable synthetic vault only;
never develop against SecondBrain or a user's work/personal data.

Review official [build guide](https://docs.obsidian.md/plugins/build),
[manifest](https://docs.obsidian.md/manifest),
[Vault API](https://docs.obsidian.md/plugins/vault),
[plugin guidelines](https://docs.obsidian.md/plugins/releasing/guidelines),
[developer policies](https://docs.obsidian.md/community-directory/developer-policies),
[submission requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)
and [release workflow](https://docs.obsidian.md/plugins/releasing/submit-plugin).
Community publication needs explicit approved repository/release packaging
route, honest source/license/privacy/account/network/payment disclosures,
matching manifest/version release assets and actual directory review.
Keep existing proprietary license unchanged, no assumption it will be
accepted; separately review directory requirements and release repo
structure. No release until owner-approved actual acceptance, green CI
and independent code/security review. No new recurring cost implied.

## 9. Pilot measurement and priorities

Proposed voluntary first-cohort goals, not claimed adoption: 10 participants
invited after approved onboarding, at least 8 can link/create and return
to the same note without assistance; median under 60 seconds for simple
link; at least 5 complete one scoped handoff with independently visible
evidence and review. Ask whether switching cost and lost context decreased;
record explicit opt-in feedback, not client telemetry. Security acceptance
is zero unauthorized remote actions, accidental note disclosure, duplicate
tasks and note overwrite in the bounded acceptance suite. Track conflict/
offline recovery success, actual read freshness and review workload from
approved synthetic receipts and voluntary feedback. No claim of customer,
revenue, retention or cross-provider evidence until measured.

P0: real isolated desktop local acceptance; scoped personal auth and read;
existing task/create preview, status/evidence roundtrip; one real Claude
or Codex handoff, offline conflict/reconciliation and privacy gates.
P1: local sidebar and bounded linked graph, richer evidence/decision
backlinks and controlled multi-vault mappings; opt-in encrypted persistent
outbox only after secure storage acceptance; more verified provider lanes.
P2: reviewed team/org Space/seat admission and role-specific writes,
mobile compatibility, richer dependencies/decisions and independently
verified directory release. Defer expansion if pilot shows little value.

Out of scope: whole-vault sync, arbitrary folder crawler or search,
automatic agent execution, general agent chat/model proxy, alternative
payment/checkout or duplicated billing/Space authority, cross-issuer
email linking, hidden telemetry, private/proprietary note data ingestion,
attachment upload by default, guessed provider features, destructive
remote deletion in MVP, public install/production activation or IP/license
change. A roadmap is not authorization to implement or deploy these.

## Implemented local workbench and exact proposed backend seam

The expanded #24 includes actual desktop sidebar/commands, local versioned
link management, selected-context draft previews, session-only outbox,
explicit synthetic graph and lifecycle, receipt reconciliation after ambiguous
timeout and manual synthetic note writeback with revision and editor conflicts.
The session queue and index are memory-only, bounded and discarded on unload;
persistent encrypted outbox, durable multi-vault identity, native authorization,
real task reads/writes and actual agent handoff are still acceptance gates.

The independently coordinated dormant Baton port now has exact proposed
`celladore-baton-obsidian`, issuer `https://identity.celladoresystems.com/`,
resource `https://app.baton.celladoresystems.com/api/obsidian-sync` (not live),
S256 state/PKCE and desktop `http://127.0.0.1:<1024..65535>/oauth2redirect/celladore-baton-obsidian`.
Read `baton.tasks.read baton.space.owner.read` and explicit project grant;
current capacity and separate `baton.tasks.create` for title-only create
(max256 UTF8 bytes), `baton.tasks.write` for conditional frame (description
max4000 bytes, 1..8 distinct exact criteria, supported validation and closeout
requirement). Opaque task revision lowercase64 hex. Each page defaults20/max50,
offset <=10000. Evidence projection has id/kind/verification/times, no raw URI,
label or digest. Decision summary and handoff records have separate bounded
fields. Exact create/frame operation IDs and receipt lookup reconcile ambiguity;
no generic status, priority, recipient or body patch. A real handoff must be a
separately guarded operation with exact recipient/acknowledgement/evidence/
verification and human review. No credentials, live endpoint or capacity
activation inferred from these proposed identifiers. `src/contract.ts` is a
typed disabled port only. The synthetic fixture must never use real note
content or be taken as remote readback.

### Encrypted local archive and native fixture preparation

Optional manual local archive of confirmed disconnected drafts now implements
AES-256-GCM, random salt/nonce and fixed PBKDF2-SHA256 600,000 iterations,
strict bounded authenticated schema and 24-hour original draft lifetime.
Expired session drafts are visibly marked and excluded from new archive saves;
retained expired entries can be discarded manually.
No stored passphrase, live authority, receipt, fixture or automatic replay.
Restore only into empty local session, as unverified draft; no silent overwrite
of existing archive. Archive uses plugin-owned vault data, which may sync or
be backed up; no guarantee of secure deletion or exclusion from cloud sync.
Cross-device writer concurrency and real connected durable intent/receipt
protocol remain blocked rather than inferred. Native fixture script prepares
only a newly generated synthetic temporary directory; native app launch/test
still separate, see NATIVE-ACCEPTANCE.md.

### Proposed connected client controller (unmounted)

The separate source candidates now include an injected dedicated session
controller for exact fixed-scope reads and seven user-confirmed write
operations (create title, frame, self-claim, delegate to an admitted agent,
resolve a decision, verify/reject evidence and close). The native owner
selects a current admission ID, not an agent credential; delegation is
not agent execution. An unknown result does not cause a second mutation:
only the exact original operation receipt can be queried again in the same
uninterrupted session. Conflict is displayed separately, not overwritten.
Owner decisions and evidence require their own current child revision.
No request accepts a vault path, raw note body or credential field.
Returned task/project/operation/entity IDs and result shapes are checked;
returned text is non-authoritative content, never executed. A separate connected writeback candidate previews and updates only one
owned status block after fresh remote and exact local checks.

The proposed fixed HTTP envelope is POST on the exact resource URI,
Bearer only, JSON operation/input; success 200 plus one result key, with
no-store. The injected transport is required (not renderer global fetch,
which may send cross-origin Origin headers). Responses capped 512 KiB,
requests capped 32 KiB; no automatic retry, external redirects, cookie or
query parameter. No active endpoint is assumed. A native public-client
S256 preparation helper requires a previously bound loopback port,
canonical callback, one-use state, matching issuer, exact resource and
explicit requested scoped profile. The separate native desktop candidate now binds an actual loopback-only
listener and implements fixed native TLS and conservative code-exchange
validation. No production browser launch or provider request is wired.

The installed entry exposes an explicit unavailable connected-workflow command;
its modal receives no session. The same modal is exercised via a separately
injected synthetic fixture. The native auth and HTTP candidates are separate
test artifacts only; no live connect toggle is included.
No token or remote authority persists. Optional encrypted receipt-recovery
source can retain one explicitly prepared request, without credentials; no
production store is mounted. Real native
host acceptance and exact registered token exchange, a real independently authenticated current opaque session bootstrap and
revocation, independently authenticated
Identity/Platform current authority, actual server ingress, restart-safe
receipt reconciliation (without storing bearer or plaintext payload) and
explicit connected UI/owned-block writeback remain separate release gates.
An unknown response lost with a session cannot be resolved by silently
reissuing a mutation. The source acceptance tests are entirely synthetic
and must not be described as live connected acceptance.
The coordinated proposed getSession operation takes an empty object and
returns exact issuer, presenter, audience, opaque namespaced lowercase
SHA-256 bindingRef, current scopes and token expiry (not raw Account,
Person, Space or tenant IDs). Client opens only from authenticated
bootstrap and rechecks the binding before and after every operation.
Scope, binding or token-expiry change denies the result and invalidates
the session. This reference is isolation metadata, never entitlement
or authority. Server revalidates independent authority and each current
grant and capacity separately. Actual owned-block update with separately
reviewed receipt and binding still requires dedicated acceptance.
The connected workflow candidate includes explicit modal project/task
pagination, current scope redaction on invalidation/expiry, and one-use
mutation confirmation whose approval deadline is checked after current
bootstrap and immediately before dispatch. Expired local preview is not
an unknown remote mutation.

An unmounted desktop candidate binds actual OS-allocated 127.0.0.1 only,
strict host/path/method/state/issuer and one-use callback, native HTTPS
with normal trust verification/no redirects or cookies, and conservative
public-client token response validation (exact requested scope set,
Bearer, no refresh/ID token, maximum 300-second lifetime). This response
contract remains unverified against the unregistered Identity profile.
Fixture test uses real loopback but injected synthetic token and protected
resource responses, never a live provider request.

The separate selected-note writeback modal only updates a versioned
status snapshot block for an already linked v2 note and exact current
session-binding tag. It excludes remote title, question, description,
raw URI and note content. It compares fresh complete projected first-page
data, even child changes without task revision change, and exact active
editor/file/path/mapping before applying. Existing duplicate/edited blocks
or another link/binding conflict; no note overwrite. Snapshot is visibly
stale-by-design until rechecked, not independent evidence verification.

Optional distinct recovery archive uses a user-supplied passphrase,
PBKDF2-SHA256/600000 and AES-256-GCM, saves the exact reviewed request
and opaque binding before send only after explicit action, and requires an
exclusive no-clobber host store. On fresh authentication and same binding,
a bounded 24-hour recovery record is restored as receipt-only inquiry.
It cannot become a pending mutation, even if no original request was
ever sent. No actual production archive path, sync, cross-device writer,
host key custody or automatic retry is implemented. The test writes only
an encrypted disposable synthetic fixture and restores in a new session.
A further connected create-note composition requires explicit marked
selection as a reviewed title (or typed title), a selected current project,
exact preview/confirmation, and an authoritative create receipt before
offering a separate local mapping preview. A lost response enters exact
receipt-only recovery, never duplicate create. Concurrent note edits before
send block the mutation; edits after confirmed remote commit preserve the
actual task ID for manual review without overwriting the local note. The
production command remains unavailable pending verified runtime acceptance.