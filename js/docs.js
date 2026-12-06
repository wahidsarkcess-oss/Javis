// Reading your files (PDF, Word, text) and finding the parts that answer a question.
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
const MAMMOTH = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";

let pdfjs = null;
async function loadPdfJs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import(PDFJS);
  try {
    // A cross-site worker can't be started directly, so wrap it in a same-site blob.
    const blob = new Blob([`import "${PDFJS_WORKER}";`], { type: "text/javascript" });
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(blob), { type: "module" });
  } catch {
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  }
  return pdfjs;
}

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("Couldn't load " + src));
    document.head.appendChild(s);
  });
}

export async function extractText(file, onProgress) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const lib = await loadPdfJs();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      let line = "", text = "";
      let lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) { text += line.trim() + "\n"; line = ""; }
        line += it.str + (it.hasEOL ? "\n" : " ");
        lastY = y;
      }
      text += line;
      pages.push(text.trim());
      onProgress && onProgress(i / pdf.numPages);
    }
    return pages.map((t, i) => `[Page ${i + 1}]\n${t}`).join("\n\n");
  }
  if (name.endsWith(".docx")) {
    await loadScript(MAMMOTH);
    const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
  }
  return await file.text();
}

export function chunk(text, size = 900, overlap = 150) {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const paras = clean.split(/\n\n/);
  const chunks = [];
  let cur = "", page = "", cpage = "";
  for (const p of paras) {
    const pm = p.match(/^\[Page (\d+)\]/);
    if (pm) page = pm[1];
    if ((cur + "\n\n" + p).length > size && cur) {
      chunks.push({ text: cur.trim(), page: cpage });
      cur = cur.slice(-overlap) + "\n\n" + p;
      cpage = page;
    } else { if (!cur) cpage = page; cur += (cur ? "\n\n" : "") + p; }
    while (cur.length > size * 1.6) { chunks.push({ text: cur.slice(0, size).trim(), page: cpage }); cur = cur.slice(size - overlap); }
  }
  if (cur.trim()) chunks.push({ text: cur.trim(), page: cpage });
  return chunks;
}

const STOP = new Set("a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those what which who whom how why when where do does did can could should would will shall may might must i me my we our you your he she they them his her their not no yes about into than then so such there here also just any all some more most very".split(" "));
const words = (s) => (s.toLowerCase().match(/[a-z0-9À-ɏ]+/g) || []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
function stem(w) { return w.length > 4 ? w.replace(/(ing|edly|ed|ies|es|s|ly)$/, "") : w; }

// BM25 keyword search across every chunk of every file.
export function search(docs, query, k = 4) {
  const q = [...new Set(words(query))];
  if (!q.length) return [];
  const items = [];
  for (const d of docs) for (const c of d.chunks) items.push({ doc: d, c, w: words(c.text) });
  if (!items.length) return [];
  const N = items.length;
  const avg = items.reduce((a, b) => a + b.w.length, 0) / N || 1;
  const df = {};
  for (const t of q) df[t] = items.filter((it) => it.w.includes(t)).length;
  const k1 = 1.4, b = 0.75;
  const scored = items.map((it) => {
    let s = 0;
    const len = it.w.length || 1;
    for (const t of q) {
      if (!df[t]) continue;
      const tf = it.w.reduce((a, w) => a + (w === t), 0);
      if (!tf) continue;
      const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
      s += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * len / avg));
    }
    return { ...it, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.slice(0, k).map((x) => ({ name: x.doc.name, page: x.c.page, text: x.c.text, score: x.s }));
}
