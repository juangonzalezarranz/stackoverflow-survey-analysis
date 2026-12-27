"""Build the static dashboard dataset from harmonized survey responses."""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

csv.field_size_limit(10**9)

ROOT = Path(__file__).resolve().parents[1]
INPUT_CSV = ROOT / "data" / "survey_results_public_combined.csv"
OUTPUT_JS = ROOT / "visualization-data.js"

LANGUAGES = [
    "JavaScript",
    "Python",
    "SQL",
    "TypeScript",
    "Java",
    "C#",
    "C++",
    "Go",
]

DATABASES = [
    "MySQL",
    "PostgreSQL",
    "SQLite",
    "Microsoft SQL Server",
    "MongoDB",
    "Redis",
]

FRAMEWORKS = [
    "React",
    "Angular",
    "Vue.js",
    "jQuery",
    "Express",
    "ASP.NET Core",
    "Django",
    "Flask",
    "Next.js",
]

FRAMEWORK_ALIASES = {
    "React.js": "React",
    "React": "React",
    "ASP.NET CORE": "ASP.NET Core",
    "ASP.NET Core": "ASP.NET Core",
}

REMOTE_MAP = {
    "Fully remote": "Remote",
    "Remote": "Remote",
    "Full in-person": "In-person",
    "In-person": "In-person",
}

AI_SENTIMENT_MAP = {
    "Very favorable": "Very favorable",
    "Favorable": "Favorable",
    "Indifferent": "Indifferent",
    "Unfavorable": "Unfavorable",
    "Very unfavorable": "Very unfavorable",
    "Unsure": "Unsure",
}

COUNTRY_ALIASES = {
    "United States of America": "United States",
    "United Kingdom of Great Britain and Northern Ireland": "United Kingdom",
}

EXPERIENCE_BANDS = [
    ("0-2 years", 0, 2),
    ("3-5 years", 3, 5),
    ("6-9 years", 6, 9),
    ("10-14 years", 10, 14),
    ("15+ years", 15, 200),
]

AGE_BANDS = [
    ("Under 18", 0, 17),
    ("18-24", 18, 24),
    ("25-34", 25, 34),
    ("35-44", 35, 44),
    ("45-54", 45, 54),
    ("55-64", 55, 64),
    ("65+", 65, 120),
]

AGE_TEXT_MAP = {
    "Under 18 years old": "Under 18",
    "18-24 years old": "18-24",
    "25-34 years old": "25-34",
    "35-44 years old": "35-44",
    "45-54 years old": "45-54",
    "55-64 years old": "55-64",
    "65 years or older": "65+",
}


def parse_float(text: str | None) -> float | None:
    """Parse a number or return None for invalid input."""
    if text is None:
        return None
    value = text.strip().replace(",", "")
    if not value:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def parse_years(raw: str | None) -> float | None:
    """Convert survey experience labels to years."""
    if raw is None:
        return None
    value = raw.strip()
    if not value:
        return None
    if value == "Less than 1 year":
        return 0.5
    if value == "More than 50 years":
        return 50
    try:
        return float(value)
    except ValueError:
        return None


def experience_band(exp_years: float) -> str | None:
    """Find the experience band for a number of years."""
    for label, min_years, max_years in EXPERIENCE_BANDS:
        if min_years <= exp_years <= max_years:
            return label
    return None


def normalize_remote(raw: str | None) -> str | None:
    """Group remote work answers by arrangement."""
    if raw is None:
        return None
    value = raw.strip()
    if not value:
        return None
    if value in REMOTE_MAP:
        return REMOTE_MAP[value]
    if value.startswith(("Hybrid", "Your choice")):
        return "Hybrid"
    return None


def normalize_ai_usage(raw: str | None) -> str | None:
    """Group AI answers by current and planned use."""
    if raw is None:
        return None
    value = raw.strip()
    if not value:
        return None
    lower = value.lower()
    if lower.startswith("yes"):
        return "Uses AI"
    if "don't plan" in lower:
        return "No plans to use AI"
    if "plan to soon" in lower:
        return "Plans to use AI"
    return None


def normalize_country(raw: str | None) -> str:
    """Normalize country names."""
    value = (raw or "").strip() or "Country unspecified"
    return COUNTRY_ALIASES.get(value, value)


def normalize_framework_token(raw: str) -> str:
    """Merge equivalent framework names."""
    value = raw.strip()
    return FRAMEWORK_ALIASES.get(value, value)


def normalize_age(raw: str | None) -> str | None:
    """Map numeric ages and survey labels to age bands."""
    value = (raw or "").strip()
    if not value or value == "Prefer not to say":
        return None
    if value in AGE_TEXT_MAP:
        return AGE_TEXT_MAP[value]
    try:
        age = float(value)
    except ValueError:
        return None
    for label, min_age, max_age in AGE_BANDS:
        if min_age <= age <= max_age:
            return label
    return None


def quantile(sorted_values: list[float], q: float) -> float:
    """Interpolate a quantile from sorted values."""
    if not sorted_values:
        raise ValueError("No values available")
    if len(sorted_values) == 1:
        return sorted_values[0]
    pos = (len(sorted_values) - 1) * q
    low = int(pos)
    high = min(low + 1, len(sorted_values) - 1)
    frac = pos - low
    return sorted_values[low] * (1 - frac) + sorted_values[high] * frac


def build_dataset() -> dict:
    """Aggregate survey responses for the dashboard."""
    years_seen: set[int] = set()

    tech_specs = {
        "Languages": {
            "column": "LanguageHaveWorkedWith",
            "items": LANGUAGES,
            "counts": {item: Counter() for item in LANGUAGES},
            "base": Counter(),
        },
        "Databases": {
            "column": "DatabaseHaveWorkedWith",
            "items": DATABASES,
            "counts": {item: Counter() for item in DATABASES},
            "base": Counter(),
        },
        "Frameworks": {
            "column": "WebframeHaveWorkedWith",
            "items": FRAMEWORKS,
            "counts": {item: Counter() for item in FRAMEWORKS},
            "base": Counter(),
            "normalizer": normalize_framework_token,
        },
    }

    remote_counts: dict[int, Counter] = defaultdict(Counter)
    remote_base: Counter = Counter()

    ai_usage_counts: dict[int, Counter] = defaultdict(Counter)
    ai_usage_base: Counter = Counter()
    ai_sentiment_counts: dict[int, Counter] = defaultdict(Counter)
    ai_sentiment_base: Counter = Counter()

    career_age_counts: dict[int, Counter] = defaultdict(Counter)
    career_age_base: Counter = Counter()
    career_exp_counts: dict[int, Counter] = defaultdict(Counter)
    career_exp_base: Counter = Counter()

    ai_experience_counts: dict[int, Counter] = defaultdict(Counter)
    ai_experience_base: dict[int, Counter] = defaultdict(Counter)

    salary_values: dict[str, dict[int, dict[str, list[float]]]] = defaultdict(
        lambda: defaultdict(lambda: defaultdict(list))
    )
    salary_country_counts: Counter = Counter()

    with INPUT_CSV.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if "SurveyYear" not in (reader.fieldnames or []):
            raise ValueError(
                "Missing SurveyYear. Run git lfs pull and merge_surveys.py first."
            )
        for row in reader:
            year = int(row["SurveyYear"])
            years_seen.add(year)

            for family, spec in tech_specs.items():
                raw = row.get(spec["column"], "")
                if not raw:
                    continue
                spec["base"][year] += 1
                raw_tokens = [
                    token.strip() for token in raw.split(";") if token.strip()
                ]
                normalizer = spec.get("normalizer")
                parts = (
                    {normalizer(token) for token in raw_tokens}
                    if normalizer
                    else set(raw_tokens)
                )
                for item in spec["items"]:
                    if item in parts:
                        spec["counts"][item][year] += 1

            age_band = normalize_age(row.get("Age"))
            if age_band:
                career_age_counts[year][age_band] += 1
                career_age_base[year] += 1

            remote = normalize_remote(row.get("RemoteWork"))
            if remote:
                remote_counts[year][remote] += 1
                remote_base[year] += 1

            ai_usage = normalize_ai_usage(row.get("AISelect"))
            if ai_usage:
                ai_usage_counts[year][ai_usage] += 1
                ai_usage_base[year] += 1

            ai_sent = AI_SENTIMENT_MAP.get((row.get("AISent") or "").strip())
            if ai_sent:
                ai_sentiment_counts[year][ai_sent] += 1
                ai_sentiment_base[year] += 1

            exp = parse_years(row.get("YearsCodePro"))
            if exp is None and year == 2025:
                exp = parse_years(row.get("YearsCode"))
            band = experience_band(exp) if exp is not None else None
            if band:
                career_exp_counts[year][band] += 1
                career_exp_base[year] += 1
                if year >= 2023 and ai_usage:
                    ai_experience_base[year][band] += 1
                    if ai_usage == "Uses AI":
                        ai_experience_counts[year][band] += 1

            salary = parse_float(row.get("ConvertedCompYearly")) or parse_float(
                row.get("ConvertedComp")
            )
            if salary is None or salary < 1000 or salary > 1_000_000:
                continue
            if band is None:
                continue

            country = normalize_country(row.get("Country"))
            salary_values["Global"][year][band].append(salary)
            salary_values[country][year][band].append(salary)
            salary_country_counts[country] += 1

    years = sorted(years_seen)

    tech_records = []
    for family, spec in tech_specs.items():
        for item in spec["items"]:
            for year in years:
                base = spec["base"][year]
                count = spec["counts"][item][year]
                share = (count / base) if base else 0.0
                tech_records.append(
                    {
                        "family": family,
                        "technology": item,
                        "year": year,
                        "count": count,
                        "base": base,
                        "share": share,
                    }
                )

    remote_records = []
    for year in sorted(remote_counts):
        base = remote_base[year]
        for mode in ["Remote", "Hybrid", "In-person"]:
            count = remote_counts[year][mode]
            remote_records.append(
                {
                    "year": year,
                    "mode": mode,
                    "count": count,
                    "base": base,
                    "share": (count / base) if base else 0.0,
                }
            )

    ai_usage_records = []
    for year in sorted(ai_usage_counts):
        base = ai_usage_base[year]
        for status in [
            "Uses AI",
            "Plans to use AI",
            "No plans to use AI",
        ]:
            count = ai_usage_counts[year][status]
            ai_usage_records.append(
                {
                    "year": year,
                    "status": status,
                    "count": count,
                    "base": base,
                    "share": (count / base) if base else 0.0,
                }
            )

    ai_sentiment_order = [
        "Very favorable",
        "Favorable",
        "Indifferent",
        "Unfavorable",
        "Very unfavorable",
        "Unsure",
    ]
    ai_sentiment_records = []
    for year in sorted(ai_sentiment_counts):
        base = ai_sentiment_base[year]
        for sentiment in ai_sentiment_order:
            count = ai_sentiment_counts[year][sentiment]
            ai_sentiment_records.append(
                {
                    "year": year,
                    "sentiment": sentiment,
                    "count": count,
                    "base": base,
                    "share": (count / base) if base else 0.0,
                }
            )

    selected_countries = [
        country
        for country, _ in salary_country_counts.most_common(8)
        if country != "Country unspecified"
    ]
    salary_country_options = ["Global", *selected_countries]

    salary_records = []
    for country in salary_country_options:
        for year in sorted(salary_values[country]):
            for band, _, _ in EXPERIENCE_BANDS:
                values = salary_values[country][year].get(band, [])
                if len(values) < 40:
                    continue
                values_sorted = sorted(values)
                salary_records.append(
                    {
                        "country": country,
                        "year": year,
                        "experienceBand": band,
                        "n": len(values_sorted),
                        "median": median(values_sorted),
                        "p25": quantile(values_sorted, 0.25),
                        "p75": quantile(values_sorted, 0.75),
                    }
                )

    career_records = []
    age_labels = [item[0] for item in AGE_BANDS]
    experience_labels = [item[0] for item in EXPERIENCE_BANDS]
    for year in years:
        age_base = career_age_base[year]
        for band in age_labels:
            count = career_age_counts[year][band]
            career_records.append(
                {
                    "metric": "Age",
                    "year": year,
                    "band": band,
                    "count": count,
                    "base": age_base,
                    "share": (count / age_base) if age_base else 0.0,
                }
            )
        exp_base = career_exp_base[year]
        for band in experience_labels:
            count = career_exp_counts[year][band]
            career_records.append(
                {
                    "metric": "Professional experience",
                    "year": year,
                    "band": band,
                    "count": count,
                    "base": exp_base,
                    "share": (count / exp_base) if exp_base else 0.0,
                }
            )

    ai_experience_records = []
    for year in sorted(ai_experience_base):
        for band in experience_labels:
            base = ai_experience_base[year][band]
            count = ai_experience_counts[year][band]
            ai_experience_records.append(
                {
                    "year": year,
                    "experienceBand": band,
                    "count": count,
                    "base": base,
                    "share": (count / base) if base else 0.0,
                }
            )

    def find_share(records: list[dict], filters: dict) -> float:
        for item in records:
            if all(item.get(key) == value for key, value in filters.items()):
                return item["share"]
        return 0.0

    insights = {
        "pythonRisePctPoints": round(
            (
                find_share(
                    tech_records,
                    {"family": "Languages", "technology": "Python", "year": 2025},
                )
                - find_share(
                    tech_records,
                    {"family": "Languages", "technology": "Python", "year": 2020},
                )
            )
            * 100,
            1,
        ),
        "postgresVsMySql2025": round(
            (
                find_share(
                    tech_records,
                    {
                        "family": "Databases",
                        "technology": "PostgreSQL",
                        "year": 2025,
                    },
                )
                - find_share(
                    tech_records,
                    {"family": "Databases", "technology": "MySQL", "year": 2025},
                )
            )
            * 100,
            1,
        ),
        "remoteShare2025": round(
            find_share(remote_records, {"year": 2025, "mode": "Remote"}) * 100, 1
        ),
        "aiUsageShare2025": round(
            find_share(ai_usage_records, {"year": 2025, "status": "Uses AI"}) * 100, 1
        ),
    }

    return {
        "meta": {
            "sourceFile": INPUT_CSV.name,
            "years": years,
            "salaryNotes": "In 2025, YearsCode substitutes for the unavailable YearsCodePro.",
        },
        "tech": {
            "families": [
                {"name": "Languages", "technologies": LANGUAGES},
                {"name": "Databases", "technologies": DATABASES},
                {"name": "Frameworks", "technologies": FRAMEWORKS},
            ],
            "records": tech_records,
        },
        "career": {
            "metrics": ["Age", "Professional experience"],
            "ageBands": age_labels,
            "experienceBands": experience_labels,
            "records": career_records,
        },
        "remote": remote_records,
        "aiUsage": ai_usage_records,
        "aiSentiment": ai_sentiment_records,
        "aiExperience": ai_experience_records,
        "salaryExperience": {
            "countries": salary_country_options,
            "experienceBands": experience_labels,
            "records": salary_records,
        },
        "insights": insights,
    }


def main() -> None:
    """Write the aggregate JavaScript file."""
    dataset = build_dataset()
    payload = json.dumps(dataset, ensure_ascii=False, separators=(",", ":"))
    OUTPUT_JS.write_text(
        f"window.SURVEY_VIZ_DATA = {payload};\n",
        encoding="utf-8",
    )
    print(f"Generated {OUTPUT_JS}")


if __name__ == "__main__":
    main()
