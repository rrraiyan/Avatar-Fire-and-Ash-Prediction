# Avatar: Fire and Ash first-week box office forecast

A Jupyter project that forecast the first-week (first 7 days) US domestic gross of *Avatar: Fire and Ash* before its 19 December 2025 release. It trains an Explainable Boosting Machine (EBM) on 5,478 earlier films and then corrects the result with a franchise uplift measured on *Avatar: The Way of Water*.

[![CI](https://github.com/rrraiyan/Avatar-Fire-and-Ash-Prediction/actions/workflows/ci.yml/badge.svg)](https://github.com/rrraiyan/Avatar-Fire-and-Ash-Prediction/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

[![The interactive dashboard: the forecast of $181.7M beside the $153.8M the film made, and the model picker comparing ten models and an ensemble](docs/dashboard-preview.png)](https://rrraiyan.github.io/Avatar-Fire-and-Ash-Prediction/)

**[Explore the interactive dashboard](https://rrraiyan.github.io/Avatar-Fire-and-Ash-Prediction/)** to see my forecast next to the film's actual first week, then swap in any of ten models or an ensemble and watch the prediction change. The site runs in your browser and walks you through the dataset engineering and design decisions behind the forecast.

## Forecast vs actual

| | First-week US domestic gross |
| :--- | ---: |
| Forecast (3,800 theaters) | $181,669,786 |
| Actual, 19-25 Dec 2025, 3,800 theaters ([Box Office Mojo](https://www.boxofficemojo.com/weekly/2025W51/)) | $153,827,123 |
| Difference | +$27,842,663 (18.1% high) |

The actual figure includes the 18 December previews, which are counted in the opening Friday. Because the theater count was not known in advance, the notebook ran several theater-count scenarios; the one above matches the count the film opened on. The notebook's pre-release base case assumed 4,000 theaters and forecast $213,949,092, 39.1% above the actual.

Without the uplift step, the EBM on its own predicted $102,929,512 (33.1% low). Multiplying by the full *Way of Water* ratio of 2.3533 would have given $242.2M (57.5% high). The notebook kept 75% of that ratio, which landed at 18.1% high.

## What the project does

- **Dataset.** A builder notebook pulls film data from the TMDB API and box office figures from Box Office Mojo, and computes point-in-time features (franchise, director, cast, studio and release-date history using only data available before each release). The committed dataset has 12,055 films released 2000-2025; 5,478 remain after filtering and are used for training.
- **Model comparison.** 11 regression models (from a mean baseline and Ridge up to LightGBM, CatBoost, XGBoost, TabPFN and EBM) were scored two ways: blocked walk-forward cross-validation from 2016 to September 2025, and a holdout of the 76 most recent films (July-December 2025). A Caruana hill-climbing ensemble was also tested.
- **Why EBM.** It had the lowest error on the holdout, the window closest to the release, and it is interpretable: each feature's contribution can be plotted. In walk-forward cross-validation it ranked sixth, behind LightGBM.
- **Era weighting.** Training rows are weighted by recency with a 72-month half-life, and model selection weights post-2023 errors at 60%, so post-pandemic films count more.
- **Franchise gap.** *The Way of Water* was held out of training. The model predicted $84,001,087 for its first week against an actual $197,681,686, a ratio of 2.3533.
- **Damped uplift.** The forecast applies 75% of that ratio (about 1.765x). The reasoning: the ratio comes from one film, and *The Way of Water* followed a 13-year gap while *Fire and Ash* followed a 3-year one.

| Model | Holdout RMSE (76 films, Jul-Dec 2025) | Walk-forward CV RMSE (2016 to Sep 2025, era-weighted) |
| :--- | ---: | ---: |
| EBM | $17,805,579 | $27,190,358 |
| Ridge | $17,943,915 | $34,976,803 |
| LightGBM | $22,270,884 | $23,946,869 |
| Caruana ensemble | $20,682,349 | $22,956,573 |
| Dummy (mean) | $39,000,195 | $42,556,985 |

These scores come from the committed notebook outputs (cells 40 and 41), before Optuna tuning. The final EBM was then tuned with Optuna and refit on all 5,478 films; its settings are in `final_ebm_avatar/model_metadata.json`.

## Quickstart

You need Python 3.12. The model notebook needs no API key, because the dataset is committed.

Windows (PowerShell):

```powershell
git clone https://github.com/rrraiyan/Avatar-Fire-and-Ash-Prediction.git
cd Avatar-Fire-and-Ash-Prediction
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
cd "Avatar Fire & Ash Prediction Model"
jupyter notebook Avatar_3_Prediction_Model.ipynb
```

`py` is the Python launcher that comes with the [python.org installer](https://www.python.org/downloads/windows/). If PowerShell says `py` is not recognized, install Python 3.12 from there, or replace `py -3.12` with the full path to your Python 3.12 `python.exe`.

If PowerShell blocks `Activate.ps1`, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first.

macOS / Linux:

```bash
# macOS only: LightGBM needs the OpenMP library from Homebrew (skip this line on Linux)
brew install libomp
git clone https://github.com/rrraiyan/Avatar-Fire-and-Ash-Prediction.git
cd Avatar-Fire-and-Ash-Prediction
python3.12 -m venv .venv
source .venv/bin/activate
# Linux only: install the CPU build of PyTorch first (skip this line on macOS)
pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
cd "Avatar Fire & Ash Prediction Model"
jupyter notebook Avatar_3_Prediction_Model.ipynb
```

Start Jupyter from inside `Avatar Fire & Ash Prediction Model/`, because the notebook reads `avatar_prediction_dataset.csv` from the working directory, then run all cells. A full run includes cross-validation and Optuna tuning, so it can take a while on a CPU. TabPFN on a CPU needs several GB of free memory; if it runs out, those cells log the error and continue without TabPFN. A run overwrites the files in `final_ebm_avatar/` and writes `modeling_avatar_final_dataset.csv`; `git checkout -- .` restores the committed files.

### Quick check

The long cells (35, 40, 41, 43, 44 and 45) are tagged `slow`. This skips them, trains the final EBM with the tuned settings and writes the forecast, in under a minute to about three minutes, depending on the machine. The first command deletes the saved results, so the check reads the files this run writes, not the committed ones (the CI workflow does the same).

```bash
cd "Avatar Fire & Ash Prediction Model"
rm -f final_ebm_avatar/*.json final_ebm_avatar/ebm_final.joblib    # PowerShell: Remove-Item final_ebm_avatar\*.json, final_ebm_avatar\ebm_final.joblib
jupyter nbconvert --to notebook --execute --TagRemovePreprocessor.enabled=True --TagRemovePreprocessor.remove_cell_tags=slow --ExecutePreprocessor.kernel_name=python3 --ExecutePreprocessor.timeout=900 --output-dir ../_ci Avatar_3_Prediction_Model.ipynb
python -c "import json; print([s['final_dollars'] for s in json.load(open('final_ebm_avatar/avatar3_prediction.json'))['scenarios'] if s['theater_count'] == 3800])"
```

It should print `[181669786.06...]`. `git checkout -- final_ebm_avatar` puts the committed files back afterwards. On Windows the run can print `KeyError` messages about temporary folders; they do not affect the result. On Apple Silicon Macs the forecasts come out 0.3% to 0.4% higher ($182.2M instead of $181.7M at 3,800 theaters); Windows and Linux match the saved values to the cent. The CI workflow in `.github/workflows/ci.yml` runs the same steps on Linux, Windows and macOS.

## Project structure

```
Avatar_3_Prediction_Dataset_Builder.ipynb    builds the dataset (optional, needs a TMDB API key)
Avatar Fire & Ash Prediction Model/
    Avatar_3_Prediction_Model.ipynb          EDA, model comparison, tuning, forecast
    avatar_prediction_dataset.csv            12,055 films released 2000-2025 (builder output)
    final_ebm_avatar/                        saved EBM, metadata, uplift ratio and forecast
docs/                                        interactive dashboard, served by GitHub Pages
    index.html                               open in a browser to view the dashboard locally
    data/                                    forecasts and test scores the dashboard reads
build_dashboard.py                           exports the notebook's results to docs/data/
compare_models.py                            forecasts Avatar with every model, for the model picker
requirements.txt
```

To refresh the dashboard, run all cells of the model notebook and save it, then run these from the repository root:

```bash
python build_dashboard.py
python compare_models.py
```

The builder notebook is only needed to refresh the data. It reads a TMDB API key from the `TMDB_API_KEY` environment variable and also needs `requests`, `beautifulsoup4`, `cloudscraper`, `pandas-datareader` and `holidays`, which are not in `requirements.txt`.

## Limitations

- The uplift rests on a single film, and the 0.75 damping factor is a judgment call rather than a fitted value.
- Theater count is an input the forecaster has to guess; across the notebook's 3,800 to 4,100 theater scenarios the forecast moves by about $52M.
- Movie metadata comes from TMDB and box office figures from Box Office Mojo; both have their own terms of use.

<details>
<summary>Feature dictionary</summary>

All features are point-in-time: director history, cast averages and franchise statistics use only data available before each film's release date, to prevent leakage.

#### 1. Movie metadata (`_movie`)

Core attributes and competitive context for the film.

| Feature | Description |
| :--- | :--- |
| `title_movie` | Official title of the film. |
| `original_language_movie` | Original language code (e.g. `en`, `es`). |
| `genres_movie` | Pipe-separated genres. |
| `genre_count_movie` | Number of genres. |
| `production_countries_movie` | Pipe-separated production countries. |
| `country_count_movie` | Number of production countries. |
| `is_us_film_movie` | 1 if the USA is a production country. |
| `mpaa_rating_movie` | US certification (e.g. PG-13, R). |
| `is_based_on_source_movie` | 1 if adapted from a book, comic or true story, based on keyword analysis. |
| `num_competing_movies_movie` | Other major films released within ±3 days. |
| `release_date_movie` | Release date (YYYY-MM-DD). |
| `budget_adjusted_movie` / `budget_raw_movie` | Production budget (inflation-adjusted / nominal). |
| `budget_class_movie` | Budget bucket (mid, high, mega) based on the unadjusted budget. |
| `revenue_opening_weekend_adjusted_movie` / `revenue_opening_weekend_raw_movie` | Opening-weekend gross. |
| `revenue_first_week_adjusted_movie` / `revenue_first_week_raw_movie` | First-week gross (first 7 days). `revenue_first_week_raw_movie` is the target. |
| `opening_theater_count_movie` | Theaters on opening weekend. |
| `runtime_minutes_movie` | Runtime in minutes. |

#### 2. Franchise history (`_franchise`)

Performance of earlier films in the same franchise.

| Feature | Description |
| :--- | :--- |
| `is_franchise_franchise` | 1 if the film belongs to a collection or is a sequel. |
| `is_shared_universe_franchise` | 1 for major cinematic universes (MCU, DCEU, MonsterVerse, etc.). |
| `franchise_prior_movies_count_franchise` | Number of earlier films in the collection. |
| `years_since_last_franchise_film_franchise` | Years since the previous installment. |
| `franchise_avg_prior_first_week_adj_franchise` | Average inflation-adjusted first-week gross of earlier films. |
| `franchise_max_prior_first_week_adj_franchise` | Highest inflation-adjusted first-week gross of an earlier film. |
| `franchise_last_film_first_week_adj_franchise` | Inflation-adjusted first-week gross of the previous film. |
| `franchise_avg_prior_budget_adj_franchise` | Average inflation-adjusted budget of earlier films. |

Similar average, max, last and sum statistics exist for opening-weekend revenue.

#### 3. Director profile (`_director`)

The primary director's record at the time of release.

| Feature | Description |
| :--- | :--- |
| `total_films_before_director` | Feature films directed before this one. |
| `years_active_director` | Years between the director's first film and this one. |
| `years_since_last_film_director` | Years since the director's last release. |
| `avg_runtime_L10_director` | Average runtime of the director's last 10 films. |
| `director_avg_prior_budget_adj_director` | Average inflation-adjusted budget of earlier films. |
| `director_budget_coverage_pct_director` | Share of earlier films with budget data. |
| `director_prior_franchise_films_director` | Earlier films the director made in this franchise. |
| `top_3_genres_director` | The director's 3 most frequent genres. |

#### 4. Cast (`_cast`)

Aggregates over the top 5 billed actors.

| Feature | Description |
| :--- | :--- |
| `total_cast_size_cast` | Number of credited actors. |
| `avg_years_active_cast` | Average career length of the top 5 actors. |
| `avg_films_per_actor_cast` | Average number of earlier credits. |
| `avg_budget_L10_cast` | Average budget of the actors' last 10 films (star-power proxy). |
| `avg_costar_affinity_cast` | How often the top 5 have worked together before. |
| `actors_worked_with_director_cast` | Top 5 actors who have worked with this director before. |
| `total_films_with_director_cast` | Total earlier collaborations between the top 5 and the director. |
| `returning_franchise_actors_cast` | Top 5 actors who appeared in earlier installments. |
| `avg_genre_fit_cast` | How well the actors' usual genres match this film's genres. |
| `vfx_crew_count_cast` | Crew credited under Visual Effects (proxy for spectacle). |

#### 5. Production and studio (`_prod`)

| Feature | Description |
| :--- | :--- |
| `prod_num_companies_prod` | Number of production companies. |
| `lead_company_prod` | Primary production studio (e.g. Warner Bros. Pictures). |
| `prod_has_major_company_prod` | 1 if a Big 5 studio or major mini-major is involved. |
| `prod_is_rebranded_studio_prod` | 1 if studio inheritance logic was applied (e.g. Fox to Disney). |
| `prod_num_prior_films_lead_prod` | Films the lead studio produced before this one. |
| `prod_avg_movies_per_year_prod` | Average yearly output of the companies involved. |
| `prod_director_collab_count_total_prod` | Earlier collaborations between these studios and the director. |
| `prod_prior_films_in_this_franchise_total_prod` | Earlier films in this franchise from these studios. |
| `prod_has_prior_in_genre_prod` | 1 if the studios have produced this genre before. |

#### 6. Release timing (`_date`)

| Feature | Description |
| :--- | :--- |
| `year_date` | Release year. |
| `quarter_date` | Release quarter (1-4). |
| `month_date` | Release month (1-12). |
| `day_of_week_date` | Day of week (0 = Monday, 6 = Sunday). |
| `is_weekend_date` | 1 if released Friday, Saturday or Sunday. |
| `is_summer_season_date` | 1 for May-August releases. |
| `is_holiday_season_date` | 1 for November-December releases. |
| `is_holiday_release_date` | 1 if released within ±7 days of a major US holiday. |
| `is_pandemic_release_date` | 1 for releases in the core COVID period (2020-2022). |

</details>

## License

MIT. See [LICENSE](LICENSE).

## Author

Raiyan Razi Rahman ([@rrraiyan](https://github.com/rrraiyan))
