# Release Audit

Before public release:

- Confirm `.env` is not committed.
- Confirm no API keys, tokens, private keys, or private paths are committed.
- Confirm `node_modules`, `dist`, `build`, `logs`, and runtime data are ignored.
- Confirm no real customer/project evidence is included.
- Confirm no hardware-control, weapon-control, drone-control, or offensive cyber functionality exists.
- Run all verification commands listed in `README.md`.
