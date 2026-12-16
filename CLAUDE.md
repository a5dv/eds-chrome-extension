# GitHub account

Use only the `a5dv` GitHub account in this repo. Do not use any other account.

- `git` uses `a5dv` through the credential helper in `.git/config`.
- `gh` uses `a5dv` through `GH_CONFIG_DIR=/home/node/.config/gh-a5dv`, set in `.claude/settings.local.json`. That config holds only `a5dv`.
- Before a `gh` write, run `gh auth status`. Make sure the active account is `a5dv`.
- If the account is not `a5dv`, stop and tell the user.
