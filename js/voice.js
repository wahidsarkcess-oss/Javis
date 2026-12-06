// Speaking (built-in iOS voices, offline) and listening (Apple dictation).
const synth = window.speechSynthesis;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const voice = {
  canListen: !!SR,
  canSpeak: !!synth,
  voiceURI: "",
  lang: "en",
  rate: 1.02,
  unlocked: false,

  unlock() {
    if (!synth || this.unlocked) return;
    try { synth.speak(new SpeechSynthesisUtterance(" ")); this.unlocked = true; } catch {}
  },
  voices() { const re = new RegExp("^" + this.lang, "i"); return synth ? synth.getVoices().filter((v) => re.test(v.lang)) : []; },
  plain(text) {
    return text.replace(/```[\s\S]*?```/g, " code block. ").replace(/\[(.*?)\]\(.*?\)/g, "$1").replace(/[*_`#>|]/g, "").replace(/\s+/g, " ").trim();
  },
  utter(text) {
    const u = new SpeechSynthesisUtterance(this.plain(text));
    const vs = this.voices();
    const v = vs.find((x) => x.voiceURI === this.voiceURI) || (this.lang !== "en" ? vs[0] : null);
    if (v) u.voice = v;
    u.lang = v ? v.lang : this.lang === "fr" ? "fr-FR" : "en-US";
    u.rate = this.rate;
    return u;
  },
  speak(text) {
    if (!synth) return Promise.resolve();
    synth.cancel();
    return this.say(text);
  },
  // iOS sometimes never reports that speech finished, which froze calls.
  // So we also finish once the voice has gone quiet for long enough.
  say(text) {
    if (!synth || !text.trim()) return Promise.resolve();
    return new Promise((res) => {
      let done = false;
      const finish = () => { if (!done) { done = true; clearInterval(poll); res(); } };
      const u = this.utter(text);
      u.onend = finish; u.onerror = finish;
      const words = text.split(/\s+/).length;
      const expect = (words * 420) / (this.rate || 1) + 1200;
      const t0 = Date.now();
      const poll = setInterval(() => {
        const t = Date.now() - t0;
        if ((t > expect && !synth.speaking) || t > expect * 2.5 + 4000) { try { if (t > expect * 2.5 + 4000) synth.cancel(); } catch {} finish(); }
      }, 300);
      synth.speak(u);
    });
  },
  stop() { try { synth?.cancel(); } catch {} },

  // Listen once; resolves with what you said ("" if nothing).
  listen({ onPartial, lang } = {}) {
    if (!SR) return Promise.reject(new Error("no-sr"));
    return new Promise((resolve, reject) => {
      const rec = new SR();
      rec.lang = lang || (this.lang === "fr" ? "fr-FR" : /^en/i.test(navigator.language) ? navigator.language : "en-US");
      rec.interimResults = true;
      rec.continuous = false;
      let text = "", done = false;
      const finish = () => { if (!done) { done = true; resolve(text.trim()); } };
      rec.onresult = (e) => {
        text = "";
        for (const r of e.results) text += r[0].transcript;
        onPartial && onPartial(text);
      };
      rec.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") finish();
        else if (!done) { done = true; reject(new Error(e.error || "mic")); }
      };
      rec.onend = finish;
      this.current = rec;
      try { rec.start(); } catch (err) { done = true; reject(err); }
    });
  },
  stopListening() { try { this.current?.stop(); } catch {} },
};

// Splits streamed text into sentences and speaks each as soon as it's complete.
export class SentenceSpeaker {
  constructor() { this.spoken = 0; this.queue = Promise.resolve(); }
  feed(fullText, final = false) {
    const rest = fullText.slice(this.spoken);
    const re = /[^.!?\n]+[.!?\n]+["')\]]*\s*/g;
    let m, end = 0;
    while ((m = re.exec(rest))) end = m.index + m[0].length;
    if (final) end = rest.length;
    if (end > 0) {
      const piece = rest.slice(0, end);
      this.spoken += end;
      if (piece.trim()) this.queue = this.queue.then(() => voice.say(piece));
    }
    return this.queue;
  }
}
