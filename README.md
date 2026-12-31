# Stack Overflow Developer Survey, 2020–2025

**[Open the live dashboard](https://juangonzalezarranz.github.io/stackoverflow-survey-analysis/)**

Juan González Arranz created this academic data visualization project to explore
424,980 survey responses across six years. Use the arrow buttons to move from
technology choices to work and AI, career stages, compensation and survey notes.
Try switching from languages to databases or comparing salary bands on a log scale.

![Desktop view of the technology comparison](docs/screenshots/desktop.png)

<details>
<summary>Mobile view</summary>

![Dashboard on a narrow screen](docs/screenshots/mobile.png)

</details>

## What changed?

The [dashboard data](visualization-data.js) show why the denominator matters.

- Python rose **14.1 percentage points** among respondents who answered the
  language question. Its share grew from 44.1% (25,287 of 57,378) in 2020 to
  58.1% (18,410 of 31,671) in 2025, even as the number of people selecting it fell.
- In 2025, **78.5%** of respondents with a classified AI usage answer reported
  using AI (26,469 of 33,720). Another 1,797 planned to use it and are counted separately.

## Sources and methods

Stack Overflow publishes the [survey datasets](https://survey.stackoverflow.co/)
and annual results for [2020](https://survey.stackoverflow.co/2020/),
[2021](https://survey.stackoverflow.co/2021/), [2022](https://survey.stackoverflow.co/2022/),
[2023](https://survey.stackoverflow.co/2023/), [2024](https://survey.stackoverflow.co/2024/)
and [2025](https://survey.stackoverflow.co/2025/).

1. Python aligns renamed columns, tags each response with its survey year and
   combines the annual files. The surveys are self-selected samples. Changes
   in who answered or how questions were worded can shift the results.
   The charts neither track individuals over time nor represent all developers.
2. Each technology counts once per response. Shares use the year's nonempty
   answers for that technology family. Multiple selections can push totals above
   100%. A zero with a sample size of zero means no data. Remote work starts
   in 2022 and AI questions in 2023.
3. Compensation charts show median annual pay in USD by year, location and
   experience band. They include values from $1,000 through $1,000,000 and
   require at least 40 salaries per group. In 2025, total coding years stand
   in for professional experience, limiting comparisons with earlier years.
4. D3 renders precomputed aggregates in the browser. The browser never needs
   individual survey records.

The [MIT license](LICENSE.md) covers project code. See [source terms and
attribution](PIPELINE.md#sources-and-rights) for the separate survey data licenses.

## Run the lightweight demo

With Git and Python 3, run the following in a POSIX shell. Skipping Git LFS
downloads keeps the large response files out of the demo.

```sh
GIT_LFS_SKIP_SMUDGE=1 git clone https://github.com/juangonzalezarranz/stackoverflow-survey-analysis.git
cd stackoverflow-survey-analysis
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). The charts need network access
to jsDelivr for D3. Stop the server with Ctrl+C before continuing in the same shell.

## Regenerate and test

From the checkout root, use Git LFS and Python 3.12. Allow about 1.55 GB of
LFS downloads and several GB of free disk space and memory.

```sh
git lfs install --local
git lfs pull
git lfs fsck
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[dev]'
python scripts/merge_surveys.py
python scripts/generate_visualization_data.py
python -m pytest -q
python -m ruff check .
python -m ruff format --check .
git diff --exit-code -- data/ visualization-data.js
```

The last command should produce no differences in a clean checkout.
See the [pipeline guide](PIPELINE.md) for repeatability checks and the
[test guide](tests/README.md) for Playwright setup and browser checks.
