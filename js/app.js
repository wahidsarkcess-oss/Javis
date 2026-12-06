import { db, uid } from "./db.js";
import { llm, buildMessages, tok } from "./llm.js";
import { extractText, chunk, search as searchDocs, parts as docParts, targetDocs } from "./docs.js";
import { detect, icsURL, localInput, suggestMemory } from "./tools.js";
import { webSearch, wantsWeb } from "./web.js";
import { voice, SentenceSpeaker } from "./voice.js";
import { enableCalls, disableCalls, notify, isStandalone, pushSupported } from "./push.js";
import { initStudy } from "./study.js";
import { readPhoto } from "./ocr.js";
import { collectBriefing, briefingPrompt } from "./briefing.js";
import { createStats, dayKey } from "./stats.js";
import { renderToday } from "./today.js";
import { initExam } from "./exam.js";
import { initCalc } from "./drugcalc.js";
import { saveBackup, readBackup, restore } from "./backup.js";
import { runOnboarding } from "./onboard.js";
import { initLock, makePin, biometricAvailable, registerBiometric } from "./lock.js";
import { initWriting } from "./writing.js";
import { CONFIG, WHATS_NEW } from "./config.js";
import { initPremium } from "./premium.js";
import { moments, detectEvent, callOpener, daysUntil } from "./proactive.js";
const BRAND = CONFIG.APP_NAME, ASST = CONFIG.ASSISTANT_DEFAULT;
setTimeout(() => document.getElementById("splash")?.classList.add("out"), 6000); // never get stuck on the splash

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const X = '<svg><use href="#i-x"/></svg>';

// ---------------- state ----------------
const S = { name: CONFIG.ASSISTANT_DEFAULT, about: "", speak: false, voice: "", rate: 1.02, model: "", web: false, tavily: "", useFiles: true, lang: "English", user: "", theme: "auto", accent: "#4c8dff", lock: { on: false, after: 60 }, style: "balanced", lowMem: false, proactive: true };
const STYLES = { short: ["Keep answers brief: 1–4 sentences unless the user asks for more.", 300], balanced: ["Be clear and concise; use short paragraphs or bullet lists when helpful.", 640], detailed: ["Give thorough, well-structured answers with headings or bullet points where useful.", 1000] };
const ACCENTS = [["#4c8dff", "Blue"], ["#0fb5a6", "Teal"], ["#7c5cff", "Violet"], ["#f0506e", "Rose"], ["#f2a20c", "Amber"], ["#6b7a90", "Slate"]];
let chats = [], chat = null, docs = [], memories = [], notes = [], timers = [];
let events = [], followups = [], nudged = [], lastActiveBefore = 0, lastNudgeAt = 0;
let busy = false, webNext = false, pushInfo = null, study = null, exam = null, calc = null, pendingRestore = null, lockUI = null, writing = null, premium = null;
const stats = createStats(db);
const LANG = { English: "en", French: "fr", Twi: "en", Hausa: "en", Ewe: "en" };
const saveS = () => db.setKV("settings", S);

// ---------------- markdown ----------------
function inline(s) {
  return s.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, "$1<em>$2</em>").replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, "$1<em>$2</em>");
}
function md(src) {
  return String(src).split(/```/).map((p, i) => {
    if (i % 2) return "<pre><code>" + esc(p.replace(/^[a-z0-9+-]*\n/i, "")) + "</code></pre>";
    return esc(p).trim().split(/\n{2,}/).filter(Boolean).map((b) => {
      const lines = b.split("\n");
      if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) return "<ul>" + lines.map((l) => "<li>" + inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, "")) + "</li>").join("") + "</ul>";
      return "<p>" + lines.map((l) => inline(l.replace(/^#{1,6}\s+(.*)$/, "**$1**"))).join("<br>") + "</p>";
    }).join("");
  }).join("");
}

// ---------------- status ----------------
function setStatus(text, state) { $("statusText").textContent = text; $("dot").className = "dot" + (state ? " " + state : ""); }
function applyName() {
  const n = S.name.trim() || ASST;
  $("title").textContent = n; $("callName").textContent = n; document.title = n;
  $("input").placeholder = "Message " + n;
}

// ---------------- chats ----------------
async function newChat(title = "New chat") {
  const blank = chats.find((c) => !c.msgs.length && c.title === "New chat");
  if (blank && title === "New chat") { chat = blank; renderChat(); renderChatList(); return chat; }
  chat = { id: uid(), title, created: Date.now(), updated: Date.now(), msgs: [] };
  chats.unshift(chat);
  await db.put("chats", chat);
  renderChat(); renderChatList();
  return chat;
}
async function saveChat(c = chat) {
  c.updated = Date.now();
  if (c.title === "New chat") { const u = c.msgs.find((m) => m.role === "user"); if (u) c.title = u.content.slice(0, 42) + (u.content.length > 42 ? "…" : ""); }
  await db.put("chats", c);
  renderChatList();
}
function openChat(id) {
  const c = chats.find((x) => x.id === id);
  if (!c) return;
  chat = c; db.setKV("current", id);
  renderChat(); renderChatList(); closeAll();
}
function renderChatList() {
  const q = $("chatSearch").value.trim().toLowerCase();
  const list = [...chats].sort((a, b) => b.updated - a.updated).filter((c) => !q || c.title.toLowerCase().includes(q) || c.msgs.some((m) => m.content.toLowerCase().includes(q)));
  const day = 864e5, start = new Date().setHours(0, 0, 0, 0);
  const group = (c) => (c.updated >= start ? "Today" : c.updated >= start - day ? "Yesterday" : c.updated >= start - 7 * day ? "This week" : "Earlier");
  let last = "", html = "";
  for (const c of list) {
    const g = group(c);
    if (g !== last) { html += `<h4>${g}</h4>`; last = g; }
    html += `<div class="ci${chat && c.id === chat.id ? " on" : ""}"><button data-open="${esc(c.id)}">${esc(c.title)}</button><button class="del" data-delchat="${esc(c.id)}" aria-label="Delete chat">${X}</button></div>`;
  }
  $("chatList").innerHTML = html || `<p class="hint">${q ? "No chats match." : "No chats yet."}</p>`;
}

// ---------------- messages ----------------
function cardHTML(m, i) {
  const c = m.card;
  if (c.kind === "timer") {
    const t = timers.find((x) => x.id === c.id);
    return `<div class="card"><div class="big" data-timer="${esc(c.id)}">${t ? fmt(t.ends - Date.now()) : "Done"}</div><div class="hint">${esc(c.label)}</div></div>`;
  }
  if (c.kind === "reminder") {
    const when = c.when ? localInput(new Date(c.when)) : localInput(new Date(Date.now() + 36e5));
    return `<div class="card" data-rem="${i}"><input class="field rtitle" value="${esc(c.title)}" aria-label="Reminder"><input class="field rwhen" type="datetime-local" value="${when}" aria-label="When"><div class="row"><a class="btn pri" href="#" data-ics="${i}">Add to iPhone Calendar</a></div><p class="hint">Calendar alerts work even when the app is closed.</p></div>`;
  }
  if (c.kind === "nudge") {
    return c.done ? "" : `<div class="row nudge-acts">${c.actions.map(([label, act], k) => `<button class="mini${k === 0 ? " go" : ""}" data-nudge="${esc(act)}" data-i="${i}">${esc(label)}</button>`).join("")}</div>`;
  }
  if (c.kind === "ocr") {
    return `<div class="ocr" data-ocrbox="${i}">${esc(c.text)}</div><div class="row"><button class="mini" data-ocr="read" data-i="${i}">Read aloud</button><button class="mini" data-ocr="explain" data-i="${i}">Explain</button><button class="mini" data-ocr="cards" data-i="${i}">Make flashcards</button><button class="mini" data-ocr="save" data-i="${i}">Save to my files</button><button class="mini" data-ocr="more" data-i="${i}">Show all</button></div>`;
  }
  return "";
}
function bubble(m, i) {
  if (m.role === "user") return `<div class="msg user">${esc(m.content)}</div>` + (m.event
    ? `<div class="suggest">Add <q>${esc(m.event.title)}</q> on ${esc(new Date(m.event.date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }))} to your countdown? <button class="mini" data-ev="yes" data-i="${i}">Yes</button><button class="mini" data-ev="no" data-i="${i}">No</button></div>`
    : "") + (m.suggest
    ? `<div class="suggest">Remember <q>${esc(m.suggest)}</q>? <button class="mini" data-sug="yes" data-i="${i}">Yes</button><button class="mini" data-sug="no" data-i="${i}">No</button></div>`
    : `<div class="urow"><button class="mini" data-remember="${i}">Remember</button></div>`);
  const srcs = (m.sources || []).map((s, k) => s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">[${k + 1}] ${esc(s.title)}</a>` : `<span>${esc(s.name)}${s.page ? " · p." + esc(s.page) : ""}</span>`).join("");
  return `<div class="msg bot">${md(m.card?.kind === "ocr" ? m.content.split("\n\n")[0] : m.content)}${m.card ? cardHTML(m, i) : ""}${srcs ? `<div class="srcs">${srcs}</div>` : ""}<div class="meta"><button class="mini" data-copy="${i}">Copy</button><button class="mini" data-say="${i}">Speak</button>${chat && i === chat.msgs.length - 1 && i > 0 && chat.msgs[i - 1].role === "user" && !m.card ? `<button class="mini" data-retry>Retry</button><button class="mini" data-follow="${i}">${m.followed ? "I'll quiz you tomorrow" : "Quiz me tomorrow"}</button>` : ""}</div></div>`;
}
function renderChat() {
  const el = $("chat");
  el.querySelectorAll(".msg,.urow,.note,.suggest").forEach((n) => n.remove());
  const msgs = chat ? chat.msgs : [];
  $("empty").hidden = msgs.length > 0;
  el.insertAdjacentHTML("beforeend", msgs.map(bubble).join(""));
  el.scrollTop = el.scrollHeight;
}
function noteInChat(html) { $("chat").insertAdjacentHTML("beforeend", `<p class="note">${html}</p>`); $("chat").scrollTop = $("chat").scrollHeight; }
async function botSay(content, extra = {}) {
  chat.msgs.push({ role: "assistant", content, ts: Date.now(), ...extra });
  await saveChat(); renderChat();
  if (S.speak) voice.speak(content);
}

// ---------------- prompt ----------------
// Kept identical between messages (date only, no clock time, no search results) so the
// engine can reuse work from the previous turn and answer faster.
function systemPrompt({ voiceMode = false, summary = "" } = {}) {
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const n = S.name.trim() || ASST;
  let p = `You are ${n}, a capable, warm personal assistant running privately on the user's phone. Today is ${today}.`;
  p += voiceMode ? " You are on a live voice call: reply in one to three short, natural spoken sentences. No lists, headings, emojis or Markdown." : " " + (STYLES[S.style] || STYLES.balanced)[0] + " Use simple Markdown.";
  p += " If you don't know something, say so instead of guessing.";
  p += ` App tools the user can type: "remind me to … at 5pm", "set a timer for 10 minutes", "note: …", "remember that …". Point them to these when relevant. You can't send messages, call or open other apps.`;
  if (S.user) p += ` The user's name is ${S.user}.`;
  if (S.lang && S.lang !== "English") p += ` Always reply in ${S.lang}${S.lang === "Twi" ? " (Akan)" : ""}. If you don't know a word in ${S.lang}, use a simple English word instead.`;
  if (S.about.trim()) p += `\n\nAbout the user: ${S.about.trim()}`;
  if (memories.length) p += "\n\nThings the user asked you to remember:\n" + memories.slice(-20).map((m) => "- " + m.text).join("\n");
  if (summary) p += "\n\nSummary of the earlier part of this conversation:\n" + summary;
  return p;
}
function withSources(text, src) {
  if (!src.text) return text;
  return src.kind === "web"
    ? `Web search results:\n${src.text}\n\nUsing these results (cite like [1], [2]; say so if they don't answer it), reply to: ${text}`
    : `Excerpts from my files:\n${src.text}\n\nAnswer from these excerpts when relevant and name the file. If they don't contain the answer, say so. My message: ${text}`;
}

// ---------------- model ----------------
async function ensureModel(onStatus) {
  if (llm.loadedId) return true;
  if (!llm.lib) return false;
  if (!(await llm.cached(S.model))) return false;
  onStatus && onStatus("Waking up…");
  await loadModel(S.model);
  return !!llm.loadedId;
}
async function loadModel(id, extra) {
  $("loadBtn").disabled = true;
  const m = llm.available.find((x) => x.id === id);
  try {
    await llm.load(id, (r) => {
      extra && extra(r);
      const pct = Math.round((r.progress || 0) * 100);
      $("bar").style.width = pct + "%"; $("progText").textContent = r.text || "";
      setStatus(`Loading ${pct}%`, "busy");
    });
    setStatus("Warming up…", "busy");
    await llm.warmUp();
    setTimeout(() => { if (llm.loadedId) llm.clearCrashes(); }, 120000);
    setStatus(m ? m.name : "Ready", "on");
    $("progText").textContent = "Ready. Works offline from now on."; $("bar").style.width = "100%";
    $("helloSub").textContent = "Ready. Ask me anything, or tap + for tools.";
    markCached(id, true);
  } catch (e) {
    console.error(e);
    setStatus("Load failed", "");
    $("progText").textContent = "Couldn't start this model: " + (e?.message || e) + ". Try a smaller one, or close other apps and retry.";
  } finally { $("loadBtn").disabled = false; }
}
function markCached(id, on) { document.querySelectorAll(".model").forEach((el) => { if (el.querySelector("input").value === id) el.classList.toggle("cached", on); }); }
async function initModels() {
  setStatus("Checking…", "busy");
  const r = await llm.init();
  if (!r.ok) {
    if (r.reason === "gpu") {
      $("gpuWarn").innerHTML = `<div class="warn"><b>This browser can't run the AI.</b><p class="hint">Use Safari on iOS 26 or newer (Settings → General → Software Update). Other iPhone browsers, like Chrome, don't support it.</p></div>`;
      $("helloSub").textContent = `This browser can't run on-device AI. Open ${BRAND} in Safari on iOS 26 or newer.`;
      setStatus("Not supported", "");
    } else { $("models").innerHTML = `<p class="hint">Couldn't load the AI library. Connect to the internet once and reopen the app.</p>`; setStatus("Offline", ""); }
    $("models").innerHTML = r.reason === "gpu" ? "" : $("models").innerHTML;
    $("loadBtn").disabled = true;
    return;
  }
  if (!llm.available.some((m) => m.id === S.model)) S.model = (llm.available.find((m) => m.rec) || llm.available[0]).id;
  const cached = await Promise.all(llm.available.map((m) => llm.cached(m.id)));
  $("models").innerHTML = llm.available.map((m, i) => `<label class="model${cached[i] ? " cached" : ""}"><input type="radio" name="model" value="${esc(m.id)}" ${m.id === S.model ? "checked" : ""}><b>${esc(m.name)}</b><span class="tag${m.rec ? " rec" : ""}">${esc(m.tag)}</span><small>${esc(m.note)}${m.mb ? ` Needs about ${(m.mb / 1024).toFixed(1)} GB of memory.` : ""}</small></label>`).join("");
  if (llm.crashedId) {
    // Safe start: don't load the brain automatically, or the crash just repeats.
    const bad = llm.available.find((m) => m.id === llm.crashedId), smaller = llm.smaller(llm.crashedId);
    if (!S.lowMem) { S.lowMem = llm.lowMemory = true; $("lowMemIn").checked = true; saveS(); }
    crashOffer = { bad, smaller };
    const msg = `iOS closed the app because the brain (${bad ? bad.name : "AI"}) used too much memory. I've turned on Low-memory mode.${smaller ? ` If it happens again, switch to ${smaller.name}.` : ""} Close other apps before loading.`;
    $("progText").textContent = msg;
    $("helloSub").textContent = "Safe start: the brain wasn't loaded automatically.";
    setStatus("Safe start", "");
    showCrashCard();
    return;
  }
  if (cached[llm.available.findIndex((m) => m.id === S.model)]) loadModel(S.model);
  else { setStatus("No model yet", ""); $("helloSub").textContent = "Your chats never leave this iPhone. Open settings to download a brain for me."; }
}

// ---------------- answering ----------------
async function gatherSources(text) {
  const out = { text: "", kind: "", list: [], status: "" };
  const big = llm.ctx >= 4096;
  if (S.web && (webNext || wantsWeb(text))) {
    try {
      const r = await webSearch(text.replace(/^(?:search|google|look up|lookup|web)\s*(?:for)?\s*/i, ""), S.tavily.trim());
      const res = r.results.slice(0, big ? 4 : 2);
      if (res.length) {
        out.kind = "web"; out.list = res.map((x) => ({ title: x.title, url: x.url })); out.status = `Searched ${r.via}`;
        out.text = res.map((x, i) => `[${i + 1}] ${x.title}\n${x.text.slice(0, big ? 900 : 500)}`).join("\n\n");
        return out;
      }
    } catch (e) { out.status = "Web search failed (" + (e.message || e) + "), answering offline"; }
  }
  if (S.useFiles && docs.length) {
    const hits = searchDocs(docs, text, big ? 4 : 2);
    if (hits.length) {
      out.kind = "files";
      const seen = new Set();
      out.list = hits.filter((h) => { const k = h.name + h.page; if (seen.has(k)) return false; seen.add(k); return true; }).map((h) => ({ name: h.name, page: h.page }));
      out.text = hits.map((h, i) => `From "${h.name}"${h.page ? ` (page ${h.page})` : ""}:\n${h.text.slice(0, big ? 1000 : 600)}${big && i < 2 && h.next ? "\n" + h.next : ""}`).join("\n\n");
      out.status = out.status || "Used your files";
    }
  }
  return out;
}

async function generate(c, text, { voiceMode = false, onText } = {}) {
  const src = await gatherSources(text);
  const system = systemPrompt({ voiceMode, summary: c.summary?.text || "" });
  const from = c.summary?.upto || 0;
  const history = c.msgs.slice(from).filter((m) => m.content && (m.role === "user" || m.role === "assistant")).map((m) => ({ role: m.role, content: m.content }));
  const last = history[history.length - 1];
  if (last && last.role === "user") last.content = withSources(last.content, src);
  const maxTokens = voiceMode ? 220 : (STYLES[S.style] || STYLES.balanced)[1];
  const messages = buildMessages(system, history, llm.ctx, maxTokens + 80);
  const reply = await llm.chat(messages, onText, { maxTokens });
  showSpeed();
  if (!voiceMode && !call.on) setTimeout(() => maybeSummarize(c), 400);
  return { reply: reply || "…", src };
}

// "Summarise my pharmacology notes" → read the whole file in parts, then combine.
function summariseRequest(text) {
  if (!docs.length) return null;
  const m = text.match(/^(?:please\s+)?(?:summari[sz]e|give me (?:a )?summary of|key points (?:of|from|in)|main points (?:of|from|in))\b\s*(.*)$/i);
  if (!m) return null;
  const rest = m[1] || "";
  const t = targetDocs(docs, rest);
  if (t.length === 1) return t[0];
  if (/\b(?:my|the|this) (?:file|document|notes|pdf)\b/i.test(rest) || !rest.trim()) return docs.at(-1);
  return t.length < docs.length ? t[0] : null;
}
async function summariseFile(c, doc) {
  busy = true; setGen(true);
  const div = document.createElement("div");
  div.className = "msg bot typing";
  $("chat").appendChild(div); $("chat").scrollTop = $("chat").scrollHeight;
  try {
    const ps = docParts(doc, llm.ctx >= 4096 ? 2400 : 1200, 8);
    const notes = [];
    for (let i = 0; i < ps.length; i++) {
      div.innerHTML = `<p class="hint">Reading “${esc(doc.name)}”: part ${i + 1} of ${ps.length}…</p>`;
      const n = await llm.chat([{ role: "system", content: "You summarise study material accurately." }, { role: "user", content: `List the key facts in this part of "${doc.name}" as 3–6 short bullet points. Only use facts from the text.\n\n${ps[i]}` }], null, { maxTokens: 220, temperature: 0.2 });
      notes.push(n);
    }
    const reply = await llm.chat([{ role: "system", content: systemPrompt() }, { role: "user", content: `Combine these notes into one clear summary of "${doc.name}" with a one-line overview, then the key points as bullets grouped under short headings. Don't add facts that aren't in the notes.\n\n${notes.join("\n\n")}` }],
      (t) => { div.innerHTML = md(t) + '<span class="tail"></span>'; }, { maxTokens: 700, temperature: 0.3 });
    c.msgs.push({ role: "assistant", content: reply || "…", ts: Date.now(), sources: [{ name: doc.name, page: "" }] });
    await saveChat(c);
    if (S.speak) voice.speak(reply);
  } catch (e) {
    c.msgs.push({ role: "assistant", content: "_Couldn't summarise the file: " + (e.message || e) + "_", ts: Date.now() });
    await saveChat(c);
  } finally { busy = false; setGen(false); if (chat === c) renderChat(); }
}

// Long chats: fold older messages into a short running summary so nothing important is lost.
async function maybeSummarize(c) {
  if (busy || call.on || !llm.loadedId) return;
  const from = c.summary?.upto || 0;
  const msgs = c.msgs.slice(from).filter((m) => m.content);
  const used = msgs.reduce((a, m) => a + tok(m.content), 0);
  if (used < llm.ctx * 0.5 || msgs.length < 10) return;
  const keep = 6;
  const cut = c.msgs.length - keep;
  const older = c.msgs.slice(from, cut).filter((m) => m.content && (m.role === "user" || m.role === "assistant"));
  if (older.length < 4) return;
  const transcript = older.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 600)}`).join("\n");
  const prev = c.summary?.text ? `Earlier summary: ${c.summary.text}\n\n` : "";
  try {
    const text = await llm.chat([
      { role: "system", content: "You write compact conversation summaries." },
      { role: "user", content: `${prev}Summarise this conversation in under 120 words. Keep facts about the user, decisions, names, numbers, dates and open questions.\n\n${transcript.slice(-6000)}` },
    ], null, { maxTokens: 220, temperature: 0.2 });
    if (text) { c.summary = { text, upto: cut }; await db.put("chats", c); }
  } catch {}
}
function showSpeed() {
  if (!llm.lastSpeed) return;
  const m = llm.available.find((x) => x.id === llm.loadedId);
  setStatus(`${m ? m.name : "Ready"} · ${Math.round(llm.lastSpeed)} tok/s`, "on");
}

async function handleTool(it, text) {
  chat.msgs.push({ role: "user", content: text, ts: Date.now() });
  if (it.type === "remember") {
    memories.push({ id: uid(), text: it.text, created: Date.now() }); await db.put("memories", memories.at(-1)); renderMemories();
    return botSay(`Got it, I'll remember: **${it.text}**`);
  }
  if (it.type === "memories") return botSay(memories.length ? "Here's what I remember about you:\n\n" + memories.map((m) => "- " + m.text).join("\n") : "I don't have anything saved yet. Say “remember that …” to teach me.");
  if (it.type === "note") { notes.unshift({ id: uid(), text: it.text, created: Date.now() }); await db.put("notes", notes[0]); renderNotes(); return botSay(`Saved to your notes: **${it.text}**`); }
  if (it.type === "notes") return botSay(notes.length ? "Your notes:\n\n" + notes.slice(0, 20).map((n) => "- " + n.text).join("\n") : "You don't have any notes yet. Type “note: …” to add one.");
  if (it.type === "time") return botSay(`It's **${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}**.`);
  if (it.type === "date") return botSay(`Today is **${new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}**.`);
  if (it.type === "calc") return botSay(`${it.expr} = **${it.value.toLocaleString(undefined, { maximumFractionDigits: 10 })}**`);
  if (it.type === "timer") {
    const t = addTimer(it.seconds, it.label);
    return botSay(`Timer set for **${fmtLong(it.seconds)}**. Keep the app open so I can alert you; for anything important, use a reminder instead.`, { card: { kind: "timer", id: t.id, label: fmtLong(it.seconds) } });
  }
  if (it.type === "reminder") {
    const whenTxt = it.when ? it.when.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "";
    return botSay(it.when ? `Here's your reminder for **${whenTxt}**. Tap below to add it to your iPhone Calendar with an alert.` : "When should I remind you? Pick a time below, then add it to your Calendar.", { card: { kind: "reminder", title: it.text, when: it.when ? it.when.toISOString() : null } });
  }
}

// ---------------- proactive ----------------
async function addEvent(title, date) {
  events.push({ id: uid(), title, date });
  events.sort((a, b) => new Date(a.date) - new Date(b.date));
  await db.setKV("events", events); renderEvents();
}
function proactiveCtx() {
  const now = new Date();
  const cards = study ? study.all() : [];
  const fresh = docs.filter((d) => now - d.added < 2 * 864e5).sort((a, b) => b.added - a.added)[0];
  const mentioned = fresh && chats.some((c) => c.msgs.some((m) => m.role === "user" && m.ts > fresh.added));
  return {
    name: S.user, now, events: events.filter((e) => daysUntil(e.date) >= 0), followups, due: study ? study.dueCount() : 0, totalCards: cards.length,
    today: stats.today(), streak: stats.streak(), reminder: nextReminder(), newDoc: mentioned ? null : fresh,
    lastActive: lastActiveBefore, briefedToday: briefedOn === dayKey(),
  };
}
let briefedOn = "";
let crashOffer = null;
function showCrashCard() {
  if (!crashOffer) return;
  const { bad, smaller } = crashOffer;
  const again = llm.crashCount >= 2;
  $("chat").insertAdjacentHTML("beforeend", `<div class="msg bot crash-card"><p><b>The app closed unexpectedly.</b> Your iPhone ran out of memory running ${esc(bad ? bad.name : "the brain")}. To stop it happening again, the brain wasn't loaded this time, and Low-memory mode is now on.</p>
    <p>${again && smaller ? `It has happened ${llm.crashCount} times, so I recommend the smaller brain.` : "Close other apps (swipe them away), then choose:"}</p>
    <div class="row">${smaller ? `<button class="mini${again ? " go" : ""}" data-crash="smaller">Use ${esc(smaller.name)} (${smaller.mb ? "~" + (smaller.mb / 1024).toFixed(1) + " GB" : "lighter"})</button>` : ""}<button class="mini${again ? "" : " go"}" data-crash="retry">Load ${esc(bad ? bad.name : "it")} in low-memory mode</button></div></div>`);
  $("chat").scrollTop = $("chat").scrollHeight;
}
async function runProactive(reason = "open") {
  if (!S.proactive || busy || !chat || call.on) return;
  if (reason !== "push" && Date.now() - lastNudgeAt < 2 * 3600e3) return;
  const list = moments(proactiveCtx()).filter((m) => m.score >= 40 && !nudged.includes(m.id));
  const top = list[0];
  if (!top) return;
  lastNudgeAt = Date.now(); db.setKV("lastNudgeAt", lastNudgeAt);
  nudged = [...nudged, top.id].slice(-80); db.setKV("nudged", nudged);
  const last = chat.msgs.at(-1);
  if (last && last.card?.kind === "nudge") chat.msgs.pop(); // replace an unanswered nudge
  chat.msgs.push({ role: "assistant", content: top.text, ts: Date.now(), card: { kind: "nudge", actions: top.actions } });
  await saveChat(); renderChat();
  if (S.speak) voice.speak(top.text);
}
async function doAction(act) {
  if (act === "later") return;
  if (act === "review") { study.open(); setTimeout(() => { if (!$("stReview").disabled) $("stReview").click(); }, 200); return; }
  if (act === "exam") return exam.open();
  if (act === "study") return study.open();
  if (act === "briefing") return briefingInChat();
  if (act.startsWith("ask:")) return send(act.slice(4));
  if (act.startsWith("quiz:")) {
    const f = followups.find((x) => x.id === act.slice(5));
    if (f) { f.done = true; await db.setKV("followups", followups); send(`Quiz me with 3 multiple-choice questions (A–D) about: ${f.topic}. Ask one question at a time and wait for my answer.`); }
  }
}
function renderEvents() {
  const el = $("evList"); if (!el) return;
  const up = events.filter((e) => daysUntil(e.date) >= 0);
  el.innerHTML = up.map((e) => `<li><span>${esc(e.title)}<small>${new Date(e.date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${daysUntil(e.date) === 0 ? "today" : daysUntil(e.date) === 1 ? "tomorrow" : "in " + daysUntil(e.date) + " days"}</small></span><button class="del" data-delev="${esc(e.id)}" aria-label="Remove">${X}</button></li>`).join("") || `<li><span class="hint">No exams or deadlines yet. Mention one in a chat (“my exam is on 12 January”) or add it here.</span></li>`;
}

// ---------------- today ----------------
function nextReminder() {
  let best = null;
  for (const c of chats) for (const m of c.msgs) if (m.card?.kind === "reminder" && m.card.when) {
    const w = new Date(m.card.when);
    if (w > new Date() && (!best || w < best.when)) best = { title: m.card.title, when: w };
  }
  return best;
}
async function openToday() {
  closeAll();
  const exams = (await db.getKV("exams", [])) || [];
  const top = S.proactive ? moments(proactiveCtx()).filter((m) => m.score >= 40)[0] : null;
  $("todayBody").innerHTML = renderToday({ esc, name: S.user, assistant: S.name.trim() || ASST, stats, cards: study.all(), reminder: nextReminder(), lastExam: exams[0], events: events.filter((e) => daysUntil(e.date) >= 0).slice(0, 3), top, daysUntil });
  $("today").hidden = false;
  db.setKV("todaySeen", dayKey());
}

// ---------------- briefing ----------------
async function briefing({ spoken = false, onText } = {}) {
  const data = collectBriefing({ chats, notes, memories, study });
  const prompt = briefingPrompt(data, S.name.trim() || ASST, spoken);
  const sys = systemPrompt({ voiceMode: spoken });
  return llm.chat([{ role: "system", content: sys }, { role: "user", content: prompt }], onText, { maxTokens: spoken ? 260 : 400, temperature: 0.6 });
}
async function briefingInChat() {
  if (busy || !premium.require("briefing")) return;
  briefedOn = dayKey(); db.setKV("briefedOn", briefedOn);
  if (!chat) await newChat();
  chat.msgs.push({ role: "user", content: "Daily briefing", ts: Date.now() });
  await saveChat(); renderChat();
  if (!(await ensureModel((s) => setStatus(s, "busy")))) { noteInChat("No brain loaded yet. Open settings and tap “Download &amp; start”."); return; }
  busy = true; setGen(true);
  const div = document.createElement("div"); div.className = "msg bot typing"; $("chat").appendChild(div);
  const c = chat;
  try {
    const reply = await briefing({ onText: (t) => { div.innerHTML = md(t) + '<span class="tail"></span>'; $("chat").scrollTop = $("chat").scrollHeight; } });
    c.msgs.push({ role: "assistant", content: reply || "…", ts: Date.now() });
    await saveChat(c);
    if (S.speak) voice.speak(reply);
  } catch (e) { c.msgs.push({ role: "assistant", content: "_Couldn't make the briefing: " + (e.message || e) + "_", ts: Date.now() }); await saveChat(c); }
  finally { busy = false; setGen(false); if (chat === c) renderChat(); }
}

// ---------------- photos ----------------
async function photo(file) {
  if (!chat) await newChat();
  const n = document.createElement("p"); n.className = "note"; n.textContent = "Reading your photo…";
  $("chat").appendChild(n); $("chat").scrollTop = $("chat").scrollHeight;
  try {
    const r = await readPhoto(file, (t) => (n.textContent = t));
    n.remove();
    if (!r.text || r.text.length < 3) return noteInChat("I couldn't find any text in that photo. Try a sharper, well-lit photo of printed text.");
    chat.msgs.push({ role: "user", content: "[Photo]", ts: Date.now() });
    await botSay(`Here's the text from your photo${r.confidence < 60 ? " (it was hard to read, so some words may be wrong)" : ""}:\n\n${r.text}`, { card: { kind: "ocr", text: r.text } });
  } catch (e) { n.textContent = "Couldn't read the photo: " + (e.message || e); }
}
async function addDocText(name, text) {
  const chunks = chunk(text);
  if (!chunks.length) throw new Error("No text");
  const d = { id: uid(), name, size: text.length, added: Date.now(), chars: text.length, chunks };
  docs.push(d); await db.put("docs", d); renderDocs(); renderPills();
  return d;
}

async function send(text) {
  text = (text || "").trim();
  if (!text || busy) return;
  voice.unlock(); audioUnlock();
  if (!chat) await newChat();
  if (/^(?:(?:give me |start )?(?:my |the )?(?:daily |morning )?briefing|brief me)\b/i.test(text)) return briefingInChat();
  if (/^(?:open )?(?:study|flashcards?|review (?:my )?(?:flash)?cards)$/i.test(text)) return study.open();
  const it = detect(text);
  if (it) return handleTool(it, text);

  const sug = suggestMemory(text, memories.map((m) => m.text));
  let ev = detectEvent(text);
  if (ev && events.some((e) => e.title.toLowerCase() === ev.title.toLowerCase() && e.date.slice(0, 10) === ev.date.slice(0, 10))) ev = null;
  chat.msgs.push({ role: "user", content: text, ts: Date.now(), ...(sug ? { suggest: sug } : {}), ...(ev ? { event: ev } : {}) });
  db.setKV("lastActive", Date.now());
  await saveChat(); renderChat();
  const ok = await ensureModel((s) => setStatus(s, "busy"));
  if (!ok) { noteInChat("No brain loaded yet. Open settings (gear, top right) and tap “Download &amp; start”."); return; }

  await answer(chat, text);
}
async function retryLast() {
  if (busy || !chat) return;
  const c = chat;
  if (c.msgs.at(-1)?.role === "assistant") c.msgs.pop();
  const u = c.msgs.at(-1);
  if (!u || u.role !== "user") return;
  await saveChat(c); renderChat();
  if (!(await ensureModel((s) => setStatus(s, "busy")))) return;
  await answer(c, u.content);
}
async function answer(c, text) {
  const sum = summariseRequest(text);
  if (sum) return summariseFile(c, sum);
  busy = true; setGen(true);
  const div = document.createElement("div");
  div.className = "msg bot typing";
  $("chat").appendChild(div); $("chat").scrollTop = $("chat").scrollHeight;
  try {
    const { reply, src } = await generate(c, text, {
      onText: (t) => {
        div.innerHTML = md(t) + '<span class="tail"></span>';
        const el = $("chat"); if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
      },
    });
    c.msgs.push({ role: "assistant", content: reply, ts: Date.now(), sources: src.list.length ? src.list : undefined });
    if (src.status && src.status.startsWith("Web search failed")) c.msgs.at(-1).content += `\n\n_${src.status}._`;
    await saveChat(c);
    if (S.speak) voice.speak(reply);
  } catch (e) {
    console.error(e);
    c.msgs.push({ role: "assistant", content: "_Something went wrong: " + (e.message || e) + "_", ts: Date.now() });
    await saveChat(c);
  } finally { busy = false; setGen(false); if (chat === c) renderChat(); }
}
function setGen(on) {
  document.body.classList.toggle("thinking", on);
  $("send").className = "round " + (on ? "stop" : "pri");
  $("send").setAttribute("aria-label", on ? "Stop" : "Send");
  $("send").innerHTML = `<svg><use href="#i-${on ? "stop" : "up"}"/></svg>`;
}

// ---------------- timers ----------------
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(ss).padStart(2, "0"); };
const fmtLong = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = Math.round(s % 60); return [h && h + " hr", m && m + " min", ss && ss + " sec"].filter(Boolean).join(" ") || "0 sec"; };
function addTimer(seconds, label) {
  const t = { id: uid(), label, ends: Date.now() + seconds * 1000 };
  timers.push(t); db.setKV("timers", timers); renderTimers();
  return t;
}
function renderTimers() {
  $("timers").innerHTML = timers.map((t) => `<span class="tmr" data-tid="${esc(t.id)}">${fmt(t.ends - Date.now())}<button aria-label="Cancel timer" data-cancel="${esc(t.id)}">${X}</button></span>`).join("");
}
function tick() {
  const now = Date.now();
  for (const t of [...timers]) {
    if (t.ends <= now) {
      timers = timers.filter((x) => x !== t); db.setKV("timers", timers);
      beep(3); notify("Time's up", "Your timer finished.");
      if (voice.canSpeak) voice.say("Time's up.");
      document.querySelectorAll(`[data-timer="${t.id}"]`).forEach((el) => (el.textContent = "Done"));
    }
  }
  for (const t of timers) {
    const left = fmt(t.ends - now);
    const pill = document.querySelector(`[data-tid="${t.id}"]`); if (pill) pill.firstChild.textContent = left;
    document.querySelectorAll(`[data-timer="${t.id}"]`).forEach((el) => (el.textContent = left));
  }
  if (!timers.length && $("timers").innerHTML) renderTimers();
}
let actx = null;
function audioUnlock() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch {} }
function beep(n = 1, freq = 880) {
  if (!actx) return;
  for (let i = 0; i < n; i++) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
    const t0 = actx.currentTime + i * 0.45;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    o.start(t0); o.stop(t0 + 0.4);
  }
}

// ---------------- files ----------------
async function addFiles(files, fromChat) {
  for (const f of files) {
    $("fileBarWrap").hidden = false; $("fileBar").style.width = "0";
    $("fileMsg").textContent = `Reading ${f.name}…`;
    if (fromChat) noteInChat(`Reading ${esc(f.name)}…`);
    try {
      const text = await extractText(f, (p) => ($("fileBar").style.width = Math.round(p * 100) + "%"));
      const chunks = chunk(text);
      if (!text.trim() || !chunks.length) throw new Error("No readable text found (it may be a scanned PDF)");
      const d = { id: uid(), name: f.name, size: f.size, added: Date.now(), chars: text.length, chunks };
      docs.push(d); await db.put("docs", d);
      $("fileMsg").textContent = `Added ${f.name}.`;
      if (fromChat) { if (!chat) await newChat(); await botSay(`I've read **${f.name}** (${Math.round(text.length / 1000)}k characters). Ask me anything about it.`); }
    } catch (e) {
      $("fileMsg").textContent = `Couldn't read ${f.name}: ${e.message || e}`;
      if (fromChat) noteInChat(`Couldn't read ${esc(f.name)}: ${esc(e.message || e)}`);
    }
    $("fileBar").style.width = "100%";
  }
  setTimeout(() => ($("fileBarWrap").hidden = true), 800);
  renderDocs(); renderPills();
}
function renderDocs() {
  $("docList").innerHTML = docs.map((d) => `<li><span>${esc(d.name)}<small>${Math.round(d.chars / 1000)}k characters · ${new Date(d.added).toLocaleDateString()}</small></span><button class="del" data-deldoc="${esc(d.id)}" aria-label="Remove file">${X}</button></li>`).join("") || `<li><span class="hint">No files yet.</span></li>`;
}
function renderMemories() {
  $("memList").innerHTML = memories.map((m) => `<li><span>${esc(m.text)}</span><button class="del" data-delmem="${esc(m.id)}" aria-label="Forget">${X}</button></li>`).join("") || `<li><span class="hint">Nothing remembered yet.</span></li>`;
}
function renderNotes() {
  $("noteList").innerHTML = notes.map((n) => `<li><span>${esc(n.text)}<small>${new Date(n.created).toLocaleString()}</small></span><button class="del" data-delnote="${esc(n.id)}" aria-label="Delete note">${X}</button></li>`).join("") || `<li><span class="hint">No notes yet. Type “note: …” in a chat.</span></li>`;
}
function renderPills() {
  let h = "";
  if (S.web) h += `<button class="pill" id="webPill" aria-pressed="${webNext}"><svg><use href="#i-globe"/></svg>Web search</button>`;
  if (docs.length) h += `<button class="pill" id="filePill" aria-pressed="${S.useFiles}"><svg><use href="#i-file"/></svg>My files (${docs.length})</button>`;
  $("pills").innerHTML = h;
}

// ---------------- voice call ----------------
const call = { on: false, paused: false, t0: 0, timer: null, ring: null, chat: null };
function showCall(incoming, line) {
  $("call").hidden = false;
  $("callIncoming").hidden = !incoming; $("callActive").hidden = incoming;
  $("callType").hidden = true;
  $("callStatus").textContent = incoming ? "Incoming call…" : "Connecting…";
  $("callCap").textContent = line || "";
  $("callTime").textContent = incoming ? "mobile" : "00:00";
}
function openIncoming(line, mode = "") {
  if (call.on) return;
  call.mode = mode; call.context = "";
  if (!mode && S.proactive) { const o = callOpener(moments(proactiveCtx()), S.user); line = o.line; call.context = o.context; }
  call.line = line || (mode === "briefing" ? "Good morning! Ready for your briefing?" : "Hey, got a minute? I wanted to check in.");
  showCall(true, call.line);
  audioUnlock();
  clearInterval(call.ring);
  call.ring = setInterval(() => beep(2, 660), 2200); beep(2, 660);
}
async function startCall(opening, mode = "") {
  clearInterval(call.ring);
  if (call.on) return;
  voice.unlock(); audioUnlock();
  call.on = true; call.paused = false;
  try { call.wake = await navigator.wakeLock?.request("screen"); } catch {}
  showCall(false, "");
  call.t0 = Date.now();
  call.timer = setInterval(() => ($("callTime").textContent = fmt(Date.now() - call.t0)), 1000);
  call.chat = { id: uid(), summary: call.context ? { text: call.context, upto: 0 } : undefined, title: "Voice call · " + new Date().toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), created: Date.now(), updated: Date.now(), msgs: [] };
  const ready = await ensureModel((s) => ($("callStatus").textContent = s));
  if (!call.on) return;
  if (!ready) {
    $("callStatus").textContent = "No brain downloaded";
    $("callCap").textContent = "Open Settings → Brain and tap “Download & start” first.";
    await voice.say("I need my brain downloaded first. Open settings and tap download.");
    return;
  }
  if (mode === "briefing") await briefingCall();
  else if (opening) await jarvisSays(opening);
  else await jarvisSays(pick(["Hey! What's up?", "I'm here. What can I do for you?", "Hi, I'm listening."]));
  if (!voice.canListen) { $("callType").hidden = false; $("callStatus").textContent = "Type to talk"; return; }
  loop();
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
async function jarvisSays(text) {
  call.chat.msgs.push({ role: "assistant", content: text, ts: Date.now() });
  setCallState("speaking"); $("callStatus").textContent = "Speaking"; $("callCap").textContent = text;
  await voice.say(text);
}
async function briefingCall() {
  briefedOn = dayKey(); db.setKV("briefedOn", briefedOn);
  setCallState("thinking"); $("callStatus").textContent = "Preparing your briefing…";
  const sp = new SentenceSpeaker();
  try {
    const text = await briefing({ spoken: true, onText: (t) => { if (!call.on) return; $("callCap").textContent = t; setCallState("speaking"); $("callStatus").textContent = "Speaking"; sp.feed(t); } });
    call.chat.msgs.push({ role: "assistant", content: text, ts: Date.now() });
    await sp.feed(text, true);
  } catch { await jarvisSays("Good morning! I couldn't put your briefing together, but I'm here if you need me."); }
}
function setCallState(s) { document.body.classList.remove("listening", "thinking", "speaking"); if (s) document.body.classList.add(s); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Keeps listening until you speak. iPhone's speech recognition often stops on its own
// after a moment of silence, so it simply restarts; the call never hangs up by itself.
async function loop() {
  let quiet = Date.now(), fails = 0;
  while (call.on) {
    if (call.paused) { setCallState(""); $("callStatus").textContent = "Paused · tap Resume to talk"; await sleep(400); quiet = Date.now(); continue; }
    await sleep(350); // let the speaker finish so it doesn't hear itself
    if (!call.on || call.paused) continue;
    setCallState("listening"); $("callStatus").textContent = "Listening…";
    let heard = "";
    const t0 = Date.now();
    try { heard = await voice.listen({ onPartial: (t) => ($("callCap").textContent = t) }); fails = 0; }
    catch (e) {
      fails++;
      const blocked = /not-allowed|service-not-allowed/.test(e.message);
      if (blocked || fails >= 4) {
        $("callType").hidden = false; $("callStatus").textContent = "Mic unavailable, type instead";
        $("callCap").textContent = blocked ? `Allow microphone and speech recognition for ${BRAND} in iPhone Settings.` : "Voice input keeps failing here. You can type instead.";
        setCallState(""); return;
      }
      await sleep(700 * fails); continue; // brief hiccup: try again
    }
    if (!call.on) break;
    if (call.paused) continue;
    if (!heard) {
      if (Date.now() - t0 < 1200) await sleep(500); // recogniser stopped instantly: don't spin
      if (Date.now() - quiet > 90000) { // 90 s of silence: pause instead of hanging up
        call.paused = true; $("muteCall").classList.add("paused"); $("muteCall").querySelector("span").textContent = "Resume";
        $("callCap").textContent = "Still there? Tap Resume when you want to keep talking.";
      }
      continue;
    }
    await callTurn(heard);
    quiet = Date.now();
  }
}
async function callTurn(heard) {
  call.chat.msgs.push({ role: "user", content: heard, ts: Date.now() });
  $("callCap").textContent = heard;
  if (/^(?:ok(?:ay)?[, ]+)?(?:bye|goodbye|bye for now|bye bye|end (?:the )?call|hang up|that'?s all(?: for now)?)[.!\s]*$/i.test(heard.trim())) { await jarvisSays("Bye for now!"); endCall(); return; }
  setCallState("thinking"); $("callStatus").textContent = "Thinking…";
  const sp = new SentenceSpeaker();
  try {
    const { reply } = await generate(call.chat, heard, {
      voiceMode: true,
      onText: (t) => { if (!call.on) return; $("callCap").textContent = t; setCallState("speaking"); $("callStatus").textContent = "Speaking"; sp.feed(t); },
    });
    call.chat.msgs.push({ role: "assistant", content: reply, ts: Date.now() });
    await sp.feed(reply, true);
  } catch (e) { await voice.say("Sorry, something went wrong."); }
}
async function endCall() {
  clearInterval(call.ring); clearInterval(call.timer);
  const was = call.on;
  call.on = false; call.paused = false;
  try { await call.wake?.release(); } catch {} call.wake = null;
  voice.stopListening(); voice.stop(); llm.stop(); setCallState("");
  $("call").hidden = true;
  if (was && call.chat && call.chat.msgs.some((m) => m.role === "user")) {
    chats.unshift(call.chat); await db.put("chats", call.chat); renderChatList();
  }
}

// ---------------- sheet / drawer ----------------
function closeAll() { $("sheet").classList.remove("open"); $("drawer").classList.remove("open"); $("scrim").classList.remove("open"); $("toolsMenu").hidden = true; }
function openSheet(tab = "brain") { closeAll(); showTab(tab); $("sheet").classList.add("open"); $("scrim").classList.add("open"); }
function showTab(tab) {
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  document.querySelectorAll(".pane").forEach((p) => (p.hidden = p.dataset.pane !== tab));
}
function fillVoices() {
  $("voiceIn").innerHTML = `<option value="">Default</option>` + voice.voices().map((v) => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === S.voice ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("");
}
function showPush() {
  if (!pushInfo) { $("callKeys").hidden = true; return; }
  $("callKeys").hidden = false;
  $("kPub").textContent = pushInfo.keys.publicKey; $("kPriv").textContent = pushInfo.keys.privateKey; $("kSub").textContent = pushInfo.subscription;
  $("enableCalls").textContent = "Refresh calls setup";
}
function twoTap(btn, label, fn) {
  if (btn.dataset.sure !== "1") { btn.dataset.sure = "1"; const old = btn.innerHTML; btn.textContent = label; setTimeout(() => { if (btn.isConnected && btn.dataset.sure === "1") { btn.dataset.sure = ""; btn.innerHTML = old; } }, 3000); return; }
  btn.dataset.sure = ""; fn();
}

// ---------------- events ----------------
function bind() {
  $("send").addEventListener("click", () => {
    if (busy) { llm.stop(); return; }
    const v = $("input").value; $("input").value = ""; grow(); send(v);
  });
  $("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover:hover)").matches) { e.preventDefault(); $("send").click(); } });
  $("input").addEventListener("input", grow);
  $("sugs").addEventListener("click", (e) => { const b = e.target.closest(".sug"); if (!b) return; if (b.dataset.fill) { $("input").value = b.dataset.fill; grow(); $("input").focus(); } else send(b.textContent); });

  $("chat").addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-retry]")) { retryLast(); return; }
    const cr = t.closest("[data-crash]");
    if (cr && crashOffer) {
      const id = cr.dataset.crash === "smaller" && crashOffer.smaller ? crashOffer.smaller.id : crashOffer.bad?.id || S.model;
      S.model = id; saveS(); crashOffer = null; t.closest(".crash-card").remove();
      noteInChat("Loading the brain… keep the app open.");
      await loadModel(id);
      if (llm.loadedId) { noteInChat("Ready. If the app closes again, choose a smaller brain in Settings → Brain."); }
      return;
    }
    const nd = t.closest("[data-nudge]");
    if (nd) { const m = chat.msgs[+nd.dataset.i]; m.card.done = true; await saveChat(); renderChat(); doAction(nd.dataset.nudge); return; }
    const evb = t.closest("[data-ev]");
    if (evb) {
      const m = chat.msgs[+evb.dataset.i];
      if (evb.dataset.ev === "yes" && m.event) { await addEvent(m.event.title, m.event.date); }
      delete m.event; await saveChat(); renderChat(); return;
    }
    const fl = t.closest("[data-follow]");
    if (fl) {
      const i = +fl.dataset.follow, m = chat.msgs[i], u = chat.msgs[i - 1];
      if (m.followed) return;
      const due = new Date(); due.setDate(due.getDate() + 1); due.setHours(7, 0, 0, 0);
      followups.push({ id: uid(), topic: u.content.replace(/\s+/g, " ").slice(0, 90), due: due.toISOString(), done: false });
      await db.setKV("followups", followups.slice(-60));
      m.followed = true; await saveChat(); fl.textContent = "I'll quiz you tomorrow"; return;
    }
    const sg = t.closest("[data-sug]");
    if (sg) {
      const m = chat.msgs[+sg.dataset.i];
      if (sg.dataset.sug === "yes" && m.suggest) { memories.push({ id: uid(), text: m.suggest, created: Date.now() }); await db.put("memories", memories.at(-1)); renderMemories(); }
      delete m.suggest; await saveChat(); renderChat();
      return;
    }
    const o = t.closest("[data-ocr]");
    if (o) {
      const m = chat.msgs[+o.dataset.i], txt = m.card.text;
      if (o.dataset.ocr === "read") { voice.unlock(); voice.speak(txt); }
      if (o.dataset.ocr === "explain") send("Explain the text from my photo simply, then list the key points.");
      if (o.dataset.ocr === "cards") study.open({ text: txt, deck: "Photo notes" });
      if (o.dataset.ocr === "more") { const box = document.querySelector(`[data-ocrbox="${o.dataset.i}"]`); box.classList.toggle("full"); o.textContent = box.classList.contains("full") ? "Show less" : "Show all"; }
      if (o.dataset.ocr === "save") { try { await addDocText("Photo " + new Date().toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), txt); o.textContent = "Saved"; o.disabled = true; } catch { o.textContent = "Couldn't save"; } }
      return;
    }
    const c = t.closest("[data-copy]"), s = t.closest("[data-say]"), r = t.closest("[data-remember]"), ics = t.closest("[data-ics]");
    if (c) { try { await navigator.clipboard.writeText(chat.msgs[+c.dataset.copy].content); c.textContent = "Copied"; } catch { c.textContent = "Couldn't copy"; } setTimeout(() => (c.textContent = "Copy"), 1500); }
    if (s) { voice.unlock(); voice.speak(chat.msgs[+s.dataset.say].content); }
    if (r) {
      const text = chat.msgs[+r.dataset.remember].content.slice(0, 300);
      memories.push({ id: uid(), text, created: Date.now() }); await db.put("memories", memories.at(-1)); renderMemories();
      r.textContent = "Remembered"; r.disabled = true;
    }
    if (ics) {
      e.preventDefault();
      const card = ics.closest(".card");
      const title = card.querySelector(".rtitle").value.trim() || "Reminder";
      const when = new Date(card.querySelector(".rwhen").value);
      if (isNaN(when)) { card.querySelector(".hint").textContent = "Pick a date and time first."; return; }
      const m = chat.msgs[+ics.dataset.ics]; m.card.title = title; m.card.when = when.toISOString(); saveChat();
      const a = document.createElement("a");
      a.href = icsURL(title, when); a.download = "reminder.ics"; document.body.appendChild(a); a.click(); a.remove();
      card.querySelector(".hint").textContent = "Opening Calendar… tap Add to save it.";
    }
  });

  $("toolsBtn").addEventListener("click", (e) => { e.stopPropagation(); $("toolsMenu").hidden = !$("toolsMenu").hidden; });
  document.addEventListener("click", (e) => { if (!e.target.closest("#toolsMenu,#toolsBtn")) $("toolsMenu").hidden = true; });
  $("toolsMenu").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tool]"); if (!b) return;
    $("toolsMenu").hidden = true;
    const fills = { timer: "Set a timer for ", reminder: "Remind me to ", note: "Note: ", quiz: "Quiz me with 3 multiple-choice questions on " };
    if (b.dataset.tool === "file") { $("fileIn").dataset.chat = "1"; $("fileIn").click(); }
    else if (b.dataset.tool === "photo") $("photoIn").click();
    else if (b.dataset.tool === "today") openToday();
    else if (b.dataset.tool === "exam") exam.open();
    else if (b.dataset.tool === "calc") calc.open();
    else if (b.dataset.tool === "write") writing.open();
    else if (b.dataset.tool === "study") study.open();
    else if (b.dataset.tool === "briefing") briefingInChat();
    else if (b.dataset.tool === "call") startCall();
    else { $("input").value = fills[b.dataset.tool]; grow(); $("input").focus(); }
  });
  $("fileIn").addEventListener("change", () => { const f = [...$("fileIn").files]; const fromChat = $("fileIn").dataset.chat === "1"; $("fileIn").dataset.chat = ""; $("fileIn").value = ""; if (f.length) addFiles(f, fromChat); });
  $("photoIn").addEventListener("change", () => { const f = $("photoIn").files[0]; $("photoIn").value = ""; if (f) photo(f); });
  $("openStudy").addEventListener("click", () => { closeAll(); study.open(); });
  $("openToday").addEventListener("click", openToday);
  $("openExam").addEventListener("click", () => { closeAll(); exam.open(); });
  $("openCalc").addEventListener("click", () => { closeAll(); calc.open(); });
  $("openWrite").addEventListener("click", () => { closeAll(); writing.open(); });

  // look & lock
  $("themeSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-theme]"); if (b) { S.theme = b.dataset.theme; saveS(); applyLook(); } });
  $("swatches").addEventListener("click", (e) => { const b = e.target.closest("[data-acc]"); if (!b) return; if (b.dataset.acc !== ACCENTS[0][0] && !premium.require("accent")) return; S.accent = b.dataset.acc; saveS(); applyLook(); });
  $("lockIn").addEventListener("change", () => {
    if ($("lockIn").checked) { $("pinForm").hidden = false; $("pin1").focus(); }
    else { S.lock = { on: false, after: S.lock.after ?? 60 }; saveS(); showLockOpts(); $("lockMsg").textContent = "App lock is off."; }
  });
  $("pinCancel").addEventListener("click", () => { $("pinForm").hidden = true; $("pin1").value = $("pin2").value = ""; showLockOpts(); });
  $("pinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const a = $("pin1").value, b = $("pin2").value;
    if (!/^\d{4,6}$/.test(a)) { $("lockMsg").textContent = "Use 4 to 6 digits."; return; }
    if (a !== b) { $("lockMsg").textContent = "The two passcodes don't match."; return; }
    const p = await makePin(a);
    S.lock = { ...S.lock, on: true, salt: p.salt, hash: p.hash, len: a.length, after: S.lock.after ?? 60 };
    saveS(); $("pin1").value = $("pin2").value = ""; $("pinForm").hidden = true; showLockOpts();
    $("lockMsg").textContent = "Passcode saved. You'll be asked for it when you come back.";
  });
  $("changePin").addEventListener("click", () => { $("pinForm").hidden = false; $("pin1").focus(); });
  $("bioBtn").addEventListener("click", async () => {
    if (S.lock.bio) { S.lock = { ...S.lock, bio: null }; saveS(); showLockOpts(); $("lockMsg").textContent = "Face ID unlock turned off."; return; }
    try { const id = await registerBiometric(S.name || ASST); S.lock = { ...S.lock, bio: id }; saveS(); showLockOpts(); $("lockMsg").textContent = "Face ID unlock is on."; }
    catch (err) { $("lockMsg").textContent = "Couldn't set up Face ID here: " + (err.message || err); }
  });
  $("lockAfter").addEventListener("change", () => { S.lock = { ...S.lock, after: +$("lockAfter").value }; saveS(); });
  $("lockNow").addEventListener("click", () => { closeAll(); lockUI.lock(false); });
  $("stExam").addEventListener("click", () => { $("study").hidden = true; exam.open(); });
  $("todayClose").addEventListener("click", () => ($("today").hidden = true));
  $("todayBody").addEventListener("click", (e) => {
    const g = e.target.closest("[data-goal]");
    if (g) { stats.goal = Math.max(5, Math.min(200, stats.goal + +g.dataset.goal)); openToday(); return; }
    const tn = e.target.closest("[data-tnudge]");
    if (tn) { $("today").hidden = true; doAction(tn.dataset.tnudge); return; }
    if (e.target.closest("#tAddEv")) { $("today").hidden = true; openSheet("you"); setTimeout(() => $("evTitle").focus(), 300); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act;
    if (act === "chat") { $("today").hidden = true; return; }
    if (act === "review") { $("today").hidden = true; study.open(); setTimeout(() => $("stReview").click(), 150); }
    if (act === "briefing") { $("today").hidden = true; briefingInChat(); }
    if (act === "exam") { $("today").hidden = true; exam.open(); }
    if (act === "calc") { $("today").hidden = true; calc.open(); }
    if (act === "photo") { $("today").hidden = true; $("photoIn").click(); }
    if (act === "call") { $("today").hidden = true; startCall(); }
  });

  // backup
  $("backupBtn").addEventListener("click", async () => {
    $("backupMsg").textContent = "Preparing backup…";
    try {
      const r = await saveBackup(db);
      $("backupMsg").textContent = r.cancelled ? "Backup cancelled." : `Backup ready: ${r.counts.chats} chats, ${r.counts.cards} flashcards, ${r.counts.docs} files, ${r.counts.notes} notes. ${r.how === "share" ? "Choose “Save to Files” to keep it." : "Check your Downloads/Files."}`;
    } catch (e) { $("backupMsg").textContent = "Couldn't make the backup: " + (e.message || e); }
  });
  $("restoreBtn").addEventListener("click", () => $("restoreIn").click());
  $("restoreIn").addEventListener("change", async () => {
    const f = $("restoreIn").files[0]; $("restoreIn").value = "";
    if (!f) return;
    try {
      pendingRestore = await readBackup(f);
      const c = Object.fromEntries(Object.entries(pendingRestore.stores).map(([k, v]) => [k, v.length]));
      $("restoreInfo").textContent = `Backup from ${new Date(pendingRestore.exported).toLocaleString()}: ${c.chats || 0} chats, ${c.cards || 0} flashcards, ${c.docs || 0} files, ${c.notes || 0} notes, ${c.memories || 0} memories.`;
      $("restoreConfirm").hidden = false; $("backupMsg").textContent = "";
    } catch (e) { $("backupMsg").textContent = e.message || "Couldn't read that file."; }
  });
  const doRestore = async (mode) => {
    if (!pendingRestore) return;
    $("backupMsg").textContent = "Restoring…";
    try { await restore(db, pendingRestore, mode); $("backupMsg").textContent = "Restored. Reloading…"; setTimeout(() => location.reload(), 600); }
    catch (e) { $("backupMsg").textContent = "Restore failed: " + (e.message || e); }
  };
  $("restoreReplace").addEventListener("click", () => twoTap($("restoreReplace"), "Tap again: this replaces everything", () => doRestore("replace")));
  $("restoreMerge").addEventListener("click", () => doRestore("merge"));
  $("rerunOnboard").addEventListener("click", () => { closeAll(); startOnboarding(); });
  $("addFile").addEventListener("click", () => { $("fileIn").dataset.chat = ""; $("fileIn").click(); });

  $("pills").addEventListener("click", (e) => {
    if (e.target.closest("#webPill")) { webNext = !webNext; renderPills(); }
    if (e.target.closest("#filePill")) { S.useFiles = !S.useFiles; saveS(); renderPills(); }
  });
  $("timers").addEventListener("click", (e) => { const b = e.target.closest("[data-cancel]"); if (b) { timers = timers.filter((t) => t.id !== b.dataset.cancel); db.setKV("timers", timers); renderTimers(); } });

  $("openDrawer").addEventListener("click", () => { closeAll(); renderChatList(); $("drawer").classList.add("open"); $("scrim").classList.add("open"); });
  $("closeDrawer").addEventListener("click", closeAll);
  $("scrim").addEventListener("click", closeAll);
  $("newChat").addEventListener("click", async () => { await newChat(); db.setKV("current", chat.id); closeAll(); $("input").focus(); });
  $("chatSearch").addEventListener("input", renderChatList);
  $("chatList").addEventListener("click", async (e) => {
    const o = e.target.closest("[data-open]"), d = e.target.closest("[data-delchat]");
    if (o) openChat(o.dataset.open);
    if (d) twoTap(d, "Delete?", async () => {
      const id = d.dataset.delchat; chats = chats.filter((c) => c.id !== id); await db.del("chats", id);
      if (chat && chat.id === id) { chat = chats[0] || null; if (!chat) await newChat(); renderChat(); }
      renderChatList();
    });
  });

  $("openSettings").addEventListener("click", () => openSheet("brain"));
  $("statusChip").addEventListener("click", () => openSheet("brain"));
  $("closeSettings").addEventListener("click", closeAll);
  $("tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
  $("models").addEventListener("change", (e) => { if (e.target.name === "model") { S.model = e.target.value; saveS(); } });
  $("loadBtn").addEventListener("click", () => loadModel(S.model));
  $("lowMemIn").addEventListener("change", async () => {
    S.lowMem = llm.lowMemory = $("lowMemIn").checked; saveS();
    if (llm.loadedId) { const id = llm.loadedId; await llm.reset(); $("progText").textContent = "Restarting the brain with the new memory setting…"; loadModel(id); }
  });
  $("styleIn").addEventListener("change", () => { S.style = $("styleIn").value; saveS(); });
  $("proIn").addEventListener("change", () => { S.proactive = $("proIn").checked; saveS(); });
  $("evForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("evTitle").value.trim(), d = $("evDate").value;
    if (!t || !d) return;
    await addEvent(t, new Date(d + "T00:00:00").toISOString());
    $("evTitle").value = ""; $("evDate").value = "";
  });
  $("evList").addEventListener("click", async (e) => { const b = e.target.closest("[data-delev]"); if (b) { events = events.filter((x) => x.id !== b.dataset.delev); await db.setKV("events", events); renderEvents(); } });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { db.setKV("lastActive", Date.now()); return; }
    setTimeout(() => runProactive("return"), 800);
  });
  $("delBtn").addEventListener("click", () => twoTap($("delBtn"), "Tap again to remove", async () => {
    try { await llm.remove(S.model); markCached(S.model, false); if (!llm.loadedId) setStatus("No model yet", ""); $("progText").textContent = "Removed from this phone."; $("bar").style.width = "0"; }
    catch (e) { $("progText").textContent = "Couldn't remove: " + (e.message || e); }
  }));

  $("nameIn").addEventListener("input", () => { S.name = $("nameIn").value; applyName(); saveS(); });
  $("langIn").addEventListener("change", () => { S.lang = $("langIn").value; saveS(); applyLang(); });
  $("aboutIn").addEventListener("input", () => { S.about = $("aboutIn").value; saveS(); });
  $("memForm").addEventListener("submit", async (e) => { e.preventDefault(); const v = $("memIn").value.trim(); if (!v) return; memories.push({ id: uid(), text: v, created: Date.now() }); await db.put("memories", memories.at(-1)); $("memIn").value = ""; renderMemories(); });
  $("memList").addEventListener("click", async (e) => { const b = e.target.closest("[data-delmem]"); if (b) { memories = memories.filter((m) => m.id !== b.dataset.delmem); await db.del("memories", b.dataset.delmem); renderMemories(); } });
  $("noteForm").addEventListener("submit", async (e) => { e.preventDefault(); const v = $("noteIn").value.trim(); if (!v) return; notes.unshift({ id: uid(), text: v, created: Date.now() }); await db.put("notes", notes[0]); $("noteIn").value = ""; renderNotes(); });
  $("noteList").addEventListener("click", async (e) => { const b = e.target.closest("[data-delnote]"); if (b) twoTap(b, "?", async () => { notes = notes.filter((n) => n.id !== b.dataset.delnote); await db.del("notes", b.dataset.delnote); renderNotes(); }); });
  $("docList").addEventListener("click", async (e) => { const b = e.target.closest("[data-deldoc]"); if (b) twoTap(b, "?", async () => { docs = docs.filter((d) => d.id !== b.dataset.deldoc); await db.del("docs", b.dataset.deldoc); renderDocs(); renderPills(); }); });

  $("speakIn").addEventListener("change", () => { S.speak = $("speakIn").checked; saveS(); if (S.speak) voice.unlock(); });
  $("voiceIn").addEventListener("change", () => { S.voice = voice.voiceURI = $("voiceIn").value; saveS(); voice.unlock(); voice.speak("Hello, this is my voice."); });
  $("rateIn").addEventListener("change", () => { S.rate = voice.rate = parseFloat($("rateIn").value); saveS(); voice.unlock(); voice.speak("This is how fast I talk."); });
  $("webIn").addEventListener("change", () => { S.web = $("webIn").checked; saveS(); renderPills(); });
  $("tavilyIn").addEventListener("change", () => { S.tavily = $("tavilyIn").value.trim(); saveS(); });

  $("enableCalls").addEventListener("click", async () => {
    $("callMsg").textContent = "";
    if (!premium.require("calls")) return;
    if (!isStandalone()) { $("callMsg").textContent = "Open the app from its Home Screen icon first (Share → Add to Home Screen), then tap this again."; return; }
    try {
      const r = await enableCalls(pushInfo && pushInfo.keys);
      pushInfo = r; await db.setKV("push", r); showPush();
      $("callMsg").textContent = "Notifications are on. Now add the three secrets below to GitHub (steps in the README), then test from the Actions tab.";
    } catch (e) { $("callMsg").textContent = e.message || String(e); }
  });
  $("disableCalls").addEventListener("click", () => twoTap($("disableCalls"), "Tap again to turn off", async () => {
    try { await disableCalls(); } catch {}
    pushInfo = null; await db.setKV("push", null); showPush(); $("enableCalls").textContent = "Enable calls on this iPhone";
    $("callMsg").textContent = "Calls are off on this iPhone.";
  }));
  $("testCall").addEventListener("click", () => { closeAll(); openIncoming("This is what a call from me looks like. Answer to talk."); });
  document.querySelector(".pane[data-pane=voice]").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copyel]"); if (!b) return;
    try { await navigator.clipboard.writeText($(b.dataset.copyel).textContent); b.textContent = "Copied"; } catch { b.textContent = "Select & copy"; }
    setTimeout(() => (b.textContent = "Copy"), 1500);
  });

  $("answerCall").addEventListener("click", () => startCall(call.line, call.mode));
  $("declineCall").addEventListener("click", () => { clearInterval(call.ring); $("call").hidden = true; });
  $("endCall").addEventListener("click", endCall);
  $("startCall").addEventListener("click", () => startCall());
  $("muteCall").addEventListener("click", () => {
    call.paused = !call.paused;
    $("muteCall").classList.toggle("paused", call.paused);
    $("muteCall").querySelector("span").textContent = call.paused ? "Resume" : "Pause";
    if (call.paused) voice.stopListening();
  });
  $("callType").addEventListener("submit", async (e) => { e.preventDefault(); const v = $("callTypeIn").value.trim(); if (!v || !call.on) return; $("callTypeIn").value = ""; await callTurn(v); $("callStatus").textContent = "Type to talk"; setCallState(""); });

  // Dictate into the message box.
  if (voice.canListen) {
    $("mic").hidden = false;
    $("micHint").textContent = "Voice input uses Apple's speech recognition, which may send audio to Apple to turn it into text. Spoken replies use voices built into your iPhone and work offline.";
    $("mic").addEventListener("click", async () => {
      voice.unlock();
      if (document.body.classList.contains("dictating")) { voice.stopListening(); return; }
      const before = $("input").value;
      document.body.classList.add("dictating");
      try {
        const t = await voice.listen({ onPartial: (p) => { $("input").value = (before ? before + " " : "") + p; grow(); } });
        if (t) { const v = (before ? before + " " : "") + t; $("input").value = ""; grow(); send(v); }
      } catch { noteInChat(`Voice input isn't available. Allow the microphone and speech recognition for ${BRAND} in iPhone Settings, or use the keyboard's mic.`); }
      document.body.classList.remove("dictating");
    });
  } else $("micHint").textContent = "Voice input isn't available in this browser. Use the mic on your iPhone keyboard. Spoken replies still work.";

  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "open") handleURL(e.data.url); });
}
function applyLang() {
  voice.lang = LANG[S.lang] || "en";
  if (voice.canSpeak) fillVoices();
  const basic = ["Twi", "Hausa", "Ewe"].includes(S.lang);
  $("langHint").textContent = basic
    ? `${S.lang} support is basic: small phone models know little ${S.lang}, so expect mistakes and some English. iPhone has no ${S.lang} voice, so spoken replies use an English voice, and voice input understands English only.`
    : S.lang === "French" ? "Replies, voice and voice input will use French. Install a French voice in iPhone Settings → Accessibility → Spoken Content → Voices for the best sound." : "";
}
function showWhatsNew() {
  $("whatsnew").hidden = false;
  $("wnBody").innerHTML = `<div class="up-badge">Version ${esc(CONFIG.VERSION)}</div><h2>What's new in ${esc(BRAND)}</h2><ul class="wn-list">${WHATS_NEW.map((w) => `<li>${esc(w)}</li>`).join("")}</ul><button class="btn pri wide" id="wnOk">Got it</button>`;
  $("wnOk").onclick = () => { $("whatsnew").hidden = true; openToday(); };
}
function applyLook() {
  const r = document.documentElement;
  if (S.theme === "light" || S.theme === "dark") r.dataset.theme = S.theme; else delete r.dataset.theme;
  r.style.setProperty("--acc", S.accent || "#4c8dff");
  const dark = S.theme === "dark" || (S.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0b0d12" : "#f4f5f7";
  $("themeSeg").querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.theme === (S.theme || "auto"))));
  $("swatches").innerHTML = ACCENTS.map(([c, n]) => `<button data-acc="${c}" style="background:${c}" role="radio" aria-label="${n}" aria-checked="${c === S.accent}"></button>`).join("");
}
async function showLockOpts() {
  $("lockIn").checked = !!S.lock.on;
  $("lockOpts").hidden = !S.lock.on;
  $("lockAfter").value = String(S.lock.after ?? 60);
  const bio = await biometricAvailable();
  $("bioBtn").hidden = !bio;
  $("bioBtn").textContent = S.lock.bio ? "Turn off Face ID unlock" : "Also unlock with Face ID";
}
async function wipeAll() {
  try { localStorage.clear(); } catch {}
  await new Promise((res) => { const r = indexedDB.deleteDatabase("jarvis"); r.onsuccess = r.onerror = r.onblocked = res; });
  location.reload();
}
function startOnboarding() {
  runOnboarding({
    esc, S, saveS, llm, isStandalone,
    loadModel: (id, cb) => loadModel(id, cb),
    orbSVG: document.querySelector(".empty .orb svg").innerHTML.replace(/\bg1\b/g, "og1").replace(/\bg2\b/g, "og2"),
    onDone: async () => {
      await db.setKV("onboarded", true);
      $("nameIn").value = S.name; $("aboutIn").value = S.about; applyName();
      if (llm.available.length) markCachedAll();
      openToday();
    },
  });
}
async function markCachedAll() { for (const m of llm.available) markCached(m.id, await llm.cached(m.id)); document.querySelectorAll('.model input').forEach((i) => (i.checked = i.value === S.model)); }
function grow() { const t = $("input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 140) + "px"; }
function handleURL(href = location.href) {
  const u = new URL(href);
  if (u.searchParams.get("call") === "1") {
    openIncoming(u.searchParams.get("line") || "", u.searchParams.get("mode") || "");
    history.replaceState(null, "", u.pathname);
  } else if (u.searchParams.get("nudge") === "1") {
    history.replaceState(null, "", u.pathname);
    setTimeout(() => runProactive("push"), 600);
  }
}

// ---------------- start ----------------
async function start() {
  Object.assign(S, await db.getKV("settings", {}));
  S.lock = Object.assign({ on: false, after: 60 }, S.lock || {});
  lockUI = initLock({ getLock: () => S.lock, appName: () => esc(S.name.trim() || ASST), onWipe: wipeAll });
  if (S.lock.on) lockUI.lock();
  // Bring over chats from the first version of Jarvis.
  try {
    const old = JSON.parse(localStorage.getItem("jarvis.v1") || "null");
    if (old) {
      for (const k of ["name", "about", "speak", "voice", "model"]) if (old[k] !== undefined && !S[k]) S[k] = old[k];
      if (old.msgs?.length) await db.put("chats", { id: uid(), title: (old.msgs.find((m) => m.role === "user")?.content || "Earlier chat").slice(0, 42), created: Date.now(), updated: Date.now(), msgs: old.msgs });
      localStorage.removeItem("jarvis.v1"); saveS();
    }
  } catch {}
  [chats, docs, memories, notes] = await Promise.all([db.all("chats"), db.all("docs"), db.all("memories"), db.all("notes")]);
  memories.sort((a, b) => a.created - b.created); notes.sort((a, b) => b.created - a.created);
  timers = (await db.getKV("timers", [])) || [];
  events = (await db.getKV("events", [])) || []; events.sort((a, b) => new Date(a.date) - new Date(b.date)); followups = (await db.getKV("followups", [])) || []; nudged = (await db.getKV("nudged", [])) || [];
  lastActiveBefore = (await db.getKV("lastActive", 0)) || 0; lastNudgeAt = (await db.getKV("lastNudgeAt", 0)) || 0; briefedOn = (await db.getKV("briefedOn", "")) || "";
  db.setKV("lastActive", Date.now());
  pushInfo = await db.getKV("push", null);
  chats.sort((a, b) => b.updated - a.updated);
  const cur = await db.getKV("current", "");
  chat = chats.find((c) => c.id === cur) || chats[0] || null;
  if (!chat) await newChat();

  voice.voiceURI = S.voice; voice.rate = S.rate || 1.02; voice.lang = LANG[S.lang] || "en";
  llm.lowMemory = !!S.lowMem; $("lowMemIn").checked = !!S.lowMem; $("styleIn").value = S.style || "balanced"; $("proIn").checked = S.proactive !== false;
  $("langIn").value = S.lang || "English";
  $("nameIn").value = S.name; $("aboutIn").value = S.about; $("speakIn").checked = !!S.speak; $("rateIn").value = String(voice.rate);
  $("webIn").checked = !!S.web; $("tavilyIn").value = S.tavily || "";
  $("sugs").innerHTML = [["Brief me"], ["Explain a topic simply"], ["Quiz me", "Quiz me with 3 multiple-choice questions on "], ["Remind me…", "Remind me to "], ["Study"]]
    .map(([l, f]) => `<button class="sug"${f ? ` data-fill="${esc(f)}"` : ""}>${esc(l)}</button>`).join("");
  document.querySelector(".call .orb svg").innerHTML = document.querySelector(".empty .orb svg").innerHTML.replace(/\bg1\b/g, "cg1").replace(/\bg2\b/g, "cg2");
  applyName(); renderChat(); renderChatList(); renderDocs(); renderMemories(); renderNotes(); renderPills(); renderTimers(); showPush(); renderEvents();
  if (voice.canSpeak) { fillVoices(); speechSynthesis.addEventListener?.("voiceschanged", fillVoices); }
  if (!pushSupported()) $("callMsg").textContent = "Notifications need the app opened from its Home Screen icon (iOS 16.4 or newer).";
  await stats.load();
  premium = initPremium({ db, esc });
  await premium.load();
  study = initStudy({ db, uid, llm, ensureModel: () => ensureModel((s) => setStatus(s, "busy")), getDocs: () => docs, esc, voice, onQuiz: (t) => send(t), onReview: () => stats.bump("reviews"), canPack: (p) => p.free || premium.on, packGate: () => premium.show("packs") });
  await study.load();
  const examRaw = initExam({ db, esc, getCards: () => study.all(), onFinish: () => { stats.bump("exams"); study.load(); } });
  exam = { open: (d) => { if (premium.require("exam")) examRaw.open(d); } };
  calc = initCalc({ esc, onPractice: () => stats.bump("calc"), canPractice: () => premium.on, gate: () => premium.show("calcPractice") });
  const writingRaw = initWriting({
    esc, md, llm, ensureModel: () => ensureModel((s) => setStatus(s, "busy")), system: () => systemPrompt(),
    toChat: async (name, prompt, text) => {
      await newChat(); chat.title = "Writing: " + name;
      chat.msgs.push({ role: "user", content: prompt, ts: Date.now() }, { role: "assistant", content: text, ts: Date.now() });
      await saveChat(); db.setKV("current", chat.id); renderChat();
    },
  });
  writing = { open: (id) => { if (premium.require("writing")) writingRaw.open(id); } };
  bind(); applyLang(); applyLook(); showLockOpts();
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyLook);
  setInterval(tick, 1000);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
  handleURL();
  const sp = $("splash"); sp.classList.add("out"); setTimeout(() => sp.remove(), 400);
  initModels().then(async () => {
    const seenVer = await db.getKV("version", "");
    db.setKV("version", CONFIG.VERSION);
    if (!(await db.getKV("onboarded", false))) startOnboarding();
    else if (seenVer !== CONFIG.VERSION) showWhatsNew();
    else if ((await db.getKV("todaySeen", "")) !== dayKey() && !new URL(location.href).searchParams.get("call") && $("call").hidden) openToday();
    setTimeout(() => runProactive("open"), 1200);
  });
}
start();
