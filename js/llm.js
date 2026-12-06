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

export const llm = {
  lib: null,
  engine: null,
  loadedId: "",
  ctx: 4096,
  available: [],
  loading: null,

  async gpu() {
    if (!("gpu" in navigator)) return { ok: false };
    try {
      const a = await navigator.gpu.requestAdapter();
      return a ? { ok: true, f16: a.features.has("shader-f16") } : { ok: false };
    } catch { return { ok: false }; }
  },

  async init() {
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

  load(id, onProgress) {
    if (this.loadedId === id) return Promise.resolve();
    if (this.loading) return this.loading;
    const m = this.available.find((x) => x.id === id);
    this.ctx = m && m.mb > 3000 ? 2048 : 4096;
    const opts = { context_window_size: this.ctx };
    const cb = (r) => onProgress && onProgress(r);
    this.loading = (async () => {
      let lock = null;
      try { lock = await navigator.wakeLock?.request("screen"); } catch {}
      try { await navigator.storage?.persist?.(); } catch {}
      try {
        if (!this.engine) {
          const worker = new Worker(new URL("../worker.js", import.meta.url), { type: "module" });
          this.engine = await this.lib.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: cb }, opts);
        } else {
          this.engine.setInitProgressCallback?.(cb);
          await this.engine.reload(id, opts);
        }
        this.loadedId = id;
      } finally {
        this.loading = null;
        try { await lock?.release(); } catch {}
      }
    })();
    return this.loading;
  },

  async remove(id) {
    if (this.loadedId === id && this.engine) { await this.engine.unload(); this.loadedId = ""; }
    await this.lib.deleteModelAllInfoInCache(id);
  },

  stop() { try { this.engine?.interruptGenerate(); } catch {} },

  // Streams a reply. onText receives the cleaned text so far.
  async chat(messages, onText, { maxTokens = 640, temperature = 0.7 } = {}) {
    const stream = await this.engine.chat.completions.create({ messages, stream: true, temperature, max_tokens: maxTokens });
    let raw = "";
    for await (const chunk of stream) {
      raw += chunk.choices?.[0]?.delta?.content || "";
      onText && onText(clean(raw), raw);
    }
    return clean(raw);
  },
};

// Hide Qwen3-style hidden reasoning.
export const clean = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

// Rough token estimate (about 4 characters per token for English).
export const tok = (s) => Math.ceil((s || "").length / 3.6);

// Fit system prompt + sources + as much recent history as the context allows.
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
