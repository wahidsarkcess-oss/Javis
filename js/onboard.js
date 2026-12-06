// First-run setup: name, a brain that suits the phone, Home Screen tip.
import { CONFIG } from "./config.js";
const CHOICES = [
  { base: "SmolLM2-360M-Instruct", title: "Fast", sub: "Lightest: older iPhones and non-Pro models", size: "" },
  { base: "Llama-3.2-1B-Instruct", title: "Balanced", sub: "iPhone 13 Pro or newer. Recommended.", size: "", rec: true },
  { base: "Qwen2.5-1.5B-Instruct", title: "Smart", sub: "iPhone 15 Pro or newer, best answers", size: "about 1.3 GB download" },
];

export function runOnboarding(ctx) {
  const { esc, S, saveS, llm, loadModel, isStandalone, onDone, orbSVG } = ctx;
  const el = document.getElementById("onboard");
  let step = 0, choice = null;
  el.hidden = false;

  const dots = () => `<div class="ob-dots">${[0, 1, 2, 3].map((i) => `<i class="${i === step ? "on" : ""}"></i>`).join("")}</div>`;
  function render() {
    if (step === 0) {
      el.innerHTML = `<div class="ob">${dots()}<div class="orb ob-orb"><svg viewBox="0 0 200 200">${orbSVG}</svg></div>
        <h2>Welcome to ${esc(CONFIG.APP_NAME)}.</h2>
        <p>Your private AI study partner. It lives on your phone. Your chats, notes and files never leave it, and it works without internet.</p>
        <ul class="ob-list"><li>Study with flashcards, mock exams and drug calculations</li><li>Read your notes from PDFs and photos</li><li>Talk hands-free, get a daily briefing, set reminders</li></ul>
        <button class="btn pri wide" id="obNext">Get started</button></div>`;
    } else if (step === 1) {
      el.innerHTML = `<div class="ob">${dots()}<h2>A little about you</h2>
        <label class="f" for="obName">Your first name</label><input class="field" id="obName" autocomplete="given-name" value="${esc(S.user || "")}">
        <label class="f" for="obRole">What do you do?</label>
        <select class="field" id="obRole"><option>Nursing or midwifery student</option><option>Other health student</option><option>Nurse or health worker</option><option>Other student</option><option>Something else</option></select>
        <label class="f" for="obAsst">Name your assistant</label><input class="field" id="obAsst" value="${esc(S.name || CONFIG.ASSISTANT_DEFAULT)}" maxlength="24">
        <button class="btn pri wide" id="obNext">Continue</button></div>`;
    } else if (step === 2) {
      const avail = llm.available;
      const opts = CHOICES.map((c) => ({ ...c, m: avail.find((a) => a.base === c.base) })).filter((c) => c.m);
      if (!choice && opts.length) choice = (opts.find((c) => c.rec) || opts[0]).m.id;
      el.innerHTML = `<div class="ob">${dots()}<h2>Choose a brain</h2>
        ${opts.length ? `<p>This downloads once (Wi-Fi is best), then works offline. You can change it later in Settings.</p>
        <div class="ob-choices">${opts.map((c) => `<label class="ob-choice"><input type="radio" name="obm" value="${esc(c.m.id)}" ${c.m.id === choice ? "checked" : ""}><span><b>${esc(c.title)}</b>${c.rec ? '<em>Recommended</em>' : ""}<small>${esc(c.sub)} · needs ~${c.m.mb ? (c.m.mb / 1024).toFixed(1) : "?"} GB memory</small></span></label>`).join("")}</div>
        <div class="bar"><i id="obBar"></i></div><p class="hint" id="obProg"></p>
        <button class="btn pri wide" id="obDl">Download &amp; continue</button>
        <button class="btn wide ghost" id="obSkip">Later</button>`
        : `<p class="warn">This browser can't run on-device AI. Open the app in <b>Safari on iOS 26 or newer</b>. You can still look around.</p><button class="btn pri wide" id="obSkip">Continue</button>`}
        </div>`;
    } else {
      el.innerHTML = `<div class="ob">${dots()}<h2>${isStandalone() ? "You're all set" : "One last step"}</h2>
        ${isStandalone() ? `<p>Open Settings → Voice &amp; calls any time to set up the morning briefing call and random check-ins.</p>`
        : `<p>For the full experience (offline use, notifications, more storage), add it to your Home Screen:</p>
        <ol class="ob-list num"><li>Tap the <b>Share</b> button in Safari</li><li>Choose <b>Add to Home Screen</b></li><li>Open it from the new icon</li></ol>
        <p class="hint">The Home Screen app keeps its own storage, so if you downloaded the brain here in Safari, it may download again there.</p>`}
        <button class="btn pri wide" id="obNext">Start using ${esc(S.name || CONFIG.ASSISTANT_DEFAULT)}</button></div>`;
    }
    bind();
  }
  function bind() {
    const next = document.getElementById("obNext");
    if (next) next.onclick = async () => {
      if (step === 1) {
        S.user = document.getElementById("obName").value.trim();
        S.name = document.getElementById("obAsst").value.trim() || CONFIG.ASSISTANT_DEFAULT;
        const role = document.getElementById("obRole").value;
        if (!S.about) S.about = (S.user ? `My name is ${S.user}. ` : "") + `I'm a ${role.toLowerCase().replace(/^other health student$/, "health student")}.`.replace("I'm a something else.", "");
        saveS();
      }
      if (step === 3) { el.hidden = true; onDone(); return; }
      step++; render();
    };
    el.querySelectorAll("input[name=obm]").forEach((r) => (r.onchange = () => (choice = r.value)));
    const skip = document.getElementById("obSkip");
    if (skip) skip.onclick = () => { step = 3; render(); };
    const dl = document.getElementById("obDl");
    if (dl) dl.onclick = async () => {
      dl.disabled = true; skip.disabled = true;
      S.model = choice; saveS();
      await loadModel(choice, (r) => {
        const p = Math.round((r.progress || 0) * 100);
        const bar = document.getElementById("obBar"); if (bar) bar.style.width = p + "%";
        const t = document.getElementById("obProg"); if (t) t.textContent = `Downloading… ${p}% · keep this screen open`;
      });
      if (llm.loadedId) { step = 3; render(); }
      else { const t = document.getElementById("obProg"); if (t) t.textContent = "Download didn't finish. Try again, pick Fast, or tap Later."; dl.disabled = false; skip.disabled = false; }
    };
  }
  render();
}
