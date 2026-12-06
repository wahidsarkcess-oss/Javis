// Backup and restore everything Jarvis keeps on this phone (not the AI model).
const STORES = ["chats", "docs", "memories", "notes", "cards", "kv"];
const SKIP_KV = new Set(["push"]); // notification keys are tied to this device

export async function exportAll(db) {
  const out = { app: "jarvis", version: 4, exported: new Date().toISOString(), stores: {} };
  for (const s of STORES) {
    let rows = await db.all(s);
    if (s === "kv") rows = rows.filter((r) => !SKIP_KV.has(r.id));
    out.stores[s] = rows;
  }
  return out;
}

export async function saveBackup(db) {
  const data = await exportAll(db);
  const d = new Date();
  const name = `nursehub-ai-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
  const file = new File([JSON.stringify(data)], name, { type: "application/json" });
  const counts = Object.fromEntries(Object.entries(data.stores).map(([k, v]) => [k, v.length]));
  // On iPhone, the share sheet lets you "Save to Files", AirDrop or send it.
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "NurseHub AI backup" }); return { ok: true, counts, how: "share" }; }
    catch (e) { if (e.name === "AbortError") return { ok: false, cancelled: true }; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { ok: true, counts, how: "download" };
}

export async function readBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== "jarvis" || !data.stores) throw new Error("This isn't a backup file from this app.");
  return data;
}

// mode "replace" wipes current data first; "merge" keeps it and adds/updates.
export async function restore(db, data, mode = "replace") {
  for (const s of STORES) {
    const rows = data.stores[s] || [];
    if (mode === "replace") {
      if (s === "kv") { for (const r of await db.all("kv")) if (!SKIP_KV.has(r.id)) await db.del("kv", r.id); }
      else await db.clear(s);
    }
    for (const r of rows) if (r && r.id && !(s === "kv" && SKIP_KV.has(r.id))) await db.put(s, r);
  }
}
