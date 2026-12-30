# Baton for Obsidian - local link preview

Source-only desktop candidate, version 0.1.0. Link the **currently selected
Markdown note** to an existing Baton task ID. The note stays local; no
connection, account setup, commercial admission or task creation is performed.

## What actually works locally

1. Open a Markdown note in a dedicated test vault. Run **Baton: Link selected
   note to a Baton task** from the command palette.
2. Enter the full canonical task UUID or the exact
   https://app.baton.celladoresystems.com/tasks/<uuid> link copied from Baton.
3. Preview the precise appended block; then choose **Apply local link**.
   The operation appends an explicitly delimited block at the note's end via
   the active editor. It does not overwrite existing note text.
4. Clicking the resulting link yourself opens the existing Baton task page.
   The task is **not verified** by this plugin. Baton controls actual access.
5. **Preview linked Baton task status** shows the local task reference and the
   connection limitation. It does not fetch or claim current status/evidence.

The same exact ID is idempotent. Conflicting, duplicate or modified blocks,
unfinished top-level fenced code/frontmatter, very large notes, note switches,
renames and any intervening editor changes fail closed. Nothing is written
until you explicitly apply the preview. To change a link, manually review and
remove the old managed block first; this version never rewrites it.
The managed markers are `<!-- baton-link:v1:start -->` and
`<!-- baton-link:v1:end -->`. Keep them intact if you want the status command
to recognize the reference.

## Privacy, permissions and scope

- No network use, telemetry, background jobs, full-vault scan, account
  credentials, note/attachment upload, or automatic email or remote mutation.
  The command reads only the active Markdown editor locally; no file outside
  the vault is accessed by the plugin. It uses no persistent plugin settings.
- A user opening the explicit Baton browser link sends the task UUID to
  Baton; the plugin itself makes no network request. The note title, path,
  text and attachments are not part of the link or any proposed read request.
- The app's actual sign-in and access remain separate; this local package
  does not require an account/payment. A future connected capability might
  require an independently authorized personal Baton account and its actual
  reviewed product/Space admission, but no connected or paid functionality
  is included. No payment, checkout or upgrade action is included.
- The unchanged Baton proprietary LICENSE applies. Source is available in
  the existing Celladore plugin repository under those terms; do not assume
  community-directory approval or any new license grant. This is not an
  official Obsidian product.

Support: https://celladoresystems.com/plugins/support
Privacy: https://celladoresystems.com/plugins/privacy
Terms: https://celladoresystems.com/plugins/terms

## Build and test (isolated development only)

Based on [Obsidian Build a plugin](https://docs.obsidian.md/plugins/build)
and [manifest](https://docs.obsidian.md/manifest) documentation. Use a
separate disposable development vault, never a real personal vault.

With Node 24 and pinned npm lock file:

    npm ci --ignore-scripts
    npm test

The TypeScript compiler uses the pinned official Obsidian API declarations.
The isolated release candidate is exactly dist/package/main.js and
dist/package/manifest.json plus README/LICENSE; its file inventory is checked.
Only main.js and manifest.json are executable installation inputs; the
dist/test files are test fixtures, not release artifacts. No upload,
GitHub release, auto-install, dependency update, or community listing.
The native Obsidian host itself has not yet been exercised; synthetic
editor/modal tests run the real compiled plugin entrypoint.

## Connected read contract (explicitly blocked)

Baton source at
[40f3906](https://github.com/celladore/baton/commit/40f3906226d441f28381beba44995b24857cda06)
defines the `/tasks/{id}` overlay in frontend/src/hooks/useTaskDetailNavigation.ts.
GET /api/tasks/{id} and /api/tasks/{id}/evidence exist in
backend/src/routes/tasks.ts; MCP get_task reads the scoped detail, but that
does not establish an Obsidian-specific credential, authority or permission
to fetch evidence. Existing generic REST authorization and other client
credentials must not be reused.

src/reader.ts defines a minimal typed, disabled read seam. Only test fixtures
can return status/evidence now. A future enabled profile requires its own
reviewed public PKCE presenter/resource/callback and exact independent
Celladore issuer, current verified account/Person/Space and explicit local
read grant. Reuse shared Identity owner proof and Platform commercial
entitlement/admission only where needed (no second Space/billing authority).
Do not introduce a general token field, copied bearer, service key, cookie
reuse, DCR or fallback issuer. Existing retained authorized own-data reads
must remain distinct from new commercial capacity. Verify fresh current
read grant, exact task binding and bounded response before preview.

Before **any** future read, show the exact intended task UUID and recipient;
send only that ID after explicit current approval. Never send note names,
paths, body, selected text, attachments or vault identifiers. Validate
provenance, status, exact task and evidence link metadata from the real
authorized read response; treat all arbitrary evidence URIs as untrusted
and require a separate safe reviewed disclosure/allowlist. Never auto-open
or upload evidence. A future status/evidence writeback must be explicitly
previewed then update only the exact plugin-owned block with current editor
and conflict checks. No task creation or remote write is proposed here.

Publishing requires a separate decision: the official
[community submission](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)
and [release](https://docs.obsidian.md/plugins/releasing/submit-plugin)
procedures expect a public source repository, exact release tag matching
manifest version and release assets. This package remains a subdirectory
in the existing source repository; dedicated publication packaging/repository
review and actual isolated desktop acceptance are still required. Nothing
here changes another plugin's license or invokes a publication workflow.

See [full product and architecture scope](SCOPE.md) for the planned gated MVP,
authority model, privacy boundaries, delivery phases and acceptance matrix.
