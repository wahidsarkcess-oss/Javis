// Mock exams built from your flashcards. Works offline with no AI: wrong options
// are taken from other cards' answers.
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export function buildExam(cards, count) {
  const norm = (s) => s.trim().toLowerCase();
  const pool = shuffle(cards).slice(0, count);
  return pool.map((c) => {
    const same = cards.filter((x) => x.deck === c.deck && norm(x.a) !== norm(c.a));
    const other = cards.filter((x) => x.deck !== c.deck && norm(x.a) !== norm(c.a));
    const picks = [];
    for (const x of [...shuffle(same), ...shuffle(other)]) {
      if (picks.length >= 3) break;
      if (!picks.some((p) => norm(p) === norm(x.a))) picks.push(x.a);
    }
    const options = shuffle([c.a, ...picks]);
    return { card: c, q: c.q, options, correct: options.indexOf(c.a), chosen: null };
  });
}

export function examReady(cards) {
  return new Set(cards.map((c) => c.a.trim().toLowerCase())).size >= 4;
}

export function initExam(ctx) {
  const { db, esc, getCards, onFinish } = ctx;
  const $ = (id) => document.getElementById(id);
  let qs = [], i = 0, t0 = 0, limit = 0, tick = null, history = [];

  async function open(deck) {
    history = (await db.getKV("exams", [])) || [];
    $("exam").hidden = false;
    setup(deck);
  }
  function close() { clearInterval(tick); $("exam").hidden = true; }
  function setup(deck) {
    clearInterval(tick);
    const cards = getCards();
    const decks = [...new Set(cards.map((c) => c.deck))];
    $("exBody").innerHTML = `
      <p class="hint">Multiple-choice questions from your flashcards. Wrong options come from your other cards, so bigger decks make harder exams.</p>
      <label class="f" for="exDeck">Questions from</label>
      <select class="field" id="exDeck"><option value="">All decks (${cards.length} cards)</option>${decks.map((d) => `<option ${d === deck ? "selected" : ""} value="${esc(d)}">${esc(d)} (${cards.filter((c) => c.deck === d).length})</option>`).join("")}</select>
      <div class="two">
        <div><label class="f" for="exCount">Questions</label><select class="field" id="exCount"><option>10</option><option selected>20</option><option>30</option><option>50</option></select></div>
        <div><label class="f" for="exTime">Time</label><select class="field" id="exTime"><option value="60">1 min / question</option><option value="45">45 s / question</option><option value="0">No timer</option></select></div>
      </div>
      <div class="row"><button class="btn pri wide" id="exStart">Start exam</button></div>
      <p class="hint" id="exMsg"></p>
      <h3>Past exams</h3>
      <ul class="list">${history.slice(0, 6).map((h) => `<li><span>${esc(h.deck || "All decks")}<small>${new Date(h.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${h.correct}/${h.total}</small></span><b class="score ${h.score >= 70 ? "ok" : h.score >= 50 ? "mid" : "low"}">${h.score}%</b></li>`).join("") || `<li><span class="hint">No exams yet.</span></li>`}</ul>`;
    $("exStart").onclick = start;
  }
  function start() {
    const deck = $("exDeck").value;
    const cards = getCards().filter((c) => !deck || c.deck === deck);
    if (cards.length < 4 || !examReady(cards)) { $("exMsg").textContent = "You need at least 4 flashcards with different answers. Make more cards in Study first."; return; }
    const count = Math.min(parseInt($("exCount").value, 10), cards.length);
    qs = buildExam(getCards().filter((c) => !deck || c.deck === deck), count);
    qs.deck = deck;
    i = 0; t0 = Date.now();
    limit = parseInt($("exTime").value, 10) * count * 1000;
    clearInterval(tick);
    if (limit) tick = setInterval(() => { const left = limit - (Date.now() - t0); const el = $("exClock"); if (el) el.textContent = clock(left); if (left <= 0) finish(); }, 500);
    show();
  }
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  function show() {
    const q = qs[i];
    const answered = qs.filter((x) => x.chosen !== null).length;
    $("exBody").innerHTML = `
      <div class="row between"><span class="hint">Question ${i + 1} of ${qs.length} · ${answered} answered</span><b id="exClock" class="ex-clock">${limit ? clock(limit - (Date.now() - t0)) : ""}</b></div>
      <div class="ex-prog"><i style="width:${(answered / qs.length) * 100}%"></i></div>
      <p class="ex-q">${esc(q.q)}</p>
      <div class="ex-opts">${q.options.map((o, k) => `<button class="ex-opt${q.chosen === k ? " sel" : ""}" data-k="${k}"><span>${"ABCD"[k]}</span>${esc(o)}</button>`).join("")}</div>
      <div class="row between ex-nav">
        <button class="btn" id="exPrev" ${i ? "" : "disabled"}>Back</button>
        ${i < qs.length - 1 ? `<button class="btn pri" id="exNext">Next</button>` : `<button class="btn pri" id="exFinish">Finish</button>`}
      </div>
      <div class="ex-dots">${qs.map((x, k) => `<button class="${x.chosen !== null ? "a" : ""}${k === i ? " on" : ""}" data-go="${k}" aria-label="Question ${k + 1}"></button>`).join("")}</div>
      ${i === qs.length - 1 || answered === qs.length ? "" : `<button class="mini" id="exFinish2">Finish now</button>`}`;
    $("exBody").querySelectorAll(".ex-opt").forEach((b) => (b.onclick = () => { q.chosen = +b.dataset.k; if (i < qs.length - 1) { i++; } show(); }));
    $("exBody").querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { i = +b.dataset.go; show(); }));
    if ($("exPrev")) $("exPrev").onclick = () => { i--; show(); };
    if ($("exNext")) $("exNext").onclick = () => { i++; show(); };
    if ($("exFinish")) $("exFinish").onclick = finish;
    if ($("exFinish2")) $("exFinish2").onclick = finish;
  }
  async function finish() {
    clearInterval(tick);
    const total = qs.length, correct = qs.filter((q) => q.chosen === q.correct).length;
    const score = Math.round((correct / total) * 100);
    const secs = Math.round((Date.now() - t0) / 1000);
    const byDeck = {};
    for (const q of qs) { const d = (byDeck[q.card.deck] = byDeck[q.card.deck] || { ok: 0, n: 0 }); d.n++; if (q.chosen === q.correct) d.ok++; }
    const wrong = qs.filter((q) => q.chosen !== q.correct);
    const rec = { at: Date.now(), deck: qs.deck, total, correct, score, secs };
    history.unshift(rec); history = history.slice(0, 30);
    await db.setKV("exams", history);
    // Send missed questions back for review.
    for (const q of wrong) { const c = { ...q.card, due: Date.now(), reps: 0, interval: 0 }; await db.put("cards", c); }
    onFinish && onFinish(rec, wrong.length);
    $("exBody").innerHTML = `
      <div class="ex-result ${score >= 70 ? "ok" : score >= 50 ? "mid" : "low"}"><b>${score}%</b><span>${correct} of ${total} correct · ${Math.floor(secs / 60)}m ${secs % 60}s</span><p>${score >= 85 ? "Excellent work!" : score >= 70 ? "Good pass. Keep it up." : score >= 50 ? "Getting there. Review the ones you missed." : "Tough one. Your missed cards are queued for review."}</p></div>
      <h3>By deck</h3>
      <ul class="list">${Object.entries(byDeck).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).map(([d, v]) => `<li><span>${esc(d)}<small>${v.ok}/${v.n} correct</small></span><b class="score ${v.ok / v.n >= 0.7 ? "ok" : v.ok / v.n >= 0.5 ? "mid" : "low"}">${Math.round((v.ok / v.n) * 100)}%</b></li>`).join("")}</ul>
      ${wrong.length ? `<h3>Missed (${wrong.length}), now due for review</h3><ul class="list">${wrong.map((q) => `<li><span>${esc(q.q)}<small>Answer: ${esc(q.card.a)}${q.chosen !== null ? ` · You chose: ${esc(q.options[q.chosen])}` : " · Not answered"}</small></span></li>`).join("")}</ul>` : ""}
      <div class="row"><button class="btn pri" id="exAgain">New exam</button><button class="btn" id="exDone">Done</button></div>`;
    $("exAgain").onclick = () => setup(qs.deck);
    $("exDone").onclick = close;
  }
  $("examClose").addEventListener("click", close);
  return { open };
}
