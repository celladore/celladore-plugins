# Celladore plugins

**One portfolio. Different agent hosts. A shared approach to work.**

Canonical source for Celladore's agent plugins. Each product lives in a
self-contained package for each supported host under
`plugins/<product>/providers/`. The repository root is the Claude Code,
Codex and Grok marketplace.

## Baton — one person · multiple agents · one work record

<img src="plugins/baton/common/assets/icon.svg" alt="Baton product mark" width="68" align="right">

Keep the task, decisions, evidence and intended next step in one place,
whether you work alone across AI clients or hand work to a teammate.
Baton is designed to coordinate the work, not replace the agents doing it.

> [!TIP]
> **Baton 0.2.9 source previews are available.** Choose a package below, or
> [download the public prerelease](https://github.com/celladore/celladore-plugins/releases/tag/baton-v0.2.9-preview).
> Obsidian has its own [0.1.1 local preview release](https://github.com/celladore/baton-obsidian/releases/tag/0.1.1).

**6 host previews** · **0.2.9 agent packages** · **0.1.1 Obsidian desktop**
· **8 release assets including checksums and provenance**

### Choose your host

| Host | Public preview | Connection status |
| --- | --- | --- |
| Claude Code | [0.2.9 ZIP](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/baton-claude-0.2.9-source-preview.zip) | Connected acceptance pending |
| Codex | [0.2.9 ZIP](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/baton-codex-0.2.9-source-preview.zip) | Connected acceptance pending; declared profile is read-only |
| Grok Build | [0.2.9 ZIP](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/baton-grok-0.2.9-source-preview.zip) | Disconnected; skills and native command guidance |
| Gemini CLI | [0.2.9 ZIP](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/baton-gemini-cli-0.2.9.zip) | Disconnected skills |
| Antigravity | [0.2.9 ZIP](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/baton-antigravity-0.2.9.zip) | Disconnected skills |
| Obsidian desktop | [0.1.1 release](https://github.com/celladore/baton-obsidian/releases/tag/0.1.1) | Local notes and drafts; connected sync not enabled |

These are source/manual-install previews, **not** new host-directory
approvals. Installing a preview does not create an account, grant workspace
access, activate OAuth or enable paid access. The existing Claude directory
listing is separate; its 0.2.9 update is not approved. The other hosts'
connected acceptance and official directory publication remain pending.

### Quick start

**Claude Code** — add the custom marketplace and install Baton from it:

```text
/plugin marketplace add celladore/celladore-plugins
/plugin install celladore-baton-taskgraph@celladore
```

**Codex** — add the source marketplace, then select Baton in the plugin
directory's custom source. This is not the public OpenAI directory listing.

```sh
codex plugin marketplace add celladore/celladore-plugins --ref main
codex plugin marketplace list
```

To inspect or use a fixed local source preview for other agent hosts, clone
the public release tag (the marketplace commands above track main):

```sh
git clone --branch baton-v0.2.9-preview https://github.com/celladore/celladore-plugins.git
cd celladore-plugins
```

- **Grok Build**: [portable and native package instructions](plugins/baton/providers/grok/README.md).
  The documented portable CLI route is `grok --plugin-dir ./plugins/baton/providers/grok`; the native
  marketplace is a separate route, not a verified connected install.
- **Gemini CLI**: `gemini extensions install ./plugins/baton/providers/gemini`
  from the extracted source; no service connection is included.
- **Antigravity**: [package and validation instructions](docs/baton-google-distribution-readiness.md);
  the documented local CLI route is `agy plugin install ./plugins/baton/providers/antigravity`, with no bundled MCP.
- **Obsidian**: add `celladore/baton-obsidian` to BRAT (or use the three
  individual files in its [release](https://github.com/celladore/baton-obsidian/releases/tag/0.1.1))
  in a disposable vault. The published local preview does not establish
  actual BRAT installation, official community approval or a Baton connection.

The release points to source commit
[`5d0e85c`](https://github.com/celladore/celladore-plugins/tree/5d0e85c5140dc96361d13492f93703d7a4e1dc1f),
with [SHA-256 checksums](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/SHA256SUMS.txt)
and [source provenance](https://github.com/celladore/celladore-plugins/releases/download/baton-v0.2.9-preview/preview-provenance.json).
Review each package README and its own license before installing.

### The Baton idea

```mermaid
flowchart TD
    A["You frame a task"] --> B["Shared task record"]
    B --> C["Agent A works"]
    C --> D["Record outcome and evidence"]
    D --> E["Human reviews next step"]
    E --> F["Agent B picks up context"]
```

*Conceptual workflow:* authorized cross-agent handoff is the product direction,
not proof that these preview packages can execute it. Without an approved
connection, draft the next step locally and leave the remote task unchanged.

[Explore Baton](https://baton.celladoresystems.com/) ·
[Plugin support](https://celladoresystems.com/plugins/support) ·
[Privacy](https://celladoresystems.com/plugins/privacy) ·
[Terms](https://celladoresystems.com/plugins/terms)

## Product packages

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
Baton's Gemini CLI and Antigravity source previews are linked above; Gemini
distribution decisions for other products are unchanged.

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
directory approval, product sign-in, or entitlement. See the Baton preview
matrix above for the currently published source and connection boundaries.

The Baton standalone SVGs shared with Codex, Grok and Gemini use native SVG
gradient attributes. The pending 0.2.10 candidate rasterizes the same mark as a
512 px PNG for Claude and the generated portable assets; the historical serving
0.2.7 PNG remains pinned separately in tooling/products.json. The 0.2.10 source
candidate does not replace the published 0.2.9 preview downloads or the serving
Claude directory version. Correct rendering and local validation do not establish
host-specific distribution, sign-in, entitlement, or directory approval.

Only `plugins/baton/providers/grok/` has an MIT software license, including
its local generated copies. This does not relicense the root, common source,
other host/product packages, backend or hosted service. See that folder's
README for the native-versus-portable manifest boundaries and release gates.
