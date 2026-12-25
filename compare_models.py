"""Forecast Avatar: Fire and Ash with every model from the comparison.

Run after the model notebook:  python compare_models.py
Each model learns from the same 5,478 films with the settings used in the notebook's
comparison. The EBM is the saved, tuned one. Writes docs/data/compare.js.
"""
import contextlib
import io
import json
import logging
import warnings

import catboost as cb
import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.neighbors import KNeighborsRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
import torch
from tabpfn import TabPFNRegressor
from tabpfn.architectures.base.attention.full_attention import MultiHeadAttention

import build_dashboard as site

SEED = 42
KEEP = 0.75  # share of the Way of Water ratio used in the forecast
SIZES = [3800, 4000, 4100]
TARGET = "revenue_first_week_raw_movie"


whole_attention = MultiHeadAttention.compute_attention_heads


def attention_in_parts(*args, **kwargs):
    """TabPFN's CPU attention, two table columns at a time: same numbers, a fraction of the memory."""
    tensors = [a for a in (*args, *kwargs.values()) if torch.is_tensor(a)]
    cut = lambda a, i: a[i:i + 2] if torch.is_tensor(a) and a.dim() else a
    return torch.cat([whole_attention(*(cut(a, i) for a in args), **{k: cut(a, i) for k, a in kwargs.items()})
                      for i in range(0, len(tensors[0]), 2)])


def training_table(source):
    """Run the notebook's own cleaning and feature cells, in order, without training."""
    env = {"pd": pd, "np": np, "logging": logging, "logger": logging.getLogger("notebook"), "display": lambda *a: None}
    env["raw_df"] = pd.read_csv(site.SRC / "avatar_prediction_dataset.csv", low_memory=False)
    start = next(i for i, s in enumerate(source) if s.startswith("# 3.1 Convert"))
    end = next(i for i, s in enumerate(source) if s.startswith("# 5.7 Remove Avatar 2"))
    wanted = ("# 3.1", "# 3.2", "# 3.5", "# 5.")
    with contextlib.redirect_stdout(io.StringIO()):
        for cell in source[start:end + 1]:
            if cell.startswith(wanted) and not cell.startswith("# 5. "):
                exec(cell, env)
    return env["df"], env["avatar_2_df"]


def recency(df, half_life):
    dates = pd.to_datetime({"year": df.year_date, "month": df.month_date, "day": 1}) + pd.to_timedelta(df.day_of_month_date - 1, "D")
    months = (dates.max() - dates).dt.days / 30.4375
    return dates, 0.5 ** (months / half_life)


def suite():
    """Model and the name of its sample-weight argument, if it takes one."""
    scaled = lambda m: make_pipeline(StandardScaler(), m)
    return {
        "Ridge": (make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), Ridge()), "ridge__sample_weight"),
        "Random Forest": (RandomForestRegressor(random_state=SEED, n_jobs=4), "sample_weight"),
        "LightGBM": (lgb.LGBMRegressor(random_state=SEED, n_jobs=4, verbosity=-1), "sample_weight"),
        "XGBoost": (xgb.XGBRegressor(random_state=SEED, n_jobs=4, tree_method="hist", verbosity=0), "sample_weight"),
        "CatBoost": (cb.CatBoostRegressor(random_seed=SEED, verbose=0, allow_writing_files=False, thread_count=4), "sample_weight"),
        "KNN": (scaled(KNeighborsRegressor()), None),
        "SVR": (scaled(SVR()), "svr__sample_weight"),
        "MLP": (scaled(MLPRegressor(random_state=SEED)), None),
        "TabPFN": (TabPFNRegressor(device="cpu", ignore_pretraining_limits=True), None),
    }


def main():
    warnings.filterwarnings("ignore")
    MultiHeadAttention.compute_attention_heads = staticmethod(attention_in_parts)
    source, output = site.notebook()
    artifact = joblib.load(site.SRC / "final_ebm_avatar" / "ebm_final.joblib")
    features = artifact["feature_names"]
    df, way_of_water = training_table(source)
    dates, weight = recency(df, artifact["metadata"]["time_decay_half_life_months"])
    order = dates.sort_values().index  # the notebook trains in release order
    X, y, weight = df.loc[order, features], np.log1p(df.loc[order, TARGET]), weight.loc[order].to_numpy()
    assert len(X) == artifact["metadata"]["n_samples"], len(X)

    row = site.avatar_inputs(source, features)
    ask = pd.concat([way_of_water[features], pd.DataFrame([{**row, "opening_theater_count_movie": s} for s in SIZES])[features]]).astype(float)
    dollars = {"EBM": np.expm1(artifact["model"].predict(ask))}
    saved = json.loads((site.SRC / "final_ebm_avatar" / "avatar3_prediction.json").read_text())["scenarios"]
    assert np.allclose(dollars["EBM"][1:], [s["baseline_dollars"] for s in saved], rtol=0.005)

    for name, (model, weight_arg) in suite().items():
        model.fit(X, y, **({weight_arg: weight} if weight_arg else {}))
        dollars[name] = np.expm1(np.asarray(model.predict(ask), float))
        print(f"{name}: {dollars[name][1] / 1e6:,.1f}M before the correction", flush=True)

    weights = site.leaderboards(output)["weights"]
    dollars["Ensemble"] = sum(w * dollars[n] for n, w in weights.items()) / sum(weights.values())

    actual = float(way_of_water[TARGET].iloc[0])
    models = {n: {"wayOfWater": round(float(p[0])), "ratio": round(actual / float(p[0]), 4), "base": [round(float(v)) for v in p[1:]]}
              for n, p in dollars.items()}
    site.write("compare.js", "COMPARE", {"sizes": SIZES, "keep": KEEP, "models": models})


if __name__ == "__main__":
    main()
