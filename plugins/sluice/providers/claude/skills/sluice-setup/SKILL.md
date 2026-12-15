---
name: sluice-setup
description: Use when reviewing a Sluice client profile or gateway health report supplied by the user.
---

# Review a Sluice setup

1. Ask the user for the client profile or health report they want reviewed. Have them redact credentials and private gateway addresses while retaining check names, statuses, and error codes.
2. Identify the selected profile, gateway type, route policy, and each reported health check. State which details are observed and which are still unknown.
3. Explain any reported failure using the check name and error code. Separate a valid local configuration from proof that the gateway is reachable.
4. If the user is planning a new profile, explain the decisions they need to make about its location, gateway, and routing policy. Refer them to Sluice's product documentation for setup instructions.
5. A successful browser sign-in check does not establish a durable signed-in client session. Do not claim that it does.
6. This plugin reviews user-supplied information; it does not connect to the gateway or change its configuration.
