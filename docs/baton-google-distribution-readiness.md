# Baton Google distribution readiness (source-only)

## Recommended sequence

Google's [19 May 2026 transition announcement](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)
says Gemini CLI's consumer Free/Google AI Pro/Ultra serving ended 18 June
2026. Standard/Enterprise Code Assist and paid API-key access continue.
Prioritize the successor **Google Antigravity** for a new consumer/business
plugin; keep Gemini CLI packaging for supported legacy users. Do not treat
an extension-gallery entry as active use, subscription, or qualification for
an authenticated Baton workspace.

Canonical source remains this repository. Both candidate Google packages
are guidance-only, no hosted MCP or OAuth connection, provider credential,
startup hook, automatically executed helper, checkout or data grant. The
existing proprietary Baton license remains unchanged (no MIT change).

## Build and offline validation

The existing Gemini CLI package is `plugins/baton/providers/gemini` (root
`gemini-extension.json`). The new native Antigravity package is
`plugins/baton/providers/antigravity` (root `plugin.json`). Its generated
shared skills, license and square SVG logo are copied from the same Baton
common source; existing Claude, Codex, Grok and Gemini package files are not
rewritten by this generator. Native Antigravity metadata and README are
provider-specific. Both package versions must match.

Run from the canonical repository:

```sh
python tooling/packages.py check
python tooling/google_baton_packages.py build
python tooling/google_baton_packages.py check
python -m unittest discover -s tooling -p test_google_baton_packages.py
gemini extensions validate ./plugins/baton/providers/gemini
agy plugin validate --strict ./plugins/baton/providers/antigravity
```

For independently inspectable, deterministic archives, choose an existing
local output directory, then run:

```sh
python tooling/google_baton_packages.py archive --output-directory <local-output-directory>
```

Archives contain only explicit allowed files at the root (no parent folder
wrapper) and print SHA-256 checksums. They use normalized text, fixed ZIP
timestamps and regular-file permissions. The archive command creates no
GitHub release, repository, topic or installation. It refuses to overwrite
existing artifacts. Validate the exact archive and an extracted local
copy before any separately approved distribution.

## Antigravity publication

Official [Build plugins](https://antigravity.google/docs/build-plugins/)
requires a complete native manifest (name, displayName, version,
description, logo, suggestedPrompts, author), README and bundled logo.
Resolve all native validation warnings/errors with `agy plugin validate`
before submission. The documented publisher entry is the
[Antigravity Marketplace partner intake form](https://forms.gle/2EX5RFYPoJe1UgxR9).
The form's fields/account requirements were unavailable to the read-only
research tool; complete them only by a verified owner-authorized session
after exact package/account review. Do not claim acceptance without an
actual listing/approved version. The [Marketplace catalog](https://antigravity.google/docs/marketplace/)
and `agy plugin list` can confirm installation later; local validation
alone is not Marketplace admission.

The manifest describes skills-only functionality truthfully. Do not offer
a connected MCP build until a separate native/remote Google Identity
client and actual secure OAuth flow are approved and exercised. The
official publishing checklist specifies the local callback
`https://antigravity.google/oauth-callback`, and Remote Agents callback
`https://antigravity.google.com/oauth/callback`; a reviewed preregistered
client is preferable to opening arbitrary Dynamic Client Registration.
Never reuse the Gemini Enterprise or Claude/other host client, commit a
client secret, or advertise a token-based workaround. For local validation
we only inspect package files, not login or install.

## Gemini CLI legacy publication

Official [release guide](https://geminicli.com/docs/extensions/releasing/)
uses an automatically indexed public GitHub repository with the
`gemini-cli-extension` topic and manifest at the repository or release
archive root. No submission issue/email is required. The current
multi-provider canonical repository has several nested manifests and no
single root product; avoid a repository-wide topic or ambiguous latest
release with multiple generic assets. The deterministic standalone Gemini
ZIP contains its exact root manifest. If a supported legacy customer
needs this channel, propose a separate owner-approved derived distribution
repository/release with a single unambiguous Baton root manifest/asset,
only generated from the reviewed canonical commit, and verify gallery
indexing after the documented crawl. No distribution mirror, topic,
release or listing has been created. Do not publish an unverified
connected extension or mutate the canonical marketplace.

## Independent acceptance gates

- Native package structure, license preservation, canonical logo, local
  validators and exact artifact hash.
- Actual supported host registration and exact approved issuer, presenter,
  resource, callback(s), consent and scoped access.
- Signed-in current person and project-grant read/deny; controlled
  first workflow with real task receipt, evidence, human validation and
  no unauthorized writes. Fail closed if connected access is absent.
- Onboarding/signup and bounded paid subscription acceptance remain
  separate. Installation and directory listing confer no entitlement.
- Owner-approved publisher/submission and actual marketplace acceptance
  for the exact version; no production publish is performed here.

## Validation snapshot

Prepared against canonical source `1ed11ab7b9380562cc9579cad6b3284acd112a7a`
(30 December 2026). Existing seven-product package check, six focused Google
package tests, native Gemini CLI 0.56.0 directory and extracted archive
validation, and native Antigravity CLI 1.6.1 strict directory and ZIP
validation passed. Antigravity reports two skills and zero MCP servers,
hooks, agents, rules, sidecars or themes. No plugin install, user sign-in,
connected workflow, real customer, subscription, or marketplace submission
was performed. The local candidate artifacts are reproducible:

| Archive | Size (bytes) | SHA-256 |
| --- | ---: | --- |
| `baton-gemini-cli-0.2.8.zip` | 871128 | `94cda48bc85953633267e352a384e806c537558eb9457ce8a97221df95d89a05` |
| `baton-antigravity-0.2.8.zip` | 13987 | `c223b4176f97727fbbed597de2148cc38813e473a0515049a130cfbacd373ac5` |

Independent Google generator checks must be included with the normal package
validation when the reviewed provider preparation changes are consolidated.
