# Security

- Local admin authentication uses bcrypt and an HTTP-only session cookie.
- Demo credentials are for local demonstration only.
- Evidence files are not uploaded in the MVP; only references and metadata are stored.
- API errors return safe messages without stack traces, private paths, secrets, or environment variables.
- The app does not run destructive commands, external target scans, or hardware-control actions.
