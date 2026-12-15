---
name: docket-cost-review
description: Use when reviewing Docket cost or model usage evidence with its authorized CLI or existing read-only MCP tools.
---

# Review Docket cost evidence

1. Confirm the time window, currency, service, and environment the user means. Prefer a bounded query.
2. If the authorized Docket MCP connection is present, use the six current read-only tools: `get_ai_spend`, `get_spend_by_service`, `get_spend_by_resource_group`, `get_spend_by_region`, `get_burn_total`, and `get_cost_trend`. Do not offer deferred optimization or component-level LLM tools as if they exist.
3. If MCP is absent but the CLI has an authorized API credential, use `celladore-docket usage --limit 25 --json` or a smaller limit. The CLI reports provider-observed model events; keep those separate from billed cloud cost.
4. State source, query window, and coverage. An empty or failed result is not evidence of zero spend. Do not infer component attribution from service-level billing rows.
5. Never print credentials, raw private payloads, or a large unbounded event list in the answer.
