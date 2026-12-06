// App lock: a passcode, plus Face ID / Touch ID through a passkey.
// This is a privacy screen. It stops people opening Jarvis on your unlocked
// phone, but the data itself isn't encrypted.
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function hashPin(pin, salt) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(salt + ":" + pin));
  return b64(d);
}
export async function makePin(pin) {
  const salt = b64(rand(16));
  return { salt, hash: await hashPin(pin, salt) };
}

export async function biometricAvailable() {
  try { return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())); }
  catch { return false; }
}
export async function registerBiometric(name) {
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: rand(32),
      rp: { name: name || "Jarvis", id: location.hostname },
      user: { id: rand(16), name: (name || "jarvis") + "-lock", displayName: (name || "Jarvis") + " app lock" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
      timeout: 60000,
    },
  });
  return b64(cred.rawId);
}
export async function verifyBiometric(id) {
  const r = await navigator.credentials.get({
    publicKey: { challenge: rand(32), allowCredentials: [{ type: "public-key", id: unb64(id) }], userVerification: "required", timeout: 60000, rpId: location.hostname },
  });
  return !!r;
}

export function initLock({ getLock, appName, onWipe }) {
  const el = document.getElementById("lock");
  let entry = "", fails = 0, hiddenAt = 0, open = false;

  function dotsHTML(len) { return Array.from({ length: Math.max(4, len) }, (_, i) => `<i class="${i < entry.length ? "on" : ""}"></i>`).join(""); }
  function render(msg = "") {
    const L = getLock();
    el.innerHTML = `<div class="lk">
      <div class="lk-icon"><svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></g></svg></div>
      <h2>${appName()} is locked</h2>
      <p class="hint" id="lkMsg">${msg || "Enter your passcode"}</p>
      <div class="lk-dots">${dotsHTML(L.len || 4)}</div>
      <div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-d="${d}">${d}</button>`).join("")}
        ${L.bio ? `<button data-bio aria-label="Unlock with Face ID" class="lk-alt"><svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9.5 16a4 4 0 0 0 5 0"/></g></svg></button>` : `<span></span>`}
        <button data-d="0">0</button><button data-del aria-label="Delete" class="lk-alt">⌫</button></div>
      ${fails >= 5 ? `<button class="mini lk-forgot" id="lkWipe">Forgot passcode? Erase Jarvis data</button>` : ""}
    </div>`;
  }
  async function tryPin() {
    const L = getLock();
    if (entry.length < (L.len || 4)) return;
    const ok = (await hashPin(entry, L.salt)) === L.hash;
    if (ok) { unlock(); return; }
    fails++; entry = "";
    el.querySelector(".lk-dots").classList.add("shake");
    setTimeout(() => render(fails >= 5 ? "Wrong passcode. Too many tries." : "Wrong passcode, try again"), 380);
  }
  async function bio() {
    try { if (await verifyBiometric(getLock().bio)) unlock(); }
    catch { render("Face ID didn't work. Use your passcode."); }
  }
  function lock(auto = true) {
    const L = getLock();
    if (!L.on || open) return;
    open = true; entry = ""; el.hidden = false; render();
    if (auto && L.bio) setTimeout(bio, 350);
  }
  function unlock() { open = false; fails = 0; entry = ""; el.hidden = true; el.innerHTML = ""; }

  el.addEventListener("click", (e) => {
    const d = e.target.closest("[data-d]"), del = e.target.closest("[data-del]"), b = e.target.closest("[data-bio]"), w = e.target.closest("#lkWipe");
    if (d && entry.length < 8) { entry += d.dataset.d; el.querySelector(".lk-dots").innerHTML = dotsHTML(getLock().len || 4); tryPin(); }
    if (del) { entry = entry.slice(0, -1); el.querySelector(".lk-dots").innerHTML = dotsHTML(getLock().len || 4); }
    if (b) bio();
    if (w) {
      if (w.dataset.sure !== "1") { w.dataset.sure = "1"; w.textContent = "Tap again: this deletes all chats, notes, files and flashcards"; return; }
      onWipe();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!open) return;
    if (/^\d$/.test(e.key)) el.querySelector(`[data-d="${e.key}"]`)?.click();
    if (e.key === "Backspace") el.querySelector("[data-del]")?.click();
  });
  document.addEventListener("visibilitychange", () => {
    const L = getLock();
    if (!L.on) return;
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= (L.after ?? 60) * 1000) lock();
  });
  return { lock, unlock, isOpen: () => open };
}
