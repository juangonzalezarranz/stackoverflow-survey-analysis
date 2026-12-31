# Reproducing the dashboard

The browser loads the committed `visualization-data.js` from the repository root.
It needs access to D3 on jsDelivr. No Python environment or survey download is
needed to view the dashboard. For a lightweight local copy, clone with
`GIT_LFS_SKIP_SMUDGE=1 git clone https://github.com/juangonzalezarranz/stackoverflow-survey-analysis.git`
and serve the checkout root with any static web server.

## Full regeneration

Run these commands from the repository root on Linux with Git LFS and Python
3.12 (tested with 3.12.14). Allow several GB of disk space and memory.
The scripts locate files relative to their own paths.

```sh
git lfs pull
git lfs fsck
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[dev]'
python -m pytest -q
python -m ruff check .
python -m ruff format --check .
python scripts/merge_surveys.py
python scripts/generate_visualization_data.py
sha256sum visualization-data.js > /tmp/survey-dashboard.sha256
python scripts/generate_visualization_data.py
sha256sum -c /tmp/survey-dashboard.sha256
git diff --exit-code -- data/ visualization-data.js
```

1. The merge reads annual public CSVs in year order from
   `data/stack-overflow-developer-survey-YYYY/`, maps known column aliases,
   adds SurveyYear and stacks rows across the union of columns. It writes
   `survey_results_public_combined.csv` in `data/`. The schema and presence
   tables alongside it describe question wording and column coverage by year.
2. The generator reads the combined CSV and writes counts, response bases,
   shares, salary summaries and highlights to `window.SURVEY_VIZ_DATA`.
   It omits the build time so identical inputs can produce identical bytes.
3. The static page renders these aggregates with D3. See the
   [regression checks](tests/README.md) for browser setup and metric caveats.

Keep the six original response files in LFS to preserve the exact inputs
without storing large CSV blobs in Git. The combined CSV duplicates data but
allows independent aggregation. Retain it in LFS pending approval of a
replacement workflow. Synthetic fixtures are for tests only.

## Sources and rights

The [MIT license](LICENSE.md) covers project code. Stack Overflow publishes
the [annual survey datasets](https://survey.stackoverflow.co/) separately.
See the original results for [2020](https://survey.stackoverflow.co/2020/),
[2021](https://survey.stackoverflow.co/2021/),
[2022](https://survey.stackoverflow.co/2022/),
[2023](https://survey.stackoverflow.co/2023/),
[2024](https://survey.stackoverflow.co/2024/) and
[2025](https://survey.stackoverflow.co/2025/).

Follow the applicable annual terms and retain all source notices. The bundled
2020–2023 notices specify the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/)
and [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/).
Credit Stack Overflow and observe share-alike obligations for adapted databases.
