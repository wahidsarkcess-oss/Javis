// Premium unlock with signed licence keys. Keys are checked on the phone against
// the public key in config.js; only the private key (in your key-maker) can make them.
import { CONFIG } from "./config.js";

const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export async function verifyKey(key) {
  const clean = String(key || "").replace(/\s+/g, "").replace(/^NH-/, "");
  const [p, sig] = clean.split(".");
  if (!p || !sig) throw new Error("That doesn't look like a valid key.");
  const pub = await crypto.subtle.importKey("jwk", CONFIG.LICENSE_PUBLIC_KEY, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, fromB64url(sig), fromB64url(p));
  if (!ok) throw new Error("This key isn't valid. Check it was copied completely.");
  const data = JSON.parse(new TextDecoder().decode(fromB64url(p)));
  if (data.x && Date.now() > data.x) throw new Error(`This key expired on ${new Date(data.x).toLocaleDateString()}.`);
  return data;
}

export const FEATURES = {
  exam: "Mock exams",
  calcPractice: "Drug-calculation practice",
  writing: "Writing studio",
  briefing: "Daily briefing",
  calls: "Random check-in calls",
  packs: "All nursing decks",
  accent: "Accent colours",
};

export function initPremium({ db, esc }) {
  const $ = (id) => document.getElementById(id);
  let lic = null;

  const api = {
    get on() { return !!lic; },
    get info() { return lic; },
    async load() {
      const saved = await db.getKV("license", null);
      if (saved?.key) { try { lic = await verifyKey(saved.key); lic.key = saved.key; } catch { lic = null; } }
      renderStatus();
    },
    async activate(key) {
      const data = await verifyKey(key);
      lic = { ...data, key: key.trim() };
      await db.setKV("license", { key: key.trim() });
      renderStatus();
      document.dispatchEvent(new CustomEvent("premium-change"));
      return lic;
    },
    async deactivate() { lic = null; await db.setKV("license", null); renderStatus(); document.dispatchEvent(new CustomEvent("premium-change")); },
    require(feature) {
      if (lic) return true;
      show(feature);
      return false;
    },
    show,
  };

  function buyLinks() {
    const wa = CONFIG.WHATSAPP ? `https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent(`Hi, I'd like to buy ${CONFIG.APP_NAME} Premium.`)}` : "";
    return (CONFIG.PAYSTACK_URL ? `<a class="btn pri wide" href="${esc(CONFIG.PAYSTACK_URL)}" target="_blank" rel="noopener">Buy Premium · ${esc(CONFIG.PRICE_LIFETIME)}</a>` : "")
      + (wa ? `<a class="btn wide" href="${esc(wa)}" target="_blank" rel="noopener">Ask on WhatsApp</a>` : "")
      + (!CONFIG.PAYSTACK_URL && !wa ? `<p class="hint">Contact the seller to buy a key.</p>` : "");
  }
  function show(feature) {
    $("upsell").hidden = false;
    $("upBody").innerHTML = `
      <div class="up-badge">Premium</div>
      <h2>${feature ? esc(FEATURES[feature] || feature) + " is a Premium feature" : "Unlock " + esc(CONFIG.APP_NAME) + " Premium"}</h2>
      <p class="hint">One payment, yours to keep. Everything still runs privately on your phone.</p>
      <ul class="up-list">${Object.values(FEATURES).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
      <div class="up-price"><div><b>${esc(CONFIG.PRICE_LIFETIME)}</b><span>lifetime</span></div><div><b>${esc(CONFIG.PRICE_YEAR)}</b><span>per year</span></div></div>
      ${buyLinks()}
      <p class="hint">After paying you'll receive an unlock key. Paste it below.</p>
      <form class="row" id="upForm"><input class="field" id="upKey" placeholder="Paste your unlock key" autocomplete="off" spellcheck="false" style="flex:1"><button class="btn">Activate</button></form>
      <p class="hint" id="upMsg"></p>`;
    $("upForm").onsubmit = async (e) => {
      e.preventDefault();
      try { const l = await api.activate($("upKey").value); $("upMsg").textContent = `Premium unlocked${l.n ? " for " + l.n : ""}. Thank you!`; setTimeout(() => ($("upsell").hidden = true), 1200); }
      catch (err) { $("upMsg").textContent = err.message || String(err); }
    };
  }
  function renderStatus() {
    const el = $("premiumStatus");
    if (!el) return;
    el.innerHTML = lic
      ? `<div class="prem-on"><b>Premium is active</b><span>${lic.n ? esc(lic.n) + " · " : ""}${lic.x ? "until " + new Date(lic.x).toLocaleDateString() : "lifetime"}</span></div><div class="row"><button class="btn bad" id="premOff">Remove key from this phone</button></div>`
      : `<p class="hint">You're on the free plan. Premium adds: ${Object.values(FEATURES).join(", ")}.</p><div class="row"><button class="btn pri" id="premShow">See Premium</button></div>`;
    const off = $("premOff"), sh = $("premShow");
    if (off) off.onclick = () => { if (off.dataset.sure !== "1") { off.dataset.sure = "1"; off.textContent = "Tap again to remove"; return; } api.deactivate(); };
    if (sh) sh.onclick = () => show();
  }
  $("upClose").addEventListener("click", () => ($("upsell").hidden = true));
  return api;
}
