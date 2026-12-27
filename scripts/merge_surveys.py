"""Combine annual survey responses, schemas and column availability in data/."""

from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


YEAR_DIR_PATTERN = re.compile(r"stack-overflow-developer-survey-(\d{4})$")

# Map legacy columns only when both names occur in the surveys.
CANDIDATE_COLUMN_ALIASES: dict[str, str] = {
    "LanguageWorkedWith": "LanguageHaveWorkedWith",
    "LanguageDesireNextYear": "LanguageWantToWorkWith",
    "DatabaseWorkedWith": "DatabaseHaveWorkedWith",
    "DatabaseDesireNextYear": "DatabaseWantToWorkWith",
    "PlatformWorkedWith": "PlatformHaveWorkedWith",
    "PlatformDesireNextYear": "PlatformWantToWorkWith",
    "WebframeWorkedWith": "WebframeHaveWorkedWith",
    "WebframeDesireNextYear": "WebframeWantToWorkWith",
    "MiscTechWorkedWith": "MiscTechHaveWorkedWith",
    "MiscTechDesireNextYear": "MiscTechWantToWorkWith",
    "NEWCollabToolsWorkedWith": "NEWCollabToolsHaveWorkedWith",
    "NEWCollabToolsDesireNextYear": "NEWCollabToolsWantToWorkWith",
}


def find_survey_directories(base_dir: Path) -> list[tuple[int, Path]]:
    """List annual folders in chronological order."""
    found: list[tuple[int, Path]] = []
    for child in base_dir.iterdir():
        if not child.is_dir():
            continue
        match = YEAR_DIR_PATTERN.match(child.name)
        if match:
            found.append((int(match.group(1)), child))
    return sorted(found, key=lambda x: x[0])


def detect_valid_aliases(surveys: list[tuple[int, Path]]) -> dict[str, str]:
    """Apply aliases only if both names occur in observed survey headers."""
    observed_columns: set[str] = set()
    for _, folder in surveys:
        public_csv = folder / "survey_results_public.csv"
        if not public_csv.exists():
            continue
        header_df = pd.read_csv(public_csv, nrows=0)
        observed_columns.update(header_df.columns)

    valid_aliases: dict[str, str] = {}
    for old_name, new_name in CANDIDATE_COLUMN_ALIASES.items():
        if old_name in observed_columns and new_name in observed_columns:
            valid_aliases[old_name] = new_name

    return valid_aliases


def read_public_results(
    csv_path: Path, year: int, column_aliases: dict[str, str]
) -> pd.DataFrame:
    """Tag each response with its year and fill missing values from legacy columns."""
    df = pd.read_csv(csv_path, dtype="string", low_memory=False)

    for old_name, new_name in column_aliases.items():
        if old_name not in df.columns:
            continue

        if new_name in df.columns:
            df[new_name] = df[new_name].fillna(df[old_name])
        else:
            df[new_name] = df[old_name]

        df = df.drop(columns=[old_name])

    df.insert(0, "SurveyYear", year)
    return df


def normalize_schema(
    schema_path: Path, year: int, column_aliases: dict[str, str]
) -> pd.DataFrame:
    """Normalize annual schema variants to year, variable and question text."""
    schema_df = pd.read_csv(schema_path, dtype="string", low_memory=False)

    if {"Column", "QuestionText"}.issubset(schema_df.columns):
        variable_col = "Column"
        text_col = "QuestionText"
    elif {"qname", "question"}.issubset(schema_df.columns):
        variable_col = "qname"
        text_col = "question"
    else:
        columns = list(schema_df.columns)
        variable_col = columns[0] if columns else "Variable"
        text_col = columns[1] if len(columns) > 1 else columns[0]

    normalized = pd.DataFrame(
        {
            "SurveyYear": year,
            "Variable": schema_df[variable_col],
            "QuestionText": schema_df[text_col],
        }
    )

    normalized["Variable"] = normalized["Variable"].replace(column_aliases)

    normalized = normalized.dropna(subset=["Variable"]).drop_duplicates()
    return normalized


def build_column_presence(public_by_year: dict[int, pd.DataFrame]) -> pd.DataFrame:
    """Record which columns occur in each survey year."""
    years = sorted(public_by_year)
    all_columns = sorted(
        {
            col
            for df in public_by_year.values()
            for col in df.columns
            if col != "SurveyYear"
        }
    )

    presence = pd.DataFrame({"Column": all_columns})
    for year in years:
        year_columns = set(public_by_year[year].columns)
        presence[str(year)] = [
            "yes" if col in year_columns else "no" for col in all_columns
        ]

    return presence


def main() -> None:
    """Write the combined responses, schemas and column availability."""
    base_dir = DATA_DIR
    surveys = find_survey_directories(base_dir)

    if not surveys:
        raise FileNotFoundError("No annual survey directories found under data/")

    for _, folder in surveys:
        path = folder / "survey_results_public.csv"
        with path.open("rb") as stream:
            if stream.readline().startswith(
                b"version https://git-lfs.github.com/spec/"
            ):
                raise ValueError(f"{path} is an LFS pointer. Run git lfs pull first.")
    valid_aliases = detect_valid_aliases(surveys)

    public_frames: list[pd.DataFrame] = []
    schema_frames: list[pd.DataFrame] = []
    public_by_year: dict[int, pd.DataFrame] = {}

    for year, folder in surveys:
        public_csv = folder / "survey_results_public.csv"
        schema_csv = folder / "survey_results_schema.csv"

        public_df = read_public_results(public_csv, year, valid_aliases)
        public_frames.append(public_df)
        public_by_year[year] = public_df

        if schema_csv.exists():
            schema_frames.append(normalize_schema(schema_csv, year, valid_aliases))
        else:
            print(f"[Warning] {year}: missing survey_results_schema.csv.")

    # Keep the union of columns across years.
    combined_public = pd.concat(public_frames, ignore_index=True, sort=False)
    public_output = base_dir / "survey_results_public_combined.csv"
    combined_public.to_csv(public_output, index=False)

    if schema_frames:
        combined_schema = pd.concat(schema_frames, ignore_index=True, sort=False)
        schema_output = base_dir / "survey_results_schema_combined.csv"
        combined_schema.to_csv(schema_output, index=False)

    presence = build_column_presence(public_by_year)
    presence_output = base_dir / "survey_columns_presence_by_year.csv"
    presence.to_csv(presence_output, index=False)

    print(f"Survey years: {sorted(public_by_year)}")
    print(f"Column aliases: {sorted(valid_aliases.items())}")
    print(
        f"Combined {len(combined_public):,} rows and {combined_public.shape[1]} columns in {public_output}"
    )


if __name__ == "__main__":
    main()
