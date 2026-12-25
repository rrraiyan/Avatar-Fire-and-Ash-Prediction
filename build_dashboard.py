"""Export the project's saved results to docs/data/ for the dashboard.

Run after the model notebook:  python build_dashboard.py
Reads the dataset, the notebook's saved outputs and final_ebm_avatar/. Trains nothing.
"""
import ast
import json
import re
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).parent
SRC = ROOT / "Avatar Fire & Ash Prediction Model"
OUT = ROOT / "docs" / "data"

# Box Office Mojo, 19-25 December 2025
ACTUAL = {"dollars": 153_827_123, "theaters": 3800}

def write(name, var, obj):
    text = json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    (OUT / name).write_text(f"window.{var}={text};\n", encoding="utf-8")
    print(f"{name}: {len(text) / 1024:,.0f} KB")


def notebook():
    cells = json.loads((SRC / "Avatar_3_Prediction_Model.ipynb").read_text(encoding="utf-8"))["cells"]
    source = ["".join(c["source"]) for c in cells]
    output = ["".join("".join(o.get("text", [])) for o in c.get("outputs", [])) for c in cells]
    return source, output


def find(texts, marker):
    hits = [t for t in texts if marker in t]
    if not hits:
        raise SystemExit(f"Notebook output not found: {marker!r}")
    return hits[0]


NAMES = ["LightGBM", "TabPFN", "Random Forest", "XGBoost", "CatBoost", "EBM", "KNN", "SVR", "Ridge", "Dummy (Mean)", "MLP"]


def table(text, columns):
    """Rows of a printed leaderboard: {model: {column: dollars}}."""
    rows = {}
    for line in text.splitlines():
        for name in NAMES + ["Optimized Ensemble"]:
            m = re.match(rf"\s*{re.escape(name)}\s+(\$.*)", line)
            if m and name not in rows:
                values = [int(v.replace(",", "")) for v in re.findall(r"\$(-?[\d,]+)", m[1])]
                rows[name] = {c: values[i] for c, i in columns.items()}
    return rows


def number(text, pattern):
    return int(re.search(pattern, text)[1].replace(",", ""))


def leaderboards(output):
    first = find(output, "FINAL LEADERBOARD (RMSE in $)")
    walk = find(output, "LEADERBOARD (sorted by RMSE_sel_40_60")
    late = find(output, "HOLDOUT LEADERBOARD (sorted by wRMSE_holdout")

    era = table(first.split("FINAL LEADERBOARD")[1], {"rmse": 0, "mae": 1})
    era["Ensemble"] = era.pop("Optimized Ensemble")
    cv = table(walk.split("LEADERBOARD (sorted")[1], {"rmse": 0, "mae": 3})
    cv["Ensemble"] = {
        "rmse": number(walk, r"RMSE_sel_40_60 : \$([\d,]+)"),
        "mae": number(walk, r"MAE_all\s+: \$([\d,]+)"),
    }
    recent = table(late.split("HOLDOUT LEADERBOARD")[1], {"rmse": 1, "mae": 3})
    # The notebook prints the ensemble's RMSE for this window, not its MAE
    recent["Ensemble"] = {"rmse": number(late, r"\| RMSE_holdout: \$([\d,]+)"), "mae": None}

    folds = [
        {"year": int(y), "train": int(t.replace(",", "")), "val": int(v.replace(",", ""))}
        for y, t, v in re.findall(r"val=(\d{4}) \| train=([\d,]+) rows \| val=([\d,]+) rows", walk)
    ]
    weights = {n.strip(): float(w) for n, w in re.findall(r"^\s+([A-Za-z ]+?)\s*:\s+([\d.]+)%$", walk, re.M)}
    tuned = find(output, "Best EBM CV RMSE_sel_40_60")
    return {
        "recent": recent, "era": era, "walk": cv, "folds": folds, "weights": weights,
        "films": {"recent": number(late, r"Holdout rows: ([\d,]+)"),
                  "era": number(first, r"Holdout: \(([\d,]+)"),
                  "walk": number(walk, r"CV rows \(2016\.\.2025-09\): ([\d,]+)")},
        "tuned": number(tuned, r"Best EBM CV RMSE_sel_40_60: \$([\d,]+)"),
        "trials": number(tuned, r"trials=(\d+)"),
    }


def avatar_base(source):
    """The film's inputs as typed in the notebook."""
    cell = find(source, "avatar_base = {")
    node = next(n for n in ast.walk(ast.parse(cell)) if isinstance(n, ast.Assign) and n.targets[0].id == "avatar_base")
    return {k.value: eval(compile(ast.Expression(v), "", "eval")) for k, v in zip(node.value.keys, node.value.values)}


def avatar_inputs(source, features):
    """Those inputs turned into a full feature row."""
    base = avatar_base(source)
    row = dict.fromkeys(features, 0.0)
    row.update({k: float(v) for k, v in base.items() if k in row})
    for log_name, raw in {
        "log_budget_raw_movie": "budget_adjusted_movie",
        "log_franchise_avg_prior_opening_weekend_adj_franchise": "franchise_avg_prior_opening_weekend_adj_franchise",
        "log_director_avg_prior_budget_adj_director": "director_avg_prior_budget_adj_director",
        "log_avg_budget_L10_cast": "avg_budget_L10_cast",
        "log_franchise_avg_prior_budget_adj_franchise": "franchise_avg_prior_budget_adj_franchise",
    }.items():
        row[log_name] = float(np.log1p(base[raw]))
    row["opening_theater_count_movie"] = float(ACTUAL["theaters"])
    return row


def facts(films):
    """Plain figures quoted on the page."""
    week, theaters = films.revenue_first_week_raw_movie, films.opening_theater_count_movie
    groups = {
        "major": films.prod_has_major_company_prod == 1,
        "us": films.is_us_film_movie == 1,
        "unrated": films.mpaa_rating_movie.fillna("NR") == "NR",  # the model puts blanks in the same group
    }
    return {
        "lowest": float(week.min()), "highest": float(week.max()),
        "under_1m": int((week < 1e6).sum()), "over_100m": int((week > 1e8).sum()),
        "theaters": {k: [float(theaters[g].median()), float(theaters[~g].median())] for k, g in groups.items()},
    }


EXAMPLE = ["budget_adjusted_movie", "runtime_minutes_movie", "franchise_prior_movies_count_franchise",
           "years_since_last_franchise_film_franchise", "director_prior_franchise_films_director",
           "avg_runtime_L10_director", "total_cast_size_cast", "returning_franchise_actors_cast",
           "prod_num_prior_films_lead_prod"]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source, output = notebook()
    artifact = joblib.load(SRC / "final_ebm_avatar" / "ebm_final.joblib")
    model, features = artifact["model"], artifact["feature_names"]
    meta = json.loads((SRC / "final_ebm_avatar" / "model_metadata.json").read_text())
    forecast = json.loads((SRC / "final_ebm_avatar" / "avatar3_prediction.json").read_text())
    uplift = json.loads((SRC / "final_ebm_avatar" / "avatar2_uplift.json").read_text())

    df = pd.read_csv(SRC / "avatar_prediction_dataset.csv", low_memory=False)
    way_of_water = df.title_movie.str.contains("Avatar.*Way.*Water", case=False, na=False)
    used = ((df.budget_adjusted_movie > 10_000) & (df.revenue_first_week_adjusted_movie > 10_000)
            & (df.total_cast_size_cast > 0) & ~way_of_water)
    assert used.sum() == meta["n_samples"], (used.sum(), meta["n_samples"])

    importance = sorted(zip(model.term_names_, map(float, model.term_importances())), key=lambda t: -t[1])
    write("results.js", "RESULTS", {
        "actual": ACTUAL, "forecast": forecast, "uplift": uplift, "meta": meta,
        "boards": leaderboards(output),
        "importance": importance[:14], "terms": len(importance),
        "mains": sum(len(t) == 1 for t in model.term_features_),
        "data": {"films": len(df), "used": int(used.sum()), "columns": df.shape[1]},
        "facts": facts(df[used]),
        "example": {k: avatar_base(source)[k] for k in EXAMPLE},
    })

    # The saved model must reproduce the notebook's own forecasts
    row = avatar_inputs(source, features)
    for s in forecast["scenarios"]:
        x = pd.DataFrame([{**row, "opening_theater_count_movie": s["theater_count"]}])[features]
        got = float(np.expm1(model.predict(x))[0])
        assert abs(got / s["baseline_dollars"] - 1) < 0.005, (s, got)


if __name__ == "__main__":
    main()
