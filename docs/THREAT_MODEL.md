# Threat Model

## Assets

- Safety evidence metadata
- Hazard/risk records
- Approval decisions
- Audit logs
- Local admin session

## Boundaries

- Local browser to local API
- Local API to local JSON storage
- No external scanning or hardware-control boundary

## Risks

- Demo credentials reused in real environments
- Sensitive evidence copied into metadata fields
- Local JSON file tampering
- Misuse of reports as certification proof

## Mitigations

- Demo credential warning
- Metadata-only evidence design
- Atomic writes
- Public disclaimer that certification/legal/regulator review is not replaced
