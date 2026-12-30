# Baton for Grok Build

This **prepared, not released** package provides task-workflow guidance for
Grok Build. It contains skills and, in the native Grok Build format, commands.
It does not contain an enabled MCP connection or a credential. Tasks,
evidence and handoffs require an independently reviewed, authorized connection;
without it the guidance stops at an unpersisted plan and explains the blocker.

## Package format

The public source is [celladore/celladore-plugins](https://github.com/celladore/celladore-plugins),
folder `plugins/baton/providers/grok`. For the
[native Grok Build manifest](https://docs.grok.com/build/agents-window/reference/plugins),
the root `.cursor-plugin/marketplace.json` deliberately lists this one package;
its local source resolves the nested `.cursor-plugin/plugin.json`. It includes
the committed relative `icon.svg` logo and native skill/command discovery.
Use that single marketplace entry for native review, not both manifests at once.
The root `plugin.json` is separately valid against the
[Agent Plugins 1.0.0 manifest schema](https://agent-plugins.org/schemas/1.0.0/plugin.schema.json)
for portable skills; native command discovery and logo support are not portable
features of that schema. Direct-folder precedence and any older CLI marketplace
path remain unverified in the app; neither is an installation claim.

## Usage and connection boundary

- `baton-setup`: identify the actual connected host and signed-in person, or
  report missing access without asking for a token.
- `baton-workflow`: inspect authorized work, recognize evidence and approval
  gates, and prepare an honest handoff.
- Native commands `next` and `reconcile-next` depend on a real authorized
  Baton connection and the discovered tool catalog; do not imply these
  executed before such a connection exists.

There is intentionally no `mcp.json`, token variable, static header or
embedded secret. The intended hosted service is
`https://mcp.baton.celladoresystems.com/mcp`, not an enabled Grok Build
integration. A hosted grok.com OAuth presenter does not prove a native Grok
Build OAuth callback or grant. Before enabling a connection, verify the
actual host's advertised issuer, exact callback and registered dedicated
client, resource/admission policy, supported scopes and user-approved
consent, then verify authorized read and denial across projects with a
legitimate test session. Never substitute another host's client, bearer,
agent key or service account for the signed-in person. Enrollment, purchase
and paid product entitlement are separate from installing this package.

## License

This **Grok package only** is MIT licensed; see [LICENSE](LICENSE).
The grant covers Celladore-authored software, workflow documentation and
artwork in this directory, including its generated local skill, command and
icon copies. Receivers may exercise the MIT rights on these copies. The
identical common source and other host packages retain their own licenses;
this is not a repository-wide relicensing of Celladore software. The root
repository, other product/provider directories, hosted backend, data,
accounts, credentials and product subscriptions are not licensed by this
package. No trademark or service access is granted by the software license.
No external font, dependency or third-party artwork is embedded in these
local files; the Baton icon is the imported Celladore product mark. Any
later external asset or component needs its own provenance and license
review before inclusion.

The generator mirrors the common skills, commands and icons into this
folder. Its license is intentionally local; do not overwrite it from the
proprietary common source.

## Marketplace review checklist (not submitted)

Sources: [Grok Build plugin reference](https://docs.grok.com/build/agents-window/reference/plugins),
[marketplace publish page](https://cursor.com/marketplace/publish) and
[Grok's submission form](https://grok.com/marketplace/submit-a-plugin).

- [x] Public canonical repository, correct product folder and native manifest
  plus standards-compatible portable manifest; no duplicate marketplace entry.
- [x] Committed separate package MIT license and local logo; source
  generator checks all shared copies and package metadata.
- [ ] Confirm unique marketplace identifier, exact submission scope and
  organization/publisher account; no external submission or terms acceptance.
- [ ] Verify genuine native Grok Build installation and portable format
  discovery in the appropriate host, with one package selected at a time.
- [ ] Independently register and accept the exact native OAuth authority
  and prove in-app sign-in, scoped read and access denial before connected
  distribution claims.
- [ ] Review the current marketplace form/terms with the publisher and
  provide the genuine app verification results. Do not tick its locally
  and in-app tested checkbox on static or simulated validation alone.

The public repository, package contents and local validation are prepared;
official review, actual host acceptance and connected distribution remain
separate gates.
