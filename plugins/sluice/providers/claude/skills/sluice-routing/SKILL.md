---
name: sluice-routing
description: Use when inspecting Sluice's effective routes or a local sample routing decision without sending a model request.
---

# Inspect Sluice routing

1. Read the selected client profile and run `sluice routes --json` to see effective local routes. State which profile was used.
2. For a sample decision, use the CLI's documented `routes` options. Label the result as local policy evaluation; it is not proof of a provider response or production traffic.
3. Run `sluice doctor --json` if the user also asks whether the configured gateway is reachable. Keep route inspection and gateway health as separate findings.
4. Do not call `/v1/responses` or another model endpoint merely to validate this skill. Production changes and model traffic require their own authorized workflow.
