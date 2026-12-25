const R = window.RESULTS, C = window.COMPARE, B = R.boards;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ACTUAL = R.actual.dollars, OPENED = R.actual.theaters, WOW = R.uplift, KEPT = R.forecast.uplift_ratio;
const SIZES = R.forecast.scenarios.map(s => ({ n: s.theater_count, alone: s.baseline_dollars, final: s.final_dollars }));
const F = SIZES.find(s => s.n === OPENED);
const count = n => Math.round(n).toLocaleString("en-US");
const money = v => v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : `$${(v / 1e6).toFixed(1)}M`;
const off = v => `${Math.round(Math.abs(v / ACTUAL - 1) * 100)}%`;
const times = v => `${v.toFixed(3)}×`;

// Radio buttons drawn as chips. options: [value, label]
function chips(box, name, legend, options, chosen, change) {
  $(box).innerHTML = `<legend>${legend}</legend><div>${options.map(([v, label]) =>
    `<label><input type="radio" name="${name}" value="${v}"${v === chosen ? " checked" : ""}><span>${label}</span></label>`).join("")}</div>`;
  $(box).addEventListener("change", e => change(e.target.value));
}

// A film strip whose frames change the screen under it
function filmStrip(section, steps, label, draw) {
  const at = s => $(`${section} ${s}`);
  at(".strip").innerHTML = steps.map(s => `<li><button type="button">${label(s)}</button></li>`).join("");
  const buttons = $$(`${section} .strip button`);
  const show = i => {
    buttons.forEach((b, j) => j === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"));
    for (const part of ["big", "text", "calc", "deep"]) if (steps[i][part]) at("." + part).textContent = steps[i][part];
    draw(steps[i], i);
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => show(i)));
  show(0);
}
const ticket = (label, value, text, color, ink = "print") =>
  `<div class="tk"><p>${label}</p><div style="--w:${value}%;--c:var(--${color});--t:var(--${ink})">${text}</div></div>`;

// 1. Marquee and seats
$("#seats").innerHTML = "<i></i>".repeat(240);
function hero(n) {
  const s = SIZES.find(s => s.n === +n), made = Math.round(ACTUAL / 1e6), said = Math.round(s.final / 1e6);
  $$("#seats i").forEach((e, i) => e.className = i < made ? "sold" : i < said ? "empty" : "");
  $("#seats").setAttribute("aria-label", `Seating plan, one seat per million dollars: ${made} filled, ${said} forecast`);
  $("#hero-said").textContent = $("#key-said").textContent = money(s.final);
  $("#hero-made").textContent = $("#key-made").textContent = money(ACTUAL);
  $("#hero-at").textContent = s.n === OPENED ? `Forecast for ${count(OPENED)} theaters, the number it actually opened in` : `Forecast for ${count(s.n)} theaters. It actually opened in ${count(OPENED)}`;
  $("#hero-text").textContent = s.n === OPENED
    ? `Avatar opened in ${count(OPENED)} theaters, so ${money(s.final)} is the forecast to compare. It was ${off(s.final)} too high.`
    : `This is what I forecast if it opened in ${count(s.n)}. It opened in ${count(OPENED)}, where my forecast was ${money(F.final)}.`;
}
const note = (name, detail) => `${name}<small>${detail}</small>`;
const sizeOptions = SIZES.map(s => [s.n, note(count(s.n), { 3800: "actual", 4000: "main case", 4100: "optimistic" }[s.n])]);
chips("#hero-size", "hero-size", "Opening theaters", sizeOptions, OPENED, hero);
hero(OPENED);

// 2. The Way of Water
$("#moved").textContent = money(F.final - F.alone);
const bar = v => v / 2e6;
$("#correction .show").innerHTML = [
  ticket("The Way of Water, predicted", bar(WOW.avatar2_predicted), money(WOW.avatar2_predicted), "beige"),
  ticket("The Way of Water, actual", bar(WOW.avatar2_actual), money(WOW.avatar2_actual), "gold"),
  ticket("Fire and Ash, model alone", bar(F.alone), money(F.alone), "beige"),
  ticket("Fire and Ash, my forecast with the uplift", bar(F.final), money(F.final), "red-dark", "screen"),
  ticket("Fire and Ash, actual", bar(ACTUAL), money(ACTUAL), "gold"),
].join("");
filmStrip("#correction", wowSteps({
  used: count(R.data.used), guess: money(WOW.avatar2_predicted), actual: money(WOW.avatar2_actual), ratio: times(WOW.uplift_ratio),
  kept: times(KEPT), alone: money(F.alone), final: money(F.final), aloneOff: off(F.alone), finalOff: off(F.final),
}), s => s.name, s => $$("#correction .tk").forEach((t, i) => t.classList.toggle("quiet", !s.lit.includes(i))));
$("#math").textContent = `$${count(WOW.avatar2_actual)} ÷ $${count(WOW.avatar2_predicted)} = ${WOW.uplift_ratio.toFixed(4)}. Three quarters of that is ${KEPT.toFixed(4)}. At ${count(OPENED)} theaters, $${count(F.alone)} × ${KEPT.toFixed(4)} = $${count(F.final)}.`;

// 3. What I analyzed
$("#collected").textContent = count(R.data.films);
const SHOW = {
  films: ticket("Collected", 100, count(R.data.films), "beige") + ticket("Used to train the model", R.data.used / R.data.films * 100, count(R.data.used), "gold"),
  inputs: `<dl>${INPUTS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`,
  models: `<ul>${Object.keys(MODELS).filter(m => m !== "Ensemble").map(m => `<li>${MODELS[m][0]}</li>`).join("")}</ul>`,
  sum: `<div class="sum">${money(F.alone)}<span>EBM's number at ${count(OPENED)} theaters</span>× ${KEPT.toFixed(3)}<span>the Avatar uplift</span><b>${money(F.final)}</b><span>the forecast</span></div>`,
};
filmStrip("#analyzed", analyzedSteps({
  collected: count(R.data.films), used: count(R.data.used), inputs: String(R.meta.n_features), trials: B.trials,
  tuned: money(B.tuned), untuned: money(B.walk.EBM.rmse),
  weights: Object.entries(B.weights).map(([m, w]) => `${MODELS[m][0]} ${w}%`).join(", "),
}), s => `<b>${s.count}</b>${s.name}`, s => {
  $("#analyzed .show").innerHTML = SHOW[s.show];
});

// 4. Pick the model
// The notebook dropped the neural network from 2023-2025 for errors in the trillions, and kept only RMSE for the ensemble's rehearsal
const missing = m => m === "MLP" ? "off the chart" : "not recorded";
const pick = { model: "EBM", size: OPENED, test: "recent", metric: "mae" };
function forecast() {
  const m = C.models[pick.model], fixed = $("#fix").checked, [name, about] = MODELS[pick.model];
  const said = m.base[C.sizes.indexOf(+pick.size)] * (fixed ? m.ratio * C.keep : 1);
  $("#pick-name").textContent = name;
  $("#pick-said").textContent = money(said);
  $("#pick-made").textContent = money(ACTUAL);
  const gap = said > 10 * ACTUAL ? "No film has ever earned that."
    : `That is ${off(said)} ${said > ACTUAL ? "above" : "below"} what the film made in ${count(OPENED)} theaters.`;
  $("#verdict").textContent = `${gap} ${about}`;
}
function board() {
  const scores = B[pick.test], keys = Object.keys(MODELS), error = m => scores[m]?.[pick.metric] ?? Infinity;
  const max = Math.max(...keys.map(error).filter(Number.isFinite));
  keys.sort((a, b) => error(a) - error(b));
  $("#test-text").textContent = TESTS[pick.test][2](count(B.films[pick.test]));
  $("#models-legend").textContent = `${METRICS[pick.metric][2]}. Lower is better. Guessing the average scores ${money(scores["Dummy (Mean)"][pick.metric])}.`;
  $("#rows").innerHTML = keys.map(m => `<label><input type="radio" name="model" value="${m}"${m === pick.model ? " checked" : ""}><span class="line"><span>${MODELS[m][0]}${m === "EBM" ? ' <span class="mine">my pick</span>' : ""}</span>${
    Number.isFinite(error(m)) ? `<span class="bar" style="--w:${error(m) / max * 100}%"></span><span>${money(error(m))}</span>` : `<span></span><span>${missing(m)}</span>`}</span></label>`).join("");
}
const testOptions = Object.entries(TESTS).map(([k, t]) => [k, note(t[0], t[1])]);
chips("#pick-size", "pick-size", "Opening theaters", sizeOptions, OPENED, v => { pick.size = v; forecast(); });
chips("#test", "test", "Test set", testOptions, "recent", v => { pick.test = v; board(); });
chips("#metric", "metric", "Error measure", Object.entries(METRICS).map(([k, m]) => [k, note(m[0], m[1])]), "mae", v => { pick.metric = v; board(); });
$("#rows").addEventListener("change", e => { pick.model = e.target.value; forecast(); });
$("#fix").addEventListener("change", forecast);
board();
forecast();

// 5. Decisions
const MAIN = SIZES.find(s => s.n === 4000);
const plain = (label, width, text, color, ink = "print") => ticket(label, width, text, color, ink).replace('class="tk"', 'class="tk bare"');
const DEMOS = {
  scale(box) {
    const films = [5e4, 1e6, 2e7, 2e8], top = Math.log1p(2e8);
    box.innerHTML = `<fieldset class="chips"></fieldset><div class="bars"></div><p class="finding"></p>`;
    const draw = mode => {
      const log = mode === "log";
      box.querySelector(".bars").innerHTML = films.map(v => plain(`A $${v < 1e6 ? "50,000" : v / 1e6 + "M"} first week`, log ? Math.log1p(v) / top * 100 : v / 2e8 * 100, log ? Math.log1p(v).toFixed(1) : "", "gold")).join("");
      box.querySelector(".finding").textContent = log ? "Now every film shows up, and a miss of 20% weighs about the same whether the film is small or huge." : "The two smallest films all but vanish. A model would learn to ignore them.";
    };
    chips("#decisions .chips", "scale", "Show first weeks in", [["usd", "Plain dollars"], ["log", "Log scale"]], "usd", draw);
    draw("usd");
  },
  decay(box) {
    const weight = y => 0.5 ** ((2025 - y) / 6);
    box.innerHTML = `<label class="slide">Pick a release year<input type="range" min="2000" max="2025" value="2013"></label>
      <div class="years" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--h:${weight(2000 + i) * 100}%"></i>`).join("")}</div>
      <p class="ends" aria-hidden="true"><span>2000</span><span>2025</span></p><p class="finding" aria-live="polite"></p>`;
    const input = box.querySelector("input"), draw = () => {
      box.querySelectorAll("i").forEach((e, i) => e.className = i === input.value - 2000 ? "on" : "");
      box.querySelector(".finding").textContent = +input.value === 2025 ? "A film from 2025 counts in full." : `A film from ${input.value} counts ${Math.round(weight(+input.value) * 100)}% as much as one from 2025.`;
    };
    input.addEventListener("input", draw);
    draw();
  },
  folds(box) {
    box.innerHTML = `<p class="legend"><span style="--c:var(--gold)">Films it learned from</span><span style="--c:var(--red-dark)">The year it predicted</span></p>
      <table class="stairs"><thead><tr><th scope="col">Test year</th><th scope="col"><span class="sr">Timeline from 2000 to 2025</span></th><th scope="col">Learned from</th><th scope="col">Predicted</th></tr></thead><tbody>${B.folds.map(f =>
        `<tr><th scope="row">${f.year}</th><td><i style="--a:${(f.year - 2000) / 26 * 100}%;--b:${100 / 26}%"></i></td><td>${count(f.train)}</td><td>${count(f.val)}</td></tr>`).join("")}</tbody></table>`;
  },
  models(box) {
    box.innerHTML = `<fieldset class="chips"></fieldset><p class="label">Average error per film (MAE). Lower is better.</p><div class="rows"></div><p class="finding"></p>`;
    const draw = test => {
      const all = Object.keys(MODELS).filter(m => B[test][m]?.mae).sort((a, b) => B[test][a].mae - B[test][b].mae);
      const place = all.indexOf("EBM"), shown = place < 6 ? all.slice(0, 6) : [...all.slice(0, 5), "EBM"], max = B[test][shown.at(-1)].mae;
      box.querySelector(".rows").innerHTML = shown.map(m => `<div class="line${m === "EBM" ? " mark" : ""}"><span>${all.indexOf(m) + 1}. ${MODELS[m][0]}</span><span class="bar" style="--w:${B[test][m].mae / max * 100}%"></span><span>${money(B[test][m].mae)}</span></div>`).join("");
      const gap = money(B[test].EBM.mae - B[test][all[0]].mae);
      box.querySelector(".finding").textContent = place ? `${MODELS[all[0]][0]} leads here. EBM's average error is ${gap} higher.` : "EBM leads on the films released closest to Avatar.";
    };
    chips("#decisions .chips", "decide", "Test set", testOptions, "recent", draw);
    draw("recent");
  },
  sizes(box) {
    const tag = { 3800: ", the size it opened in", 4000: ", my main case" };
    box.innerHTML = SIZES.map(s => ticket(`${count(s.n)} theaters${tag[s.n] || ""}`, s.final / 2.4e6, money(s.final), s.n === OPENED ? "red-dark" : "beige", s.n === OPENED ? "screen" : "print")).join("")
      + ticket("What it made", ACTUAL / 2.4e6, money(ACTUAL), "gold");
  },
  gap(box) {
    box.innerHTML = `<fieldset class="chips"></fieldset><div class="bars"></div><p class="finding"></p>`;
    const draw = share => {
      const v = F.alone * (+share ? WOW.uplift_ratio * share : 1);
      box.querySelector(".bars").innerHTML = ticket("Forecast for Fire and Ash", v / 2.5e6, money(v), "red-dark", "screen") + ticket("What it made", ACTUAL / 2.5e6, money(ACTUAL), "gold");
      box.querySelector(".finding").textContent = `${+share ? `${money(F.alone)} × ${(WOW.uplift_ratio * share).toFixed(3)} = ${money(v)}` : `The model alone: ${money(v)}`}, ${off(v)} too ${v > ACTUAL ? "high" : "low"}.${+share === C.keep ? " This is the one I chose." : ""}`;
    };
    chips("#decisions .chips", "share", "Share of the uplift applied", [[0, "None"], [.5, "50%"], [.75, "75%"], [1, "100%"]], C.keep, draw);
    draw(C.keep);
  },
};
const G = R.facts;
filmStrip("#decisions", decisionSteps({
  lowest: `$${count(Math.round(G.lowest / 1e3) * 1e3)}`, highest: `$${Math.round(G.highest / 1e6)}M`, used: count(R.data.used), small: count(G.under_1m), big: G.over_100m,
  walk: count(B.films.walk), mains: R.mains, pairs: R.terms - R.mains, trials: B.trials, tuned: money(B.tuned), untuned: money(B.walk.EBM.rmse),
  opened: count(OPENED), main: money(MAIN.final), mainOff: off(MAIN.final), actual: money(ACTUAL), guess: money(WOW.avatar2_predicted), wow: money(WOW.avatar2_actual),
  aloneOff: off(F.alone), finalOff: off(F.final), ratio: times(WOW.uplift_ratio),
}).map(s => ({ ...s, big: s.ask })), s => s.name, s => {
  $("#decisions .why").innerHTML = ["The problem", "My choice", "What it changed"].map((t, i) => `<div><dt>${t}</dt><dd>${s.why[i]}</dd></div>`).join("");
  DEMOS[s.show]($("#decisions .show"));
});

// 6. What the forecast listens to
const HEARD = listens(Object.fromEntries(Object.entries(G.theaters).map(([k, v]) => [k, v.map(count)])));
const loudest = R.importance.slice(0, 8);
$("#terms").textContent = `${R.terms} terms`;
$("#heard").innerHTML = loudest.map(([k, v]) => `<li><b>${HEARD[k][0]}</b><span class="bar" style="--w:${v / loudest[0][1] * 100}%"></span><span>${v.toFixed(2)}</span><p>${HEARD[k][1]}</p></li>`).join("");

// 7. The data
const TABLES = tables(R.example);
const pairs = rows => rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
$("#tables").innerHTML = TABLES.map(t => `<li><b>${t.name}</b><p>${t.text}</p><dl>${pairs(t.row)}</dl></li>`).join("");
$("#join-text").innerHTML = `<b>Joined on the film ID</b>${count(R.data.films)} films, one row each, ${R.data.columns} columns, with past dollars converted to today's. This is the start of the row I entered for Fire and Ash:`;
$("#stub").innerHTML = pairs(TABLES.map(t => t.row[t.name === "Franchise" || t.name === "Cast" ? 1 : 0]).map(([k, v], i) => [[k, k, "Years since Avatar 2", "Director's Avatar films", k, k][i], v]));
$("#table-notes").innerHTML = [...TABLES.map(t => [t.name, t.deep]), ["Join", JOIN]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
filmStrip("#collected-inputs", inputGroups, s => s.name, s => {
  $("#collected-inputs .show").innerHTML = `<ul class="names">${s.list.map(n => `<li>${n}</li>`).join("")}</ul>`;
});

// Tabs
const tabs = $$("[role=tab]");
function openTab(tab, focus) {
  tabs.forEach(t => {
    t.setAttribute("aria-selected", t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    $("#" + t.getAttribute("aria-controls")).hidden = t !== tab;
  });
  if (focus) tab.focus();
}
function go(tab, focus) {
  openTab(tab, focus);
  history.replaceState(null, "", "#" + tab.getAttribute("aria-controls"));
  scrollTo(0, 0);
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => go(t));
  t.addEventListener("keydown", e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) openTab(tabs[(i + step + tabs.length) % tabs.length], true);
  });
});
const fromLink = () => openTab(tabs.find(t => "#" + t.getAttribute("aria-controls") === location.hash) || tabs[0]);
fromLink();
addEventListener("hashchange", () => { fromLink(); scrollTo(0, 0); });
// A link straight to a tab starts at the top, with the menu in view
if (location.hash) addEventListener("load", () => scrollTo(0, 0));
