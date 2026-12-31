# Celladore Cognitive Mesh Agent Governance for Claude

**Now:** Prepare or assess one bounded Cognitive Mesh Command Nexus review run. The skill checks for a real policy decision before model egress and distinguishes observed run, audit, token, and estimated cost evidence from proposed work.

This package contains no remote MCP server, automatic Command Nexus connection, or credential. It cannot prove a hosted run on its own. An authorized connection and a reviewer-visible hosted workflow remain separate product gates.


## Synthetic selected evidence review (0.1.2)

The selected-evidence-review skill reviews supplied synthetic evidence from the separate Cognitive Mesh local selected-note and spec-to-workflow prototypes. It covers exact source and revision references, retention and stale-evidence boundaries, lexical-versus-paraphrase retrieval reports, estimated versus billed cost, and planned dependencies and human gates. It does not run the prototypes, read a vault, persist notes, connect to a service, or dispatch agents. The private upstream implementation provenance is documented in Cognitive Mesh PRs (repository access required) [#624](https://github.com/celladore/cognitive-mesh/pull/624), [#625](https://github.com/celladore/cognitive-mesh/pull/625), and [#626](https://github.com/celladore/cognitive-mesh/pull/626); it is not bundled here. These are local source experiments, not authenticated shared memory or workflow execution.

## Install from the custom marketplace

In Claude Code 2.1.275 or later, use the canonical GitHub custom marketplace: `/plugin install celladore-cognitive-mesh --marketplace celladore/celladore-plugins`. A custom-marketplace install is not official directory acceptance.

## Try it with synthetic evidence

No service, account, credential, local file, or vault is needed. Give the installed plugin explicitly supplied fictional evidence, such as one of these examples:

- **Unverified source:** A note hit says it is from a selected source at revision 3; the current-source report says revision 4. No digest or line ranges are supplied. Review what can and cannot be verified without reading any files.
- **Human gate:** A synthetic plan proposes drafting a release note, then publishing it with human approval. No approval or execution record is supplied. Review the plan and describe the next human decision without performing any action.
- **Cost evidence:** A local preview estimates 1,200 tokens. There are no provider meter readings, bill or latency measurements. Explain what the estimate supports and what actual evidence is missing.

Expected review: flag the unverified source, keep the publish step blocked, and report estimated tokens separately from billed spend. These are review examples, not hosted demonstrations or execution results.

**Planned:** Authenticated execution of governed agent workflows and inspection of their run evidence through a supported product connection. Availability depends on product implementation and hosted acceptance; this package does not provide it yet.

The accompanying license governs the plugin. Listing metadata links to documentation, support, privacy, and terms.
