# Baton 0.2.10 Claude directory candidate (unsubmitted)

This isolated source candidate does not change the currently serving directory
version, submit an appeal, move the tracked branch, enable a provider, or activate
a new Identity route. The 0.2.9 GitHub preview remains the published source preview.
All synchronized Baton host manifests advance together because package validation
requires a common version; this does not publish or approve other providers.

## Candidate changes

- Replace the Claude directory PNG with the 512 px raster of the canonical Baton
  SVG. Keep the historical serving v0.2.7 asset hash separate from the candidate
  hash and exact SVG source hash. No extra images or package files.
- Clarify the difference between an authorized handoff note and a structured
  handoff record, and capture the real connection and grant boundaries.
- Preserve the exact existing native `.mcp.json`: public client, read/create/write
  request, no added credentials, scopes, permissions, hooks or executable.
- Keep the listing information fields; Claude Code's published manifest reference
  documents them as directory-only metadata, not runtime capability.

## Connection acceptance, separate from package validation

Current anonymous protected-resource metadata advertises Mystira Identity and
`baton.tasks.read`. Baton SPEC-025/ADR-010 deliberately keep public discovery
read-only even when the native OAuth presenter may receive write scopes. Both
serving v0.2.7 and v0.2.9 request the same native scopes. The local separately
configured authenticated MCP connection is not proof of the native plugin's
OAuth permissions. Hosted claude.ai is a separate client and configuration.

Before publishing connected claims, verify the candidate in a fresh native
Claude Code session using the user's own browser sign-in and a disposable,
owner-approved project. Confirm the actual tool inventory and signed-in user;
read an authorized task. If the owner specifically approves a bounded test,
verify a created test task and requested update/evidence receipt through the
normal task UI; independently check that a project without a write grant cannot
be changed. Do not affect real user work, change production grants, or claim a
structured handoff or human approval. Report denied or unavailable tools as such.

Independent Celladore Identity routing has its own release and acceptance gates.
Do not change the issuer or endpoint based solely on source implementation or
switch to another credential as a substitute for the native sign-in test.

## Review gate

Run package generation/check, all tooling tests including the source-contract
comparison, and `claude plugin validate --strict` for the package and marketplace.
Review the exact changed asset, generated copies, manifests, readme and command;
verify the public support/privacy/terms links and canonical license references.
Only promote the reviewed candidate once it is accepted; keep the tracked branch
frozen throughout directory review. The directory safety scan/policy review is
separate from local validation, and the earlier appeal is closed.
