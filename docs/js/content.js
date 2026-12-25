// Wording for the interactive parts. Figures come from data/.
// Model: [name on the page, plain description]
const MODELS = {
  "EBM": ["EBM", "An Explainable Boosting Machine. It learns one curve per input, plus some pairs of inputs, and adds them up, so you can see what went into any forecast."],
  "Ensemble": ["Ensemble", "A weighted mix of LightGBM, Ridge, Random Forest and TabPFN, so their mistakes partly cancel out."],
  "LightGBM": ["LightGBM", "Builds many small decision trees, each correcting the ones before it."],
  "XGBoost": ["XGBoost", "Stacks corrective decision trees, with extra checks that stop it memorizing."],
  "CatBoost": ["CatBoost", "Stacks decision trees, built to avoid learning from its own answers."],
  "Random Forest": ["Random Forest", "Asks many different decision trees and averages their answers."],
  "TabPFN": ["TabPFN", "A neural network trained in advance on many small tables. It reads the film data and predicts straight away."],
  "Ridge": ["Ridge", "Looks for straight-line links between the inputs and the gross, on a percentage scale."],
  "KNN": ["Nearest films", "Known as KNN. Finds the most similar past films and averages what they earned."],
  "SVR": ["SVR", "Support vector regression. Fits a smooth surface through the films and ignores very small misses."],
  "MLP": ["Neural net", "Layers of simple units that learn patterns together. It usually needs far more films than this."],
};

// Test: [name, dates, description]
const TESTS = {
  recent: ["Final holdout", "Jul to Dec 2025", n => `The ${n} most recent films, July 1 to December 3, 2025, hidden from the models while they trained. They are the closest match to Avatar's own release.`],
  era: ["Era holdout", "2023 to 2025", n => `${n} films from after the pandemic. The models trained only on films up to 2022, so this shows how well they handle a changed market.`],
  walk: ["Walk-forward", "2016 to 2025", n => `${n} films, one year at a time. For each year, the models trained only on the films released before it.`],
};
// Error measure: [name, short meaning, chart title]
const METRICS = {
  mae: ["MAE", "average error", "Average error per film (MAE)"],
  rmse: ["RMSE", "penalizes large errors", "Root mean squared error (RMSE)"],
};

const wowSteps = f => [
  { name: "Hold out Avatar 2", big: "The model never saw The Way of Water", lit: [1], calc: `${f.used} films in, 1 held out`,
    text: "I removed the previous Avatar film before training. That left me one Avatar release with a known result to test the model on." },
  { name: "Predict it blind", big: `The model expected The Way of Water to make ${f.guess}`, lit: [0], calc: `${f.guess} predicted`,
    text: "It worked from the budget, cast, director, studio and theater count, the same way it treats any other release." },
  { name: "Measure the uplift", big: `It made ${f.actual}, more than twice the prediction`, lit: [0, 1], calc: `${f.actual} ÷ ${f.guess} = ${f.ratio}`,
    text: "The difference is the Avatar uplift: the audience this franchise draws beyond what budget, cast and theaters explain." },
  { name: "Scale it to 75%", big: "I kept three quarters of the uplift", lit: [0, 1], calc: `${f.ratio.slice(0, -1)} × 75% = ${f.kept}`,
    text: "The Way of Water followed a 13-year wait and Fire and Ash a three-year one, so I expected a smaller surge. I set the 75% before release." },
  { name: "Adjust the forecast", big: `The forecast moved from ${f.alone} to ${f.final}`, lit: [2, 3, 4], calc: `${f.alone} × ${f.kept.slice(0, -1)} = ${f.final}`,
    text: `Without the uplift, the forecast would have been ${f.aloneOff} too low. With it, my forecast was ${f.finalOff} too high.` },
];

const analyzedSteps = f => [
  { count: f.collected, name: "films collected", big: "Every release I could find",
    text: "I built a scraper that collected films released from 2000 to 2025, with box office from Box Office Mojo and film details from TMDB.",
    show: "films", deep: "Six tables (movies, calendar, franchise, director, cast and studio) are joined on the film's ID, one row per film. Money is adjusted for inflation with monthly US CPI data from FRED." },
  { count: f.used, name: "films to learn from", big: "Films with the full picture",
    text: "A model can only learn from a film if the key facts are there. Each one needed a known budget, a first-week gross and a cast list. I also held back The Way of Water to measure the uplift.",
    show: "films", deep: "Budget and first-week gross both had to be above $10,000 in inflation-adjusted dollars, and the cast size above zero." },
  { count: f.inputs, name: "inputs per film", big: "What was known before opening day",
    text: "Each film becomes a row of numbers that describe it on the eve of its release. A director's record, for example, counts only the films they had made by then.",
    show: "inputs", deep: "Opening weekend and every other version of the gross are removed before training, because they give the answer away. Genres and ratings become yes-or-no columns, and budgets go in on a log scale." },
  { count: "10", name: "models compared", big: "Same films, same tests",
    text: "Nobody knows in advance which method suits a dataset. I tested ten, along with a simple average guess they all had to beat, and an ensemble that mixes the ones that help each other.",
    show: "models", deep: `The ensemble uses Caruana hill climbing: it adds models one at a time, with repeats, whenever that lowers the error on unseen films. Final weights: ${f.weights}.` },
  { count: "1", name: "forecast", big: "EBM, plus the Avatar uplift",
    text: `EBM had the smallest miss on the films closest to Avatar's release, and it can show its reasoning. I tuned it, trained it on all ${f.used} films and applied the uplift.`,
    show: "sum", deep: `${f.trials} Optuna trials brought its year-by-year RMSE down from ${f.untuned} to ${f.tuned}. Recent films carry more weight: a film's influence halves every six years.` },
];

const INPUTS = [
  ["The film", "theaters, budget, runtime, rating, genre"], ["Franchise", "earlier films and how they opened"],
  ["Director", "films made, years active, past budgets"], ["Cast and crew", "experience, genre fit, effects crew size"],
  ["Studio", "size, output, record in the genre"], ["Release date", "season, holidays, weekday"],
];

// How I built it. why: problem, choice, result
const decisionSteps = f => [
  { name: "Log-scale target", ask: "How can one model learn from tiny films and blockbusters?", show: "scale", why: [
    `I predicted a film's first seven days in US and Canadian theaters. Those run from about ${f.lowest} to ${f.highest}, so in plain dollars a few blockbusters drown out everything else.`,
    "Train on a log scale, where doubling counts the same for a small film and a huge one, then convert the forecast back to dollars.",
    `All ${f.used} films teach the model something, from the ${f.small} that made under $1M to the ${f.big} that made over $100M.`],
    deep: "The target is the first-week gross in dollars, trained as log1p and converted back with expm1. Every error on this site is measured in dollars." },
  { name: "Time decay", ask: "Should a film from 2000 count as much as a new one?", show: "decay", why: [
    "Moviegoing changed after 2020. Treat every year alike and the model learns an older market. Drop the old films and it loses most of its examples.",
    "Keep every film, and let its weight halve every six years.",
    "The forecast leans on today's audience and still learns from 26 years of releases."],
    deep: "Weights decay exponentially with a 72-month half-life, anchored at the newest film in the data. Model selection leans the same way: films from 2023 onward carry 60% of the year-by-year score." },
  { name: "Walk-forward tests", ask: "How do you test a forecast before the film comes out?", show: "folds", why: [
    "If films are shuffled at random, the model studies 2024 before it predicts 2019. Its score then looks better than it is.",
    "Repeat the real situation ten times. Learn from every film before a given year, predict that year, then move one year forward.",
    `${f.walk} test predictions, and the model had seen none of those films when it made them.`],
    deep: "This is blocked walk-forward cross-validation with an expanding window. Imputing and scaling are fitted inside each training window, so nothing from the test year reaches the model." },
  { name: "Model choice", ask: "Which of the ten models should make the forecast?", show: "models", why: [
    "Ten models learned from the same films, and each test put a different name on top.",
    "EBM. It had the smallest error on the final holdout, the films released closest to Avatar.",
    "It can also show what went into every number. The trade-off is the two longer tests, where TabPFN and the ensemble did better."],
    deep: `EBM is an additive model: ${f.mains} single-input curves plus ${f.pairs} learned pairs. By RMSE it is also the best single model on 2023 to 2025, and sixth of ten year by year on default settings. ${f.trials} Optuna trials then brought its year-by-year RMSE from ${f.untuned} to ${f.tuned}.` },
  { name: "Theater scenarios", ask: "What if the theater count isn't published yet?", show: "sizes", why: [
    "Theaters matter more than any other input, and the final count wasn't published when I made the forecast.",
    "Forecast three sizes, with 4,000 as my main case, so the uncertainty is out in the open.",
    `The film opened in ${f.opened}, so the 3,800 forecast is the one to compare with the result.`],
    deep: `Theater count is the only input that changes between the three. The main case gave ${f.main}, ${f.mainOff} above the actual ${f.actual}.` },
  { name: "Avatar uplift", ask: "What does the model miss about Avatar?", show: "gap", why: [
    `It put The Way of Water at ${f.guess}. The film made ${f.wow}, so something about Avatar isn't in the inputs.`,
    "Measure that gap on a film the model never saw, then keep 75% of it for Fire and Ash.",
    `The forecast went from ${f.aloneOff} too low to ${f.finalOff} too high.`],
    deep: `The ratio of ${f.ratio} comes from one film that followed a 13-year wait, so I didn't apply it in full. Fire and Ash followed a three-year wait. The 75% is my judgment, set before release.` },
];

// The eight largest terms: [name, why it is there]
const listens = t => ({
  "opening_theater_count_movie": ["Opening theaters", "A film can only earn where it plays. This counts about nine times as much as the next input."],
  "prod_has_major_company_prod": ["Major studio", `A major studio can book more screens. Its typical film here opened in ${t.major[0]} theaters, against ${t.major[1]} for everyone else's.`],
  "log_budget_raw_movie": ["Budget", "Shows how big a film is meant to be, and hints at how hard it will be marketed."],
  "runtime_minutes_movie": ["Runtime", "Length helps tell one kind of release from another, and a longer film fits fewer showings into a day."],
  "is_us_film_movie": ["Made in the US", `American productions open wider at home: typically in ${t.us[0]} theaters, against ${t.us[1]} for films made elsewhere.`],
  "rating_NR": ["No MPAA rating", `Wide releases almost always carry a rating such as PG-13 or R. A film with none on record is usually small: typically ${t.unrated[0]} theaters, against ${t.unrated[1]}.`],
  "is_pandemic_release_date": ["Pandemic release", "Films from 2020 to 2022 opened into an unusual market. This flag tells the model so."],
  "opening_theater_count_movie & year_date": ["Theaters and year", "EBM found this pair by itself. It lets the same theater count mean one thing in 2005 and another in 2025."],
});

// The data. row: what each table adds to the Fire and Ash row
const tables = e => [
  { name: "Movies", text: "Each year's releases, with details from TMDB and box office from Box Office Mojo.",
    row: [["Theaters", "3,800"], ["Budget", `$${e.budget_adjusted_movie / 1e6}M`]],
    deep: "Starts from Box Office Mojo's monthly release calendars, adds titles from TMDB and parses the pages with BeautifulSoup. It also counts competing releases within three days either side." },
  { name: "Calendar", text: "The moment each film opened in: summer, the holidays, a weekend, the pandemic.",
    row: [["Month", "December"], ["Near a holiday", "Yes"]],
    deep: "Derives year, month, weekday, season and holiday flags. US holidays are matched within seven days of release." },
  { name: "Franchise", text: "For a sequel, the earlier films and how they performed.",
    row: [["Earlier films", e.franchise_prior_movies_count_franchise], ["Years since last", Math.round(e.years_since_last_franchise_film_franchise)]],
    deep: "Follows TMDB collections and stores the average, highest, latest and total figures of earlier films, adjusted for inflation." },
  { name: "Director", text: "The director's track record as it stood on release day.",
    row: [["Avatar films", e.director_prior_franchise_films_director], ["Usual runtime", `${Math.round(e.avg_runtime_L10_director)} min`]],
    deep: "Counts features and shorts, years active, average budget and the average runtime of the last 10 films, from earlier releases only." },
  { name: "Cast", text: "The experience of the five top-billed actors, and how often they've worked together.",
    row: [["Cast size", e.total_cast_size_cast], ["Returning actors", e.returning_franchise_actors_cast]],
    deep: "Co-star affinity, collaborations with the director, genre fit and the average budget of recent films, collected by 20 workers." },
  { name: "Studio", text: "The companies behind the film, matched even when a studio changed its name.",
    row: [["Major studio", "Yes"], ["Earlier films", e.prod_num_prior_films_lead_prod.toLocaleString("en-US")]],
    deep: "Normalizes company names and handles mergers such as Fox to Disney, then counts output, genre history and collaborations with the director." },
];
const JOIN = "Removes duplicate films and left-joins the six tables on the film ID. Every column is tagged with the table it came from. Money is adjusted with monthly US CPI data from FRED.";

const inputGroups = [
  { name: "The film", big: "The film", text: "Theaters cap how many tickets can be sold. Budget signals the scale of the film. Rating decides who can buy a ticket, and a crowded weekend splits the audience.",
    list: ["Opening theaters", "Budget", "Runtime", "Rating", "Genre", "Countries", "US production", "English language", "Based on a book, comic or true story", "Competing releases"],
    deep: "Theaters come from Box Office Mojo and the rest from TMDB. Genres and ratings become yes-or-no columns, since a film can be both action and science fiction. Budget goes in on a log scale." },
  { name: "Franchise", big: "Franchise", text: "A sequel starts with an audience. How the earlier films opened, and how long ago, says a lot about its size.",
    list: ["Part of a franchise", "Shared universe", "Number of earlier films", "Years since the last one", "Their average opening weekend", "Their average budget", "Incomplete history flag"],
    deep: "Built from TMDB collections. Earlier openings and budgets are converted to today's dollars, so a 2003 sequel and a 2023 one compare fairly." },
  { name: "Director", big: "Director", text: "The budgets a director has been trusted with show the scale they work at. A return after a long break, or to the same franchise, can add anticipation.",
    list: ["Earlier features", "Earlier shorts", "Years active", "Years since last film", "Usual runtime", "Average budget", "Films with a known budget", "Films in this franchise", "First-time director", "Small-scale director"],
    deep: "The record is rebuilt for every film as it stood on release day. First-time directors get their own flag, so an empty history isn't mistaken for missing data." },
  { name: "Cast and crew", big: "Cast and crew", text: "Recent budgets stand in for star power. Returning actors bring back a franchise's audience, and a large effects crew points to a big-screen spectacle.",
    list: ["Cast size", "Leads who worked together", "Leads who know the director", "Films with this director", "Years active", "Films per actor", "Recent budgets", "Returning actors", "Genre fit", "Effects crew size"],
    deep: "Averages cover the five top-billed actors and use only their earlier films. Genre fit compares this film's genres with the ones each actor usually works in." },
  { name: "Studio", big: "Studio", text: "A major studio can secure more screens and a wider campaign. Experience in the genre helps it aim that campaign.",
    list: ["Number of companies", "Major studio", "Changed names", "Lead studio's earlier films", "All studios' earlier films", "Has made this genre", "Earlier films in this franchise", "Work with this director", "Films per year"],
    deep: "Company names are normalized first. Studios that merged or were renamed keep their history, such as Fox under Disney." },
  { name: "Release date", big: "Release date", text: "School breaks and holidays fill theaters on weekdays too, and that counts in a seven-day total. The year tracks how moviegoing has changed.",
    list: ["Year", "Month", "Day of the month", "Weekday", "Weekend", "Summer", "November or December", "Pandemic", "Near a US holiday"],
    deep: "Derived from the release date. A film counts as near a holiday when a US holiday falls within seven days, and as a pandemic release from 2020 to 2022." },
];
