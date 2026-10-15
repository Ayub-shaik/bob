---
name: topology-mapper
description: Use when requesting a precise architecture diagram or system map. Routes requests to the tomorrowtools topology logic for ground-truth accuracy.
---

# Topology Mapper

This skill ensures that architecture diagrams are generated based on the actual system topology rather than generic patterns.

## Procedure

1. **Access Topology Logic**: Interface with `/home/shaik/Desktop/projects/tomorrowtools/landing/ops/topology.py`.
2. **Fetch Service Catalog**: Use the data from `services_catalog.py` to identify all active nodes.
3. **Map Routing**: Trace the flow from Ingress (Cloudflare) -> OmniRoute -> OpenClaw -> Target Service.
4. **Generate Map**: Output the resulting architecture as a high-precision diagram (SVG/Mermaid) based on the telemetry site's standards.

## Invariants

- Never guess a port or service name; always verify against the `services_catalog`.
- Ensure the distinction between Docker and K3s deployments is clearly marked.
- If a service is marked as 'Production', it must be highlighted in the diagram.
