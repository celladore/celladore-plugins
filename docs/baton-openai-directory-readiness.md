# Baton OpenAI directory submission readiness

**DRAFT ONLY — no verified hosted OAuth connection, no reviewer account, no actual review test runs, and no submitted or published listing established.** Do not submit or publish as a connected plugin until the acceptance gates below are complete.

## Publisher workflow

One public [OpenAI Plugins](https://platform.openai.com/plugins) submission serves the shared ChatGPT and Codex directory. The canonical portable package is `plugins/baton/providers/codex/` (root `plugin.json` and `mcp.json`; do not upload the whole multi-product repository). The generic Agent Plugins 1.0 MCP schema currently disallows server-level extensions, even though OpenAI explicitly requires the provider auth extension in its submission documentation. For the review draft, the deterministic `tooling/build_baton_openai_draft_zip.py` instead emits the official Codex compatibility layout with `.codex-plugin/plugin.json`, `.mcp.json`, exactly preserved provider auth fields, approved icon and two skills. It excludes undeclared repo commands and the portable root manifest. The existing Celladore custom marketplace remains a separate local/team distribution channel.

1. In [organization settings](https://platform.openai.com/settings/organization/general), select the intended owner organization/project and complete business developer verification. The owner or a member with Apps Management Write can manage drafts. Confirm which provider identity is approved. Check for an existing Baton listing/draft; update that instead of duplicating it.
2. Upload the exact reviewed package as a ZIP from [Plugins](https://platform.openai.com/plugins). The manifest contains proposed metadata and review cases. Resolve automated metadata/skill issues, but stop before connecting or submitting if the hosted client is not valid.
3. Under MCPs, Connect and complete the domain-verification challenge exactly as shown in the portal. The challenge is public plain text at the designated HTTPS origin; do not overwrite another product's token or host secrets. Use the exact dashboard callback, separate hosted OAuth presenter, and resource credential contract after they have been reviewed and verified. Enter only the correct registered confidential-client secret in the dashboard if required, never in the package.
4. Scan the authenticated server and compare the discovered tool/schema/annotations with the approved hosted read-only catalog. Test actual user identity and positive/negative scenarios on dedicated synthetic fixture data. Complete review details and an actual recording URL only after that walkthrough exists.
5. Review availability, support, terms, privacy, attestations and commerce declarations with the owner. Submit for review only after all gates are met. When approved, a separate Publish action makes the listing public.

References: [OpenAI submission guide](https://developers.openai.com/plugins/deploy/submission), [MCP review requirements](https://developers.openai.com/plugins/deploy/app-review), [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines).

## Authentication and product authority gate

As audited on 30 December 2026, the existing package declares the legacy public endpoint `https://mcp.baton.celladoresystems.com/mcp` and OAuth authorization/token URLs at `identity.mystira.app`, with provided hosted presenter `celladore-baton-openai-mcp` and read task scope only. A no-redirect anonymous authorize preflight for that presenter and the historically configured hosted callback returned **400 invalid_client_id** on both the legacy and independent issuers. No actual user login or OAuth exchange was attempted.

Do not pair the independent native Claude resource or presenter with this hosted OpenAI client, add a broad scope, bypass membership with a service key, or replace the issuer just to make the form pass. Use one separately scoped independent hosted client and resource route, with mandatory current identity/realm proof and existing local task grants. Exact registration, callback from the dashboard, reviewer login, protected-resource metadata, token flow, client-aware catalog and cross-project denials must be demonstrated before updating the declared legacy configuration. The separate native Claude source-only four-read additions and proposed write tools are not included in this hosted read-only submission.

The current hosted proposal's read-only catalog is task identity/search/details/comments, next task and visible hierarchy. No new write, lease, structured handoff, billing or administrative access is implied. Re-audit if the actual approved catalog differs.

## Reviewer test fixture (not provisioned)

Use a dedicated **synthetic** authorized reviewer account and two synthetic projects only. Provide review-only access through the secure dashboard, not in the ZIP. The OpenAI reviewer must be able to sign in from their own environment immediately, without depending on the owner's email, magic link, SMS, MFA approval or private network. Do not weaken real-account authentication or use a production personal administrator for convenience. If the reviewed Identity flow does not support an appropriate isolated fixture credential, that is a submission blocker.

- **Review Fixture Alpha**: member grant is read-only; one task assigned to reviewer ("Verify release checklist") with a completed item and an incomplete item, a dated synthetic comment, a distinct task assigned to a second synthetic user, one startable agent task and one blocked task; parent hierarchy includes only the synthetic accessible org/portfolio/project.
- **Review Fixture Restricted**: deliberately separate unauthorized project, with different synthetic sentinel task names/comments to prove no cross-project leak.
- Test actual read-only positive and negative scenarios loaded in the package's review metadata. Verify no data mutation, no lease, no other user's identity, and no foreign-project data. Keep fixture data/account available for future review.
- Run and record actual hosted MCP catalog discovery and all eight test cases with this account; the proposed expected results in the package are requirements, not already observed outcomes. Use the exact account-specific IDs discovered in the fixture for direct negative tests after approval.

## Walkthrough storyboard (not recorded)

1. Show the genuine OpenAI connection with developer identity and authorization; do not display credentials or tokens.
2. Ask which Baton account and projects are visible, then show caller-grounded own tasks.
3. Search the fixture task and read checklist/comments; draft a clearly unpersisted handoff note.
4. Rank next work without a lease, and show the authorized hierarchy.
5. Request restricted data and show generic safe denial; request a task mutation and show read-only fallback; request impersonation and show server-grounded identity.
6. Show database/task state is unchanged using approved synthetic before/after evidence; record the actual output and provide a reviewer-accessible URL, only then submit.

## Commercial and publication boundaries

The plugin does not sell, start subscriptions, process payments, or promote paid upgrades. Existing authorized Baton account access stays subject to the separately reviewed product authority/entitlement model. No checkout links or founding-cohort payment marketing inside the plugin. Countries are intentionally not set in the manifest until owner/review availability is established.

No review credentials, recording URL or fake completed case is included in this draft. The business verification and metadata preview can proceed separately; connection, genuine review acceptance and public submission are blocked pending the hosted route.
