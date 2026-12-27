# Survey baseline

From the repository root, install pandas and pytest in a Python environment and run
`python -m pytest -q`. Only synthetic responses are processed. Source checks cover
the presence of both CSV files for each year, including Git LFS pointers.

For the dashboard, run `python -m http.server 8000 --bind 127.0.0.1`.
In another shell at the repository root, run the following commands.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" playwright@1.58.2 d3@7.9.0
"$deps/node_modules/.bin/playwright" install chromium
NODE_PATH="$deps/node_modules" node tests/dashboard.cjs
```

Set `DASHBOARD_URL` to test a server at a project subpath, including the trailing slash.

Set `CHROMIUM_PATH` to use an installed Chromium instead. Playwright serves D3
locally at the CDN URL. This checks rendering independently of CDN availability.

| Scene | Current behavior |
| --- | --- |
| Technologies | Family and highlight controls update share lines for 2020–2025. Python gained 14.1 percentage points. PostgreSQL led MySQL by 15.5 points in 2025. |
| Work and AI | Stacked bars cover remote work from 2022 and AI adoption and sentiment from 2023. In 2025, remote work reached 32.4% and AI use reached 78.5%. |
| Career | Age and experience lines cover 2020–2025. AI use by experience starts in 2023. |
| Compensation | Country and linear/log controls update median USD lines by experience for 2020–2025. Groups need 40 salaries. The 2025 survey uses total coding years as a proxy. |
| Notes | The final scene discusses changes in respondents and disables forward navigation. |

A zero share with a zero base means no answers. A positive base with a zero
count means no respondents selected the option. The charts can display both as zero.
