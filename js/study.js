// Study mode: flashcards made on your phone, reviewed with spaced repetition.
import { PACKS } from "./packs.js";
const DAY = 864e5;

// ---------- scheduling (simplified SM-2) ----------
export function schedule(card, grade, now = Date.now()) {
  // grade: 0 again, 1 hard, 2 good, 3 easy
  const c = { ...card };
  c.ease = c.ease || 2.5; c.reps = c.reps || 0; c.interval = c.interval || 0;
  if (grade === 0) {
    c.reps = 0; c.interval = 0; c.ease = Math.max(1.3, c.ease - 0.2);
    c.due = now + 10 * 60000;
  } else {
    c.reps += 1;
    if (c.reps === 1) c.interval = grade === 3 ? 3 : 1;
    else if (c.reps === 2) c.interval = grade === 1 ? 2 : grade === 3 ? 5 : 3;
    else c.interval = Math.max(c.interval + 1, Math.round(c.interval * c.ease * (grade === 1 ? 0.8 : grade === 3 ? 1.3 : 1)));
    c.ease = Math.max(1.3, c.ease + (grade === 1 ? -0.15 : grade === 3 ? 0.15 : 0));
    c.due = now + c.interval * DAY;
  }
  c.last = now;
  return c;
}
export function preview(card, grade) {
  const n = schedule(card, grade);
  const ms = n.due - Date.now();
  return ms < 3600000 ? Math.round(ms / 60000) + "m" : Math.round(ms / DAY) + "d";
}

// ---------- making cards ----------
export function parseCards(text) {
  const out = [];
  const re = /(?:^|\n)\s*(?:\d+[.)]\s*)?\**Q(?:uestion)?\**\s*[:.-]\s*([\s\S]+?)\n\s*\**A(?:nswer)?\**\s*[:.-]\s*([\s\S]+?)(?=\n\s*(?:\d+[.)]\s*)?\**Q(?:uestion)?\**\s*[:.-]|\n{2,}(?!\s*\**A)|$)/gi;
  let m;
  while ((m = re.exec(text))) {
    const q = m[1].replace(/\*+/g, "").trim(), a = m[2].replace(/\*+/g, "").trim();
    if (q.length > 3 && a.length > 0 && q.length < 300 && a.length < 500) out.push({ q, a });
  }
  return out;
}

const PROMPT = (n, body, lang) => `Make ${n} flashcards for a student to memorise the key facts below. Each card tests ONE fact. Keep answers short (under 20 words). Use only facts from the text.${lang && lang !== "English" ? " Write the cards in English." : ""}
Use exactly this format, nothing else:
Q: question
A: answer

Text:
${body}`;
const TOPIC_PROMPT = (n, topic) => `Make ${n} flashcards on the topic "${topic}" for a nursing or health student. Each card tests ONE well-established fact. Keep answers short (under 20 words).
Use exactly this format, nothing else:
Q: question
A: answer`;

export async function generateCards({ llm, text, topic, count, onProgress, shouldStop }) {
  const cards = [];
  const seen = new Set();
  const add = (list) => { for (const c of list) { const k = c.q.toLowerCase(); if (!seen.has(k)) { seen.add(k); cards.push(c); } } };
  const ask = async (prompt, n) => {
    const reply = await llm.chat([{ role: "system", content: "You write accurate study flashcards." }, { role: "user", content: prompt }], null, { maxTokens: Math.min(900, 70 * n + 60), temperature: 0.3 });
    return parseCards(reply);
  };
  if (topic) {
    let tries = 0;
    while (cards.length < count && tries++ < 3 && !shouldStop?.()) {
      add(await ask(TOPIC_PROMPT(Math.min(8, count - cards.length), topic), 8));
      onProgress?.(cards.length / count);
    }
    return cards.slice(0, count);
  }
  // From text: walk through it in pieces so long files are covered.
  const size = llm.ctx >= 4096 ? 2400 : 1200;
  const pieces = [];
  for (let i = 0; i < text.length; i += size) pieces.push(text.slice(i, i + size));
  const step = Math.max(1, Math.floor(pieces.length / Math.ceil(count / 4)));
  for (let i = 0; i < pieces.length && cards.length < count && !shouldStop?.(); i += step) {
    if (pieces[i].trim().length < 80) continue;
    add(await ask(PROMPT(Math.min(5, count - cards.length), pieces[i]), 5));
    onProgress?.(Math.min(1, cards.length / count));
  }
  return cards.slice(0, count);
}

// ---------- UI ----------
export function initStudy(ctx) {
  const { db, uid, llm, ensureModel, getDocs, esc, voice, onQuiz, onReview, canPack = () => true, packGate = () => {} } = ctx;
  const $ = (id) => document.getElementById(id);
  let cards = [], queue = [], current = null, stop = false, generating = false;

  const due = (list = cards) => list.filter((c) => (c.due || 0) <= Date.now());
  const decks = () => {
    const m = new Map();
    for (const c of cards) { const d = m.get(c.deck) || { name: c.deck, total: 0, due: 0 }; d.total++; if ((c.due || 0) <= Date.now()) d.due++; m.set(c.deck, d); }
    return [...m.values()].sort((a, b) => b.due - a.due || a.name.localeCompare(b.name));
  };

  async function load() { cards = await db.all("cards"); render(); }
  function render() {
    const d = due();
    $("stDue").textContent = d.length; $("stTotal").textContent = cards.length;
    $("stReview").disabled = !d.length;
    $("stReview").textContent = d.length ? `Review ${d.length} due card${d.length > 1 ? "s" : ""}` : "Nothing due right now";
    $("stDecks").innerHTML = decks().map((k) => `<li><span>${esc(k.name)}<small>${k.total} card${k.total === 1 ? "" : "s"} · ${k.due} due</small></span><button class="mini" data-deck-review="${esc(k.name)}" ${k.due ? "" : "disabled"}>Review</button><button class="mini" data-deck-quiz="${esc(k.name)}">Quiz</button><button class="del" data-deck-del="${esc(k.name)}" aria-label="Delete deck"><svg><use href="#i-x"/></svg></button></li>`).join("") || `<li><span class="hint">No flashcards yet. Make some above.</span></li>`;
    const have = new Set(cards.map((c) => c.deck));
    $("stPacks").innerHTML = PACKS.map((p) => `<li><span>${esc(p.name)}<small>${p.cards.length} cards</small></span>${have.has(p.name) ? `<button class="mini" disabled>Added</button>` : canPack(p) ? `<button class="mini" data-pack="${esc(p.id)}">Add</button>` : `<button class="mini prem" data-packlock="${esc(p.id)}">Premium</button>`}</li>`).join("");
    const docs = getDocs();
    const cur = $("stSource").value;
    $("stSource").innerHTML = `<option value="topic">A topic</option><option value="paste">Text I paste</option>` + docs.map((x) => `<option value="doc:${esc(x.id)}">File: ${esc(x.name)}</option>`).join("");
    if ([...$("stSource").options].some((o) => o.value === cur)) $("stSource").value = cur;
    srcChanged();
  }
  function srcChanged() {
    const v = $("stSource").value;
    $("stTopicWrap").hidden = v !== "topic"; $("stTextWrap").hidden = v !== "paste";
  }

  function open(prefill) {
    $("study").hidden = false; showHome();
    load().then(() => {
      if (prefill) { $("stSource").value = "paste"; srcChanged(); $("stText").value = prefill.text || ""; $("stDeck").value = prefill.deck || ""; $("stText").scrollIntoView({ block: "center" }); }
    });
  }
  function close() { stop = true; voice.stop(); $("study").hidden = true; }
  function showHome() { $("stHome").hidden = false; $("stCardView").hidden = true; render(); }

  function startReview(list) {
    queue = [...list].sort(() => Math.random() - 0.5);
    if (!queue.length) return;
    $("stHome").hidden = true; $("stCardView").hidden = false;
    next();
  }
  function next() {
    current = queue.shift();
    if (!current) {
      $("stQ").textContent = "All done for now!"; $("stA").textContent = `Come back later for the next review. ${due().length ? due().length + " still due." : ""}`;
      $("stA").hidden = false; $("stShow").hidden = true; $("stGrades").hidden = true; $("stLeft").textContent = "";
      return;
    }
    $("stDeckName").textContent = current.deck;
    $("stQ").textContent = current.q; $("stA").textContent = current.a;
    $("stA").hidden = true; $("stShow").hidden = false; $("stGrades").hidden = true;
    $("stLeft").textContent = `${queue.length + 1} left`;
    document.querySelectorAll("#stGrades [data-g]").forEach((b) => (b.querySelector("small").textContent = preview(current, +b.dataset.g)));
  }
  async function grade(g) {
    if (!current) return;
    const upd = schedule(current, g);
    cards = cards.map((c) => (c.id === upd.id ? upd : c));
    await db.put("cards", upd);
    onReview && onReview(g);
    if (g === 0) queue.push(upd);
    next();
  }

  async function make(e) {
    e.preventDefault();
    if (generating) { stop = true; return; }
    const src = $("stSource").value, count = parseInt($("stCount").value, 10);
    let text = "", topic = "", deck = $("stDeck").value.trim();
    if (src === "topic") { topic = $("stTopic").value.trim(); if (!topic) return msg("Type a topic first."); deck = deck || topic; }
    else if (src === "paste") { text = $("stText").value.trim(); if (text.length < 80) return msg("Paste a bit more text (a paragraph or more)."); deck = deck || "My notes"; }
    else {
      const d = getDocs().find((x) => "doc:" + x.id === src);
      if (!d) return;
      text = d.chunks.map((c) => c.text).join("\n\n"); deck = deck || d.name.replace(/\.[a-z0-9]+$/i, "");
    }
    msg("Waking up the brain…");
    if (!(await ensureModel())) return msg("Download a brain first: Settings → Brain → Download & start.");
    generating = true; stop = false; $("stGen").textContent = "Stop";
    try {
      const made = await generateCards({ llm, text, topic, count, shouldStop: () => stop, onProgress: (p) => msg(`Making flashcards… ${Math.round(p * 100)}%`) });
      const now = Date.now();
      const fresh = made.map((c) => ({ id: uid(), deck, q: c.q, a: c.a, created: now, due: now, ease: 2.5, reps: 0, interval: 0 }));
      for (const c of fresh) await db.put("cards", c);
      cards.push(...fresh);
      msg(fresh.length ? `Made ${fresh.length} flashcards in “${deck}”. ${topic ? "They came from the AI's own knowledge, so check anything important." : "Check them as you review: tap Again on any that look wrong, or delete the deck."}` : "Couldn't make cards from that. Try a bigger model or different text.");
      render();
    } catch (err) { msg("Something went wrong: " + (err.message || err)); }
    finally { generating = false; $("stGen").textContent = "Make flashcards"; }
  }
  const msg = (t) => ($("stProg").textContent = t);

  // events
  $("studyClose").addEventListener("click", close);
  $("stSource").addEventListener("change", srcChanged);
  $("stMake").addEventListener("submit", make);
  $("stReview").addEventListener("click", () => startReview(due()));
  $("stShow").addEventListener("click", () => { $("stA").hidden = false; $("stShow").hidden = true; $("stGrades").hidden = false; });
  $("stGrades").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) grade(+b.dataset.g); });
  $("stSpeak").addEventListener("click", () => { voice.unlock(); voice.speak($("stA").hidden ? $("stQ").textContent : $("stQ").textContent + ". " + $("stA").textContent); });
  $("stExit").addEventListener("click", showHome);
  $("stPacks").addEventListener("click", async (e) => {
    if (e.target.closest("[data-packlock]")) { packGate(); return; }
    const b = e.target.closest("[data-pack]"); if (!b) return;
    const p = PACKS.find((x) => x.id === b.dataset.pack); if (!p) return;
    b.disabled = true; b.textContent = "Adding…";
    const now = Date.now();
    const fresh = p.cards.map(([q, a]) => ({ id: uid(), deck: p.name, q, a, created: now, due: now, ease: 2.5, reps: 0, interval: 0, pack: p.id }));
    for (const c of fresh) await db.put("cards", c);
    cards.push(...fresh); render();
  });
  $("stDecks").addEventListener("click", async (e) => {
    const r = e.target.closest("[data-deck-review]"), q = e.target.closest("[data-deck-quiz]"), d = e.target.closest("[data-deck-del]");
    if (r) startReview(due(cards.filter((c) => c.deck === r.dataset.deckReview)));
    if (q) {
      const list = cards.filter((c) => c.deck === q.dataset.deckQuiz).sort(() => Math.random() - 0.5).slice(0, 6);
      close(); onQuiz(`Quiz me with 3 multiple-choice questions (A–D) using these facts. Ask one question at a time and wait for my answer:\n` + list.map((c) => `- ${c.q} → ${c.a}`).join("\n"));
    }
    if (d) {
      if (d.dataset.sure !== "1") { d.dataset.sure = "1"; d.innerHTML = "?"; return; }
      const name = d.dataset.deckDel;
      for (const c of cards.filter((x) => x.deck === name)) await db.del("cards", c.id);
      cards = cards.filter((x) => x.deck !== name); render();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ($("study").hidden || $("stCardView").hidden) return;
    if (e.key === " " && !$("stShow").hidden) { e.preventDefault(); $("stShow").click(); }
    if (!$("stGrades").hidden && ["1", "2", "3", "4"].includes(e.key)) grade(+e.key - 1);
  });

  document.addEventListener("premium-change", () => { if (!$("study").hidden) render(); });
  return { open, load, dueCount: () => due().length, all: () => cards, randomCard: () => cards[Math.floor(Math.random() * cards.length)] };
}
