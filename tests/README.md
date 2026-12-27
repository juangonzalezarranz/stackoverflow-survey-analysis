# Survey baseline

From the repository root, run `python -m pip install -e ".[dev]"` in a Python 3.12 environment, then run
`python -m pytest -q`. Only synthetic responses are processed. Source checks cover
the presence of both CSV files for each year, including Git LFS pointers.

For the dashboard, use Node.js 24 and npm. Run `python -m http.server 8000 --bind 127.0.0.1`.
In another shell at the repository root, run the following commands.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" playwright@1.58.2 d3@7.9.0
"$deps/node_modules/.bin/playwright" install --with-deps chromium
NODE_PATH="$deps/node_modules" node tests/dashboard.cjs
```

Set `DASHBOARD_URL` to test a server at a project subpath, including the trailing slash.

Set `CHROMIUM_PATH` to use an installed Chromium instead. Playwright serves D3
locally at the CDN URL. This checks rendering independently of CDN availability.

On Ubuntu, `--with-deps` installs system libraries and may require sudo.
Omit the installation line when using `CHROMIUM_PATH` with a working browser.

## GitHub Actions

Dashboard CI runs on pull requests targeting main and pushes to main.
The Python job checks Ruff linting, formatting and pytest. The browser job
serves the committed aggregate over loopback. Neither downloads LFS objects.
The always-running `ci-gate` requires both jobs to succeed.

To check the real inputs after the workflow lands on main, select
**Actions → Verify full survey data → Run workflow** on main. This optional
run downloads about 1.55 GB of LFS objects, verifies them, rebuilds the
[outputs](../PIPELINE.md) and fails on tracked differences. Check LFS
bandwidth before running it. Neither workflow deploys the site.

## Dashboard expectations

| Scene | Current behavior |
| --- | --- |
| Technologies | Family and highlight controls update share lines for 2020–2025. Python gained 14.1 percentage points. PostgreSQL led MySQL by 15.5 points in 2025. |
| Work and AI | Stacked bars cover remote work from 2022 and AI adoption and sentiment from 2023. In 2025, remote work reached 32.4% and AI use reached 78.5%. |
| Career | Age and experience lines cover 2020–2025. AI use by experience starts in 2023. |
| Compensation | Country and linear/log controls update median USD lines by experience for 2020–2025. Groups need 40 salaries. The 2025 survey uses total coding years as a proxy. |
| Notes | The final scene discusses changes in respondents and disables forward navigation. |

A zero share with a zero base means no answers. A positive base with a zero
count means no respondents selected the option. The charts can display both as zero.
