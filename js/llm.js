// On-device AI engine (WebLLM running in a Web Worker).
export const LIB = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.83/+esm";

export const CANDIDATES = [
  { base: "SmolLM2-360M-Instruct", name: "SmolLM2 360M", tag: "Tiny", note: "Fastest and smallest. Basic answers only." },
  { base: "Qwen2.5-0.5B-Instruct", name: "Qwen 2.5 0.5B", tag: "Light", note: "Quick and light. Good for older iPhones." },
  { base: "Llama-3.2-1B-Instruct", name: "Llama 3.2 1B", tag: "Recommended", rec: true, note: "Best balance of speed and quality on most iPhones." },
  { base: "Qwen2.5-1.5B-Instruct", name: "Qwen 2.5 1.5B", tag: "Smarter", note: "Better reasoning and file answers. iPhone 13 or newer." },
  { base: "Qwen3-1.7B", name: "Qwen 3 1.7B", tag: "Smarter", note: "Newer and strong for its size. iPhone 14 or newer." },
  { base: "gemma-2-2b-it", name: "Gemma 2 2B", tag: "Pro iPhones", note: "Good writing. iPhone 15 Pro or newer." },
  { base: "Llama-3.2-3B-Instruct", name: "Llama 3.2 3B", tag: "Pro iPhones", note: "Most capable. May be closed by iOS on phones with less memory." },
];

const CRASH_KEY = "nh-loading";
const RUN_KEY = "nh-running"; // set while the brain is loaded and the app is on screen
const isGpuLoss = (e) => /device (?:was )?lost|GPUDevice|DXGI|gpu.*(?:lost|reset)|Instance reference no longer exists/i.test(String(e?.message || e));

export const llm = {
  lib: null,
  engine: null,
  loadedId: "",
  ctx: 4096,
  lowMemory: false,
  available: [],
  loading: null,
  crashedId: "",
  crashCount: 0,
  lastSpeed: 0,
  queue: Promise.resolve(),

  async gpu() {
    if (!("gpu" in navigator)) return { ok: false };
    try {
      const a = await navigator.gpu.requestAdapter();
      return a ? { ok: true, f16: a.features.has("shader-f16") } : { ok: false };
    } catch { return { ok: false }; }
  },

  async init() {
    // If the last load never finished, iOS probably closed the app for using too much memory.
    try {
      this.crashedId = localStorage.getItem(CRASH_KEY) || "";
      localStorage.removeItem(CRASH_KEY);
      // Still marked as running means the page died while in use (iOS closes it when memory runs out).
      const run = JSON.parse(localStorage.getItem(RUN_KEY) || "null");
      if (run && !this.crashedId) this.crashedId = run.id;
      localStorage.removeItem(RUN_KEY);
      const c = JSON.parse(localStorage.getItem("nh-crashes") || '{"n":0,"t":0}');
      if (this.crashedId) { c.n = Date.now() - c.t < 6 * 3600e3 ? c.n + 1 : 1; c.t = Date.now(); localStorage.setItem("nh-crashes", JSON.stringify(c)); }
      this.crashCount = this.crashedId ? c.n : 0;
    } catch {}
    // A clean exit (switching apps, locking the phone) clears the running mark.
    document.addEventListener("visibilitychange", () => {
      try {
        if (document.hidden) localStorage.removeItem(RUN_KEY);
        else if (this.loadedId) localStorage.setItem(RUN_KEY, JSON.stringify({ id: this.loadedId, t: Date.now() }));
      } catch {}
    });
    addEventListener("pagehide", () => { try { localStorage.removeItem(RUN_KEY); } catch {} });
    const g = await this.gpu();
    if (!g.ok) return { ok: false, reason: "gpu" };
    try { this.lib = await import(LIB); } catch { return { ok: false, reason: "offline" }; }
    const list = this.lib.prebuiltAppConfig.model_list;
    const order = g.f16 ? ["q4f16_1", "q4f32_1"] : ["q4f32_1", "q4f16_1"];
    this.available = CANDIDATES.map((c) => {
      for (const q of order) {
        const m = list.find((x) => x.model_id === `${c.base}-${q}-MLC`);
        if (m) return { ...c, id: m.model_id, mb: m.vram_required_MB };
      }
      return null;
    }).filter(Boolean);
    return { ok: true };
  },

  cached(id) { return this.lib ? this.lib.hasModelInCache(id).catch(() => false) : Promise.resolve(false); },
  // The brain with the next-lowest memory need (not just the next one in the list).
  smaller(id) {
    const cur = this.available.find((m) => m.id === id);
    if (!cur) return null;
    const lighter = this.available.filter((m) => (m.mb || 0) < (cur.mb || 0)).sort((a, b) => b.mb - a.mb);
    return lighter[0] || null;
  },
  lightest() { return [...this.available].sort((a, b) => (a.mb || 0) - (b.mb || 0))[0] || null; },

  load(id, onProgress) {
    if (this.loadedId === id) return Promise.resolve();
    if (this.loading) return this.loading;
    const m = this.available.find((x) => x.id === id);
    this.ctx = this.lowMemory ? 2048 : m && m.mb > 3000 ? 2048 : 4096;
    // Low-memory mode: shorter memory of the chat and smaller processing chunks.
    const opts = this.lowMemory ? { context_window_size: this.ctx, prefill_chunk_size: 512 } : { context_window_size: this.ctx };
    const cb = (r) => onProgress && onProgress(r);
    this.loading = (async () => {
      let lock = null;
      try { lock = await navigator.wakeLock?.request("screen"); } catch {}
      try { await navigator.storage?.persist?.(); } catch {}
      try { localStorage.setItem(CRASH_KEY, id); } catch {}
      try {
        if (!this.engine) {
          const worker = new Worker(new URL("../worker.js", import.meta.url), { type: "module" });
          this.engine = await this.lib.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: cb }, opts);
        } else {
          this.engine.setInitProgressCallback?.(cb);
          await this.engine.reload(id, opts);
        }
        this.loadedId = id;
        try { localStorage.removeItem(CRASH_KEY); if (!document.hidden) localStorage.setItem(RUN_KEY, JSON.stringify({ id, t: Date.now() })); } catch {}
      } catch (e) {
        try { localStorage.removeItem(CRASH_KEY); } catch {}
        throw e;
      } finally {
        this.loading = null;
        try { await lock?.release(); } catch {}
      }
    })();
    return this.loading;
  },

  // First reply is slow while the phone compiles the AI's GPU code; do it up front.
  warmUp() {
    return this.run(async () => {
      try {
        await this.engine.chat.completions.create({ messages: [{ role: "user", content: "Hi" }], max_tokens: 1, temperature: 0 });
        await this.engine.resetChat?.();
      } catch {}
    });
  },

  async remove(id) {
    if (this.loadedId === id && this.engine) { await this.engine.unload(); this.loadedId = ""; }
    await this.lib.deleteModelAllInfoInCache(id);
  },

  // If the graphics chip resets (iOS can do this in the background), start fresh next time.
  async reset() {
    try { await this.engine?.unload(); } catch {}
    this.engine = null; this.loadedId = "";
    try { localStorage.removeItem(RUN_KEY); } catch {}
  },
  clearCrashes() { try { localStorage.removeItem("nh-crashes"); } catch {} this.crashedId = ""; this.crashCount = 0; },

  stop() { try { this.engine?.interruptGenerate(); } catch {} },

  // One request at a time; the engine can't do two at once.
  run(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  },

  // Streams a reply. onText receives the cleaned text so far.
  chat(messages, onText, { maxTokens = 640, temperature = 0.7 } = {}) {
    return this.run(async () => {
      let raw = "";
      try {
        const base = { messages, stream: true, temperature, max_tokens: maxTokens };
        let stream;
        try {
          stream = await this.engine.chat.completions.create(this.noExtras ? base : { ...base, repetition_penalty: 1.08, stream_options: { include_usage: true } });
        } catch (e) {
          if (this.noExtras || !/penalty|stream_options|usage|not supported|unsupported|invalid/i.test(String(e?.message || e))) throw e;
          this.noExtras = true; // older engine: retry with plain settings
          stream = await this.engine.chat.completions.create(base);
        }
        for await (const chunk of stream) {
          raw += chunk.choices?.[0]?.delta?.content || "";
          if (chunk.usage?.extra?.decode_tokens_per_s) this.lastSpeed = chunk.usage.extra.decode_tokens_per_s;
          onText && onText(clean(raw), raw);
        }
      } catch (e) {
        if (isGpuLoss(e)) { await this.reset(); throw new Error("The AI was interrupted by the phone. Send your message again to restart it."); }
        throw e;
      }
      return clean(raw);
    });
  },
};

// Hide Qwen3-style hidden reasoning.
export const clean = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

// Rough token estimate (about 3.6 characters per token for English).
export const tok = (s) => Math.ceil((s || "").length / 3.6);

// Fit system prompt + as much recent history as the context allows.
export function buildMessages(system, history, ctx, reserve = 700) {
  let budget = ctx - reserve - tok(system);
  const out = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    const cost = tok(m.content) + 6;
    if (cost > budget && out.length) break;
    out.unshift({ role: m.role, content: m.content.slice(0, Math.max(200, budget * 3.6)) });
    budget -= cost;
  }
  // Models expect the conversation to start with the user.
  while (out.length && out[0].role !== "user") out.shift();
  return [{ role: "system", content: system }, ...out];
}
