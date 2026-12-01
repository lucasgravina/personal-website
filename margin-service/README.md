# Margin cloud storage

Private notebook service for the Margin reader. R2 stores the current notebook and prior revisions. Every notebook read and write requires a password-derived bearer credential, verified against a secret stored only in the hosted environment. The public configuration endpoint supplies only a salt and KDF parameters.

Runtime bindings: BUCKET (R2). Environment settings: AUTH_SALT and AUTH_VERIFIER (secret). Keep credentials, passwords, article backups, and personal annotations out of this repository.

Checks: node --test tests/cloud.test.mjs
Build: bash scripts/build.sh; node scripts/validate-artifact.mjs

Personal-site access uses separate password scopes under `/v1/site/`. Configure
`SITE_RESUME_SALT`, `SITE_RESUME_VERIFIER`, `SITE_PROJECTS_SALT`, and
`SITE_PROJECTS_VERIFIER` in the hosted environment. Verifiers are SHA-256 hashes
of hex-encoded PBKDF2-SHA256 credentials (310,000 iterations, 32 bytes). No
password, credential, or verifier belongs in this source repository.

R2 holds the résumé PDF/preview and Pittsburgh HTML at `site/content/`; reads
require the appropriate credential. The write-once import endpoint uses the
separate `SITE_SETUP_VERIFIER`. Favorite films and shows are publicly readable;
edits require project access, use conditional writes, and retain prior versions.
Run all checks with `node --test tests/*.test.mjs`.

The public site's old Git history may still contain previously published files.
Protecting the current routes does not retract existing downloads or old commits.

The manually dispatched GitHub workflow publishes source using a temporary, project-scoped encrypted repository secret. It does not receive notebook contents or storage credentials. Production publishing remains a separate verified hosting operation.
