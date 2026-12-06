// Drug-calculation trainer. All maths here is exact code, not AI.
// For learning only: always follow your local protocol and double-check with a colleague.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const round = (x, dp = 1) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON) * f) / f; };
const n = (x) => Number(x).toLocaleString(undefined, { maximumFractionDigits: 3 });

// ---------- formulas (shared by calculator and practice) ----------
export const F = {
  dose: (D, H, V = 1) => (D / H) * V, // amount to give = Desired ÷ Have × Vehicle
  drip: (vol, mins, df) => (vol * df) / mins, // drops per minute
  pump: (vol, hours) => vol / hours, // mL per hour
  weight: (perKg, kg) => perKg * kg,
  divided: (perKgDay, kg, doses) => (perKgDay * kg) / doses,
  time: (vol, rate) => vol / rate, // hours
};

// ---------- calculator ----------
export const CALCS = [
  {
    id: "dose", name: "Tablets, liquids & injections", hint: "Desired ÷ Have × Volume",
    fields: [["D", "Dose ordered (Desired)", "mg"], ["H", "Strength you have (Have)", "mg"], ["V", "…in this volume (1 for tablets)", "mL or tab"]],
    run: ({ D, H, V }) => { const r = F.dose(D, H, V || 1); return { value: round(r, 2), unit: V && V !== 1 ? "mL" : "tablet(s)", steps: [`Amount = Desired ÷ Have × Volume`, `= ${n(D)} ÷ ${n(H)} × ${n(V || 1)}`, `= ${n(round(r, 2))}`] }; },
  },
  {
    id: "drip", name: "IV drip rate (drops/min)", hint: "Volume × drop factor ÷ time in minutes",
    fields: [["vol", "Volume to infuse", "mL"], ["hrs", "Time", "hours"], ["df", "Drop factor (giving set)", "drops/mL"]],
    run: ({ vol, hrs, df }) => { const m = hrs * 60, r = F.drip(vol, m, df); return { value: Math.round(r), unit: "drops/min", steps: [`Time in minutes = ${n(hrs)} × 60 = ${n(m)}`, `Rate = Volume × Drop factor ÷ Minutes`, `= ${n(vol)} × ${n(df)} ÷ ${n(m)}`, `= ${n(round(r, 2))} → ${Math.round(r)} drops/min (rounded)`] }; },
  },
  {
    id: "pump", name: "Infusion pump rate (mL/hr)", hint: "Volume ÷ hours",
    fields: [["vol", "Volume to infuse", "mL"], ["hrs", "Time", "hours"]],
    run: ({ vol, hrs }) => { const r = F.pump(vol, hrs); return { value: round(r, 1), unit: "mL/hr", steps: [`Rate = Volume ÷ Hours`, `= ${n(vol)} ÷ ${n(hrs)}`, `= ${n(round(r, 1))} mL/hr`] }; },
  },
  {
    id: "weight", name: "Weight-based dose", hint: "Dose per kg × weight",
    fields: [["perKg", "Dose per kg", "mg/kg"], ["kg", "Patient weight", "kg"]],
    run: ({ perKg, kg }) => { const r = F.weight(perKg, kg); return { value: round(r, 2), unit: "mg", steps: [`Dose = mg/kg × kg`, `= ${n(perKg)} × ${n(kg)}`, `= ${n(round(r, 2))} mg`] }; },
  },
  {
    id: "divided", name: "Paediatric divided dose", hint: "(mg/kg/day × kg) ÷ doses per day",
    fields: [["perKgDay", "Daily dose", "mg/kg/day"], ["kg", "Child's weight", "kg"], ["doses", "Doses per day", "doses"]],
    run: ({ perKgDay, kg, doses }) => { const day = perKgDay * kg, r = day / doses; return { value: round(r, 1), unit: "mg per dose", steps: [`Daily total = ${n(perKgDay)} × ${n(kg)} = ${n(day)} mg/day`, `Per dose = ${n(day)} ÷ ${n(doses)}`, `= ${n(round(r, 1))} mg per dose`] }; },
  },
  {
    id: "time", name: "Infusion time", hint: "Volume ÷ rate",
    fields: [["vol", "Volume", "mL"], ["rate", "Rate", "mL/hr"]],
    run: ({ vol, rate }) => { const h = F.time(vol, rate), hh = Math.floor(h), mm = Math.round((h - hh) * 60); return { value: round(h, 2), unit: "hours", steps: [`Time = Volume ÷ Rate`, `= ${n(vol)} ÷ ${n(rate)}`, `= ${n(round(h, 2))} hours ≈ ${hh} h ${mm} min`] }; },
  },
];

// ---------- practice questions ----------
const TABS = [["Paracetamol", 500], ["Amoxicillin", 250], ["Metformin", 500], ["Furosemide", 40], ["Prednisolone", 5], ["Atenolol", 50], ["Diazepam", 5], ["Ibuprofen", 200], ["Nifedipine", 10]];
const LIQ = [["Amoxicillin suspension", 125, 5], ["Paracetamol syrup", 120, 5], ["Gentamicin injection", 80, 2], ["Ceftriaxone (reconstituted)", 1000, 10], ["Morphine injection", 10, 1], ["Metronidazole suspension", 200, 5], ["Promethazine injection", 25, 1]];

export const GENERATORS = {
  tablets() {
    const [drug, H] = pick(TABS), k = pick([0.5, 1, 1.5, 2, 3]), D = H * k;
    return { topic: "Tablets", text: `Ordered: ${n(D)} mg ${drug} orally. Available: ${n(H)} mg tablets. How many tablets do you give?`, answer: k, unit: "tablet(s)", tol: 0.01, steps: [`Tablets = Desired ÷ Have`, `= ${n(D)} ÷ ${n(H)}`, `= ${n(k)} tablet(s)`] };
  },
  liquid() {
    const [drug, H, V] = pick(LIQ), k = pick([0.25, 0.4, 0.5, 0.75, 1, 1.2, 1.5, 2]), D = round(H * k, 2), mL = round(k * V, 2);
    return { topic: "Liquids & injections", text: `Ordered: ${n(D)} mg ${drug}. Available: ${n(H)} mg in ${n(V)} mL. How many mL do you give?`, answer: mL, unit: "mL", tol: 0.05, steps: [`Volume = Desired ÷ Have × Volume`, `= ${n(D)} ÷ ${n(H)} × ${n(V)}`, `= ${n(mL)} mL`] };
  },
  drip() {
    const vol = pick([250, 500, 500, 1000, 1000]), hrs = pick([2, 4, 6, 8, 12]), df = pick([15, 20, 20, 60]), m = hrs * 60, r = F.drip(vol, m, df);
    return { topic: "IV drip rate", text: `Infuse ${n(vol)} mL of normal saline over ${hrs} hours using a giving set with a drop factor of ${df} drops/mL. What is the rate in drops per minute? (Round to a whole number.)`, answer: Math.round(r), unit: "drops/min", tol: 1, steps: [`Minutes = ${hrs} × 60 = ${m}`, `Rate = Volume × Drop factor ÷ Minutes`, `= ${n(vol)} × ${df} ÷ ${m} = ${n(round(r, 2))}`, `≈ ${Math.round(r)} drops/min`] };
  },
  pump() {
    const vol = pick([100, 250, 500, 1000]), hrs = pick([0.5, 1, 2, 3, 4, 6, 8, 12]), r = F.pump(vol, hrs);
    return { topic: "Pump rate", text: `Infuse ${n(vol)} mL over ${hrs < 1 ? hrs * 60 + " minutes" : hrs + " hour" + (hrs > 1 ? "s" : "")} using an infusion pump. Set the rate in mL/hr. (1 decimal place.)`, answer: round(r, 1), unit: "mL/hr", tol: 0.1, steps: [`Rate = Volume ÷ Hours`, `= ${n(vol)} ÷ ${n(hrs)}`, `= ${n(round(r, 1))} mL/hr`] };
  },
  weight() {
    const perKg = pick([2, 5, 7.5, 10, 15, 20, 25]), kg = randInt(6, 85), r = F.weight(perKg, kg);
    return { topic: "Weight-based", text: `A patient weighing ${kg} kg is prescribed ${n(perKg)} mg/kg. What dose in mg do you give?`, answer: round(r, 1), unit: "mg", tol: 0.5, steps: [`Dose = mg/kg × weight`, `= ${n(perKg)} × ${kg}`, `= ${n(round(r, 1))} mg`] };
  },
  divided() {
    const perKgDay = pick([30, 40, 45, 50, 60, 90]), kg = randInt(5, 30), doses = pick([2, 3, 4]), day = perKgDay * kg, r = day / doses;
    return { topic: "Paediatric divided dose", text: `A child weighing ${kg} kg is prescribed ${perKgDay} mg/kg/day, divided into ${doses} doses. How many mg per dose? (1 decimal place.)`, answer: round(r, 1), unit: "mg per dose", tol: 0.2, steps: [`Daily total = ${perKgDay} × ${kg} = ${n(day)} mg/day`, `Per dose = ${n(day)} ÷ ${doses}`, `= ${n(round(r, 1))} mg`] };
  },
  convert() {
    const t = pick(["g-mg", "mg-mcg", "mcg-mg", "mg-g"]);
    if (t === "g-mg") { const g = pick([0.1, 0.25, 0.5, 1.2, 1.5, 2.5]); return { topic: "Unit conversion", text: `Convert ${n(g)} g to mg.`, answer: g * 1000, unit: "mg", tol: 0.01, steps: [`1 g = 1000 mg`, `${n(g)} × 1000 = ${n(g * 1000)} mg`] }; }
    if (t === "mg-g") { const mg = pick([125, 250, 500, 750, 1500]); return { topic: "Unit conversion", text: `Convert ${n(mg)} mg to g.`, answer: mg / 1000, unit: "g", tol: 0.001, steps: [`1000 mg = 1 g`, `${n(mg)} ÷ 1000 = ${n(mg / 1000)} g`] }; }
    if (t === "mg-mcg") { const mg = pick([0.05, 0.125, 0.25, 0.5, 1.5]); return { topic: "Unit conversion", text: `Convert ${n(mg)} mg to micrograms (mcg).`, answer: round(mg * 1000, 3), unit: "mcg", tol: 0.01, steps: [`1 mg = 1000 mcg`, `${n(mg)} × 1000 = ${n(round(mg * 1000, 3))} mcg`] }; }
    const mcg = pick([62.5, 125, 250, 500, 750]); return { topic: "Unit conversion", text: `Convert ${n(mcg)} micrograms (mcg) to mg.`, answer: mcg / 1000, unit: "mg", tol: 0.0005, steps: [`1000 mcg = 1 mg`, `${n(mcg)} ÷ 1000 = ${n(mcg / 1000)} mg`] };
  },
  time() {
    const vol = pick([500, 1000]), rate = pick([62.5, 80, 100, 125, 150, 200, 250]), h = F.time(vol, rate);
    return { topic: "Infusion time", text: `${n(vol)} mL is running at ${n(rate)} mL/hr. How many hours will it take? (2 decimal places.)`, answer: round(h, 2), unit: "hours", tol: 0.02, steps: [`Time = Volume ÷ Rate`, `= ${n(vol)} ÷ ${n(rate)}`, `= ${n(round(h, 2))} hours (${Math.floor(h)} h ${Math.round((h - Math.floor(h)) * 60)} min)`] };
  },
};
export const TOPICS = { all: "Mixed", tablets: "Tablets", liquid: "Liquids & injections", drip: "IV drip rate", pump: "Pump rate", weight: "Weight-based", divided: "Paediatric", convert: "Unit conversion", time: "Infusion time" };

export function question(topic = "all") {
  const g = topic === "all" ? pick(Object.keys(GENERATORS)) : topic;
  return GENERATORS[g]();
}
export const check = (q, input) => {
  const v = parseFloat(String(input).replace(",", "."));
  return !isNaN(v) && Math.abs(v - q.answer) <= q.tol + 1e-9;
};

// ---------- UI ----------
export function initCalc({ esc, onPractice, canPractice = () => true, gate = () => {} }) {
  const $ = (id) => document.getElementById(id);
  let mode = "practice", topic = "all", q = null, answered = false, score = { ok: 0, n: 0 }, calcId = "dose";

  function open() { $("calc").hidden = false; render(); }
  function close() { $("calc").hidden = true; }
  function render() {
    $("calcTabs").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === mode)));
    if (mode === "practice" && !canPractice()) locked();
    else if (mode === "practice") practice(); else calculator();
  }
  function locked() {
    $("calcBody").innerHTML = `<div class="dc-q"><span class="hint">Premium</span><p>Unlimited practice questions with step-by-step working, across 8 question types.</p></div>
      <div class="row"><button class="btn pri" id="dcUnlock">Unlock Premium</button><button class="btn" id="dcFree">Use the free calculator</button></div>`;
    $("dcUnlock").onclick = gate;
    $("dcFree").onclick = () => { mode = "calculator"; render(); };
  }
  document.addEventListener("premium-change", () => { if (!$("calc").hidden) render(); });
  function practice() {
    if (!q) q = question(topic);
    $("calcBody").innerHTML = `
      <div class="row between"><select class="field narrow" id="dcTopic" aria-label="Topic">${Object.entries(TOPICS).map(([k, v]) => `<option value="${k}" ${k === topic ? "selected" : ""}>${v}</option>`).join("")}</select><b class="dc-score">${score.ok}/${score.n}</b></div>
      <div class="dc-q"><span class="hint">${esc(q.topic)}</span><p>${esc(q.text)}</p></div>
      <form class="dc-ans" id="dcForm"><input class="field" id="dcIn" inputmode="decimal" autocomplete="off" placeholder="Your answer" aria-label="Your answer"><span class="dc-unit">${esc(q.unit)}</span><button class="btn pri">${answered ? "Next" : "Check"}</button></form>
      <div id="dcFeedback"></div>
      <p class="hint">Practice only. In real practice, follow your local protocol and have a second nurse check high-risk calculations.</p>`;
    $("dcTopic").onchange = () => { topic = $("dcTopic").value; q = question(topic); answered = false; practice(); };
    $("dcForm").onsubmit = (e) => {
      e.preventDefault();
      if (answered) { q = question(topic); answered = false; practice(); $("dcIn").focus(); return; }
      const val = $("dcIn").value.trim();
      if (!val) return;
      const ok = check(q, val);
      answered = true; score.n++; if (ok) score.ok++;
      onPractice && onPractice(ok);
      $("dcFeedback").innerHTML = `<div class="dc-fb ${ok ? "ok" : "bad"}"><b>${ok ? "Correct!" : `Not quite: the answer is ${esc(String(q.answer))} ${esc(q.unit)}`}</b><ol>${q.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`;
      $("dcForm").querySelector("button").textContent = "Next";
      document.querySelector(".dc-score").textContent = `${score.ok}/${score.n}`;
    };
  }
  function calculator() {
    const c = CALCS.find((x) => x.id === calcId);
    $("calcBody").innerHTML = `
      <select class="field" id="dcCalc" aria-label="Formula">${CALCS.map((x) => `<option value="${x.id}" ${x.id === calcId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      <p class="hint">${esc(c.hint)}</p>
      <form id="dcCalcForm">${c.fields.map(([k, label, unit]) => `<label class="f" for="f_${k}">${esc(label)}</label><div class="dc-ans"><input class="field" id="f_${k}" data-k="${k}" inputmode="decimal" autocomplete="off" ${k === "V" ? 'placeholder="1"' : ""}><span class="dc-unit">${esc(unit)}</span></div>`).join("")}
      <div class="row"><button class="btn pri wide">Calculate</button></div></form>
      <div id="dcOut"></div>
      <p class="hint">Always double-check against the prescription, the drug label and your local protocol.</p>`;
    $("dcCalc").onchange = () => { calcId = $("dcCalc").value; calculator(); };
    $("dcCalcForm").onsubmit = (e) => {
      e.preventDefault();
      const v = {};
      let bad = false;
      $("dcCalcForm").querySelectorAll("input[data-k]").forEach((i) => {
        const x = parseFloat(i.value.replace(",", "."));
        if (i.dataset.k === "V" && i.value.trim() === "") v.V = 1;
        else if (isNaN(x) || x <= 0) bad = true;
        else v[i.dataset.k] = x;
      });
      if (bad) { $("dcOut").innerHTML = `<div class="dc-fb bad"><b>Fill in every box with a number above 0.</b></div>`; return; }
      const r = c.run(v);
      $("dcOut").innerHTML = `<div class="dc-fb ok"><span class="dc-big">${esc(String(r.value))} <small>${esc(r.unit)}</small></span><ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`;
    };
  }
  $("calcClose").addEventListener("click", close);
  $("calcTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) { mode = b.dataset.mode; render(); } });
  return { open };
}
