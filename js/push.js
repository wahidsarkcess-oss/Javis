// Push notifications so Jarvis can "call" you at random times.
// The keys are made on your phone. The private key and subscription go into
// your GitHub repository's Secrets, where the scheduled caller uses them.
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function makeKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const pub = new Uint8Array([4, ...fromB64url(jwk.x), ...fromB64url(jwk.y)]);
  return { publicKey: b64url(pub), privateKey: jwk.d };
}

// Must be called from a tap.
export async function enableCalls(existingKeys) {
  if (!pushSupported()) throw new Error("This iPhone or browser doesn't support notifications here. Open the app from its Home Screen icon (iOS 16.4+).");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications were not allowed. You can turn them on in Settings → Notifications and find the app.");
  const keys = existingKeys && existingKeys.publicKey ? existingKeys : await makeKeys();
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    const cur = sub.options?.applicationServerKey ? b64url(sub.options.applicationServerKey) : "";
    if (cur && cur !== keys.publicKey) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(keys.publicKey) });
  return { keys, subscription: JSON.stringify(sub.toJSON()) };
}

export async function disableCalls() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe();
}

export async function notify(title, body, tag = "jarvis") {
  try {
    if (Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, tag, icon: "icon-192.png", data: { url: "./" } });
  } catch {}
}
