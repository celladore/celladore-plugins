# Celladore plugins

This is the canonical source for Celladore's agent plugins. Each product has a
self-contained package for each supported host under `plugins/<product>/providers/`.
The repository root is the Claude Code, Codex, and Grok marketplace.

The portfolio's single Slack app is specified separately under
[`integrations/slack/`](integrations/slack/README.md). It uses product adapters;
Slack is not a duplicate host package for every product.

| Product | Claude directory folder | Imported from |
| --- | --- | --- |
| Baton | `plugins/baton/providers/claude` | `celladore/baton-plugin` at `8bdc818` |
| Sluice | `plugins/sluice/providers/claude` | `celladore/sluice-plugin` at `05990df` |
| Docket | `plugins/docket/providers/claude` | `celladore/docket-plugin` at `357f413` |
| Mill | `plugins/mill/providers/claude` | Mill image MCP and mark from `celladore/mill` |
| Tarmac | `plugins/tarmac/providers/claude` | Runway workflow and mark from `celladore/tarmac` |
| Whet | `plugins/whet/providers/claude` | Whet code quality workflow and icon from `celladore/whet` |
| Cognitive Mesh | `plugins/cognitive-mesh/providers/claude` | Bounded Command Nexus workflow from `celladore/cognitive-mesh` |

To submit a plugin to the Claude directory, use the repository
`celladore/celladore-plugins`, the product's Claude directory folder above,
and the default branch. Each product folder is an independent directory
submission. The `icon` field in each Claude manifest points to a square PNG
inside that folder.

The root `.agents/plugins/marketplace.json` lists the Codex packages. The
root `.claude-plugin/marketplace.json` lists the Claude Code packages.
The existing root `.grok-plugin/marketplace.json` lists Grok packages.
The prepared `.cursor-plugin/marketplace.json` lists only the native Baton
Grok Build candidate; its provider-specific acceptance is not yet verified.
Gemini package files are retained from the existing repos, but Gemini
distribution from this multi-product repository is a later decision.

## Editing

- Edit shared license, skills, commands, and icons under
  `plugins/<product>/common/`, except the separately licensed Baton Grok
  package, whose local `LICENSE` is preserved by the generator.
- For Mill, edit the local image MCP source under `plugins/mill/common/mcpb/`;
  the generator builds the Claude MCP bundle from that folder.
- Edit provider-specific manifests, readmes, MCP configuration, and any
  provider-specific skills or commands under `plugins/<product>/providers/<host>/`.
- Add a product and its Claude skill mode/category to `tooling/products.json`.
- Run `python tooling/packages.py build` to regenerate shared copies and
  root marketplaces. Commit those generated files with the source change.
- Run `python tooling/packages.py check` and
  `claude plugin validate ./plugins/<product>/providers/claude` before
  opening a PR.

The imported repositories above are historical provenance. Use this canonical
repository as the marketplace/install source rather than relying on former
repository URLs. A working custom-marketplace install is not an official
directory approval, product sign-in, or entitlement. For Baton, the Claude Code
package is installable; the connected independent-Identity onboarding path and
Codex, Grok and Gemini release acceptance remain separate gates.

The Baton standalone SVGs shared with Codex, Grok and Gemini use native SVG
gradient attributes. They are outside the Claude directory package, whose sole
image remains its byte-identical serving PNG. Correct standalone rendering
and local package validation do not establish host-specific distribution,
sign-in, entitlement, or official directory approval.

Only `plugins/baton/providers/grok/` has an MIT software license, including
its local generated copies. This does not relicense the root, common source,
other host/product packages, backend or hosted service. See that folder's
README for the native-versus-portable manifest boundaries and release gates.
