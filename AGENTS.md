# Celladore plugin repository

`plugins/<product>/common/` is the shared product source.
`plugins/<product>/providers/<host>/` is the host package. Treat copies of
shared assets and root marketplace manifests as generated files.

After editing, run `python tooling/packages.py build`, then
`python tooling/packages.py check`. Validate the affected Claude folder
with `claude plugin validate`. Check each directory submission against its
own folder and commit; source validation is not directory approval.

Do not replace a product's provider-specific skill with shared content merely
to eliminate duplication. Docket's Claude skills, for example, are intentionally
separate from its CLI-oriented skills.

Merge only after self-review, green CI, and at least one completed review bot.
