# Baton for Obsidian - local workbench preview

Desktop preview candidate, version 0.1.1. Obsidian owns knowledge; Baton
owns execution. This build contains actual local link/draft tooling, an
explicitly isolated synthetic workflow demo, and dormant connected UI and
transport source. The installed candidate is **not connected to Baton**.

## What works locally

1. In a disposable Markdown vault, use **Baton: Link selected note to a Baton
   task**. Enter a canonical UUID or exact Baton task URL. Review the exact
   fenced-block change and apply it yourself. The task ID is not verified.
2. Open the Baton sidebar from the ribbon or command palette. Manage links on
   the selected note; preview add/remove/legacy-upgrade changes. Up to 24
   explicitly linked task IDs per note; v2 has a stable random note ID.
3. Prepare a title-only task draft or separate frame draft with acceptance
   criteria, or a handoff draft; selected note context is included only after
   explicit preview/selection. The local draft never goes to a service.
4. Enable session drafts explicitly to retain approved previews during this
   session. Inspect/cancel/discard from the sidebar. Clearing, plugin disable,
   or restart loses session data unless you explicitly save an encrypted local
   draft archive. A passphrase archive can be restored manually within the
   original 24h draft lifetime; expired drafts are marked and excluded from new
   archives. No automatic replay or credential cache.
5. To demonstrate the workflow, switch to the **synthetic fixture**. Use the
   sample task graph to create/frame/claim, hand off to the sample recipient,
   acknowledge/complete, submit synthetic evidence, verify and close. The
   fixture is isolated from actual selected notes and production data.
6. Try synthetic timeouts before/after commit, reconcile by operation receipt,
   and review conflicts; exact idempotency, revision and scope apply. Preview
   sample status/evidence/decision/handoff return to a synthetic note; apply
   manually. None of these fixture operations calls Baton or a real agent.

The same link is idempotent. Duplicate note IDs are detected only across files
explicitly observed in the current session, not across an unobserved vault or
after restart before both files are observed. Malformed or conflicting metadata,
unfinished fenced code/frontmatter, oversized notes, active editor/file changes
and intervening edits fail closed. Legacy v1 links can be read and explicitly
upgraded; new markers are `<!-- baton-link:v2:start -->` and
`<!-- baton-link:v2:end -->`. Only the reviewed managed block is edited. The
link index covers explicitly observed notes during this session, not the vault.
Clicking a canonical task link opens Baton through the user's browser; actual
authentication and access are governed by Baton, not by this local reference.

## Privacy and scope

No network requests, telemetry, background vault scans, account credentials, uploads,
automatic messages or real remote writes. Notes, paths, vault IDs and attachments
are not sent. Actual note linkage is explicit local editing only; synthetic
fixtures contain no user note context. Future real writeback is not enabled.
Archive uses AES-256-GCM with random salt/nonce and PBKDF2-SHA256 600,000
iterations. Strong unique passphrase required; only authenticated local drafts
are restored. No remembered passphrase, remote scope or synthetic receipts;
existing archive never overwritten. If stored data is damaged or unsupported,
explicitly confirm archive removal before saving a new archive; restore still
requires valid authenticated data. Vault sync/backups may retain ciphertext;
delete is not guaranteed secure erasure. Do not use real private data for testing.
No account/payment required for local preview; no payment or upgrade action.
The unchanged Baton proprietary LICENSE applies; no new license or approval
by Obsidian is implied. Support: https://celladoresystems.com/plugins/support
Privacy: https://celladoresystems.com/plugins/privacy
Terms: https://celladoresystems.com/plugins/terms

## Build and test (isolated development only)

Use a separate disposable test vault, never a real knowledge vault. See the
[official plugin build](https://docs.obsidian.md/plugins/build) and
[manifest](https://docs.obsidian.md/manifest) docs. With Node 24 and pinned lock:

    npm ci --ignore-scripts
    npm test

TypeScript uses pinned official Obsidian API declarations. `dist/package`
contains exactly main.js, manifest.json, styles.css, README.md, LICENSE,
NATIVE-ACCEPTANCE.md and SCOPE.md;
`dist/test` is not a release artifact. Synthetic editor/sidebar tests exercise
compiled entrypoint. The baseline source from #25 passed isolated native Obsidian 1.16.2 smoke
checks on Linux and Windows. That verified fake-vault linking and disconnected
workbench behavior, not an authorized user connection. This candidate must
pass its own CI before release. No publish or auto-install. See
[native fixture acceptance](NATIVE-ACCEPTANCE.md) for evidence and remaining
checks.

## Connected contract (not registered, deployed or enabled)

The independently coordinated proposed port in `src/contract.ts` has
`celladore-baton-obsidian` presenter, exact Celladore Identity issuer, proposed
`https://app.baton.celladoresystems.com/api/obsidian-sync` resource, S256 PKCE
and desktop loopback callback. The installed entrypoint does not construct a connected port; the connected
commands are unavailable. The staged transport, explicit workflow and
writeback logic have been exercised with isolated synthetic fixtures, not
a live account.
A reviewed independent Identity registration and current verified account,
Person, personal Space and explicit project grant are required; current Platform
capacity is separate. Generic API bearer, service key, existing client or cookie
reuse, unchecked email and fallback issuer are prohibited.

Read pair `baton.tasks.read baton.space.owner.read`; current scoped project/list/
get with bounded pages (default20/max50, offset <=10000). Exact opaque task
revision is lower-case 64 hex. Read details plus bounded evidence records
(IDs/kind/verification/times, no URI), decision summaries and handoff state.
Distinct `baton.tasks.create` title-only and `baton.tasks.write` conditional
frame, separate stable operation ID/read receipt. No generic status/priority/
recipient PATCH. Proposed owner actions require distinct self-claim, decision
resolve, evidence verify and close scopes, current action-specific revision
and independent observed digest for evidence. Agent claim, lease, handoff and
evidence-submission require separately authorized agent identity; the human
presenter must not execute as an agent. Current installed demo is synthetic; the staged remote port is not enabled.
Actual Identity/Platform/Baton registration, production privacy and grant checks,
real protected endpoints, native desktop OAuth, connected durable outbox and scoped operation receipts,
revocation, real Claude/Codex handoff and return remain release gates. No live
endpoint, token, checkout, directory submission or public package was invoked.

See [full product and architecture scope](SCOPE.md) for delivered vs gated
features, trust boundaries, delivery phases and acceptance matrix. Community
submission [requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)
and [release](https://docs.obsidian.md/plugins/releasing/submit-plugin) need
separate exact release/package repository review; source-only candidate here.
