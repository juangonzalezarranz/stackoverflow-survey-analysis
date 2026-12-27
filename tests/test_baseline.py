import csv
import shutil
from pathlib import Path

import pandas as pd
import pytest

from scripts import generate_visualization_data as charts
from scripts import merge_surveys as merge


def test_source_years():
    surveys = merge.find_survey_directories(merge.DATA_DIR)
    assert [year for year, _ in surveys] == list(range(2020, 2026))
    for _, folder in surveys:
        for kind in ("public", "schema"):
            assert (folder / f"survey_results_{kind}.csv").stat().st_size > 0


@pytest.fixture
def combined(tmp_path, monkeypatch):
    shutil.copytree(Path(__file__).with_name("fixtures"), tmp_path, dirs_exist_ok=True)
    monkeypatch.setattr(merge, "DATA_DIR", tmp_path)
    merge.main()
    path = tmp_path / "survey_results_public_combined.csv"
    monkeypatch.setattr(charts, "INPUT_CSV", path)
    return path


def test_harmonization(combined):
    rows = pd.read_csv(combined)
    assert rows.SurveyYear.tolist() == [2020] * 3 + [2025] * 2
    assert rows.Respondent.dropna().tolist() == [1, 2, 3]
    assert rows.ResponseId.dropna().tolist() == [4, 5]
    assert "LanguageWorkedWith" not in rows
    assert rows.LanguageHaveWorkedWith.dropna().tolist() == ["Python;SQL;Python", "SQL"]
    assert rows.AISelect.dropna().tolist() == ["Yes"]
    schema = pd.read_csv(combined.with_name("survey_results_schema_combined.csv"))
    assert schema.Variable.tolist() == ["LanguageHaveWorkedWith"] * 2 + ["AISelect"]


def test_denominators(combined):
    data = charts.build_dataset()
    assert data["meta"]["years"] == [2020, 2025]
    values = {
        (r["year"], r["technology"]): (r["count"], r["base"], r["share"])
        for r in data["tech"]["records"]
    }
    assert values[2020, "Python"] == (1, 2, 0.5)
    assert values[2020, "SQL"] == (2, 2, 1)
    assert values[2020, "Java"] == (0, 2, 0)
    assert values[2025, "Python"] == (0, 0, 0)
    assert {r["year"] for r in data["aiUsage"]} == {2025}
    assert [r["base"] for r in data["aiExperience"] if r["count"]] == [1]


@pytest.mark.parametrize("size", [39, 40])
def test_salary_threshold_and_aliases(tmp_path, monkeypatch, size):
    path = tmp_path / "salary.csv"
    with path.open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["SurveyYear", "Country", "YearsCode", "ConvertedCompYearly"])
        for i in range(size):
            country = "United States of America" if i % 2 else "United States"
            writer.writerow(
                [2025, country, "Less than 1 year", f"{10000 + i * 1000:,}"]
            )
        for invalid in ("", "unknown", "999", "1000001"):
            writer.writerow([2025, "United States", "1", invalid])
    monkeypatch.setattr(charts, "INPUT_CSV", path)
    records = charts.build_dataset()["salaryExperience"]["records"]
    expected = [("Global", 40, 29500), ("United States", 40, 29500)]
    assert [(r["country"], r["n"], r["median"]) for r in records] == (
        expected if size == 40 else []
    )


def test_numeric_inputs():
    assert charts.parse_years("More than 50 years") == 50
    assert charts.parse_years("Less than 1 year") == 0.5
    assert charts.parse_float("0") == 0
    assert charts.parse_float("") is None


def test_repeatable_export(combined, tmp_path, monkeypatch):
    output = tmp_path / "output.js"
    monkeypatch.setattr(charts, "OUTPUT_JS", output)
    charts.main()
    first = output.read_bytes()
    assert b"generatedAtUtc" not in first
    charts.main()
    assert output.read_bytes() == first


def test_unresolved_source(tmp_path, monkeypatch):
    folder = tmp_path / "stack-overflow-developer-survey-2020"
    folder.mkdir()
    (folder / "survey_results_public.csv").write_text(
        "version https://git-lfs.github.com/spec/v1\n"
    )
    monkeypatch.setattr(merge, "DATA_DIR", tmp_path)
    with pytest.raises(ValueError, match="git lfs pull"):
        merge.main()
    assert not (tmp_path / "survey_results_public_combined.csv").exists()
