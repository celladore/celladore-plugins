---
name: sluice-routing
description: Use when interpreting a Sluice route table or sample routing decision supplied by the user.
---

# Review Sluice routing

1. Ask for the selected client profile and the route table or sample decision to review. Have the user redact credentials and private endpoints before sharing them.
2. Trace the reported decision through matching rules, priority, fallback, and selected provider. State which profile and evidence were used.
3. Label a sample decision as a local policy result. It does not prove a provider response or production traffic.
4. If the user also supplies a gateway health report, explain it separately from route selection.
5. Do not send a model request or change production routing to validate this skill.
