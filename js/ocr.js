// Reads text from a photo, on the phone (Tesseract). The first use downloads
// the reading engine and English language data (about 15 MB), then it's cached.
const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let workerP = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.Tesseract) return res();
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("Couldn't load the photo reader. Connect to the internet for the first use."));
    document.head.appendChild(s);
  });
}

let progressCb = null;
async function getWorker() {
  if (workerP) return workerP;
  workerP = (async () => {
    await loadScript(TESS);
    return window.Tesseract.createWorker("eng", 1, { logger: (m) => progressCb && progressCb(m) });
  })();
  workerP.catch(() => (workerP = null));
  return workerP;
}

// Shrink big camera photos: faster and uses less memory.
async function prepare(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const max = 2200, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const g = c.getContext("2d");
  g.filter = "grayscale(1) contrast(1.25)";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

export async function readPhoto(file, onProgress) {
  progressCb = (m) => {
    if (!onProgress) return;
    if (m.status === "recognizing text") onProgress("Reading text… " + Math.round((m.progress || 0) * 100) + "%");
    else if (m.status) onProgress(m.status.replace(/^./, (c) => c.toUpperCase()) + "…");
  };
  onProgress?.("Starting the photo reader…");
  const [w, img] = await Promise.all([getWorker(), prepare(file)]);
  const { data } = await w.recognize(img);
  const text = (data.text || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text, confidence: Math.round(data.confidence || 0) };
}
