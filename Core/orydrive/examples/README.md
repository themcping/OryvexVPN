# Examples

This directory contains sanitized examples only. Do not copy real generated
profiles, Google OAuth files, refresh tokens, or operator-local configs here.

`oryvexdt.config.example.json` shows the public shape of a generated OryvexDriveTunnel config,
but real configs contain secrets and belong under ignored local paths such as
`oryvexdt-kit/`, `oryvexdt-config/`, or `private/`.

To regenerate a sample config locally:

```bash
oryvexdt sample-config --out /tmp/oryvexdt.example.json
```

Before committing, confirm no generated configs or profiles are tracked:

```bash
git ls-files \
  .oryvexdt-runs private oryvexdt-kit oryvexdt-config \
  application_default_credentials.json oryvexdt.json client.json exit.json \
  '*.oryvexdt' '*.secret' '*.token' '*.pem' '*.key'
```
