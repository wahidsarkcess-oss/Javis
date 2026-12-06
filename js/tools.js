// Built-in tools: calculator, timers, reminders (iPhone Calendar), notes, memory.

// ---------- calculator (safe: no eval) ----------
export function calc(expr) {
  const src = expr.replace(/×|x(?=\s*[\d(])/gi, "*").replace(/÷/g, "/").replace(/,/g, "").replace(/\s+/g, "");
  let i = 0;
  const peek = () => src[i];
  function num() {
    const m = src.slice(i).match(/^\d*\.?\d+(e[+-]?\d+)?/i);
    if (!m) throw new Error("bad");
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function atom() {
    if (peek() === "(") { i++; const v = add(); if (src[i++] !== ")") throw new Error("bad"); return v; }
    if (peek() === "-") { i++; return -atom(); }
    if (peek() === "+") { i++; return atom(); }
    if (/^sqrt/i.test(src.slice(i))) { i += 4; return Math.sqrt(atom()); }
    let v = num();
    if (peek() === "%") { i++; v /= 100; }
    return v;
  }
  function pow() { let v = atom(); while (peek() === "^") { i++; v = v ** pow(); } return v; }
  function mul() { let v = pow(); while (peek() === "*" || peek() === "/") { const o = src[i++]; const r = pow(); v = o === "*" ? v * r : v / r; } return v; }
  function add() { let v = mul(); while (peek() === "+" || peek() === "-") { const o = src[i++]; const r = mul(); v = o === "+" ? v + r : v - r; } return v; }
  const v = add();
  if (i !== src.length || !isFinite(v)) throw new Error("bad");
  return Math.round(v * 1e10) / 1e10;
}

// ---------- time parsing for reminders ----------
const UNITS = { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, day: 86400, days: 86400 };
export function parseDuration(s) {
  const m = s.match(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?)\b/i);
  return m ? parseFloat(m[1]) * UNITS[m[2].toLowerCase()] : 0;
}

export function parseWhen(text, now = new Date()) {
  const t = text.toLowerCase();
  const inM = t.match(/\bin\s+(\d+(?:\.\d+)?\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?))/);
  if (inM) return new Date(now.getTime() + parseDuration(inM[1]) * 1000);
  const d = new Date(now);
  let dayShift = 0;
  if (/\btomorrow\b/.test(t)) dayShift = 1;
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const wd = days.findIndex((x) => t.includes(x));
  if (wd >= 0) { dayShift = (wd - now.getDay() + 7) % 7 || 7; }
  let hh = null, mm = 0;
  const at = t.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || t.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/) || t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (at) {
    hh = parseInt(at[1], 10); mm = at[2] ? parseInt(at[2], 10) : 0;
    if (at[3] === "pm" && hh < 12) hh += 12;
    if (at[3] === "am" && hh === 12) hh = 0;
  } else if (/\btonight\b/.test(t)) hh = 20;
  else if (/\bmorning\b/.test(t)) hh = 8;
  else if (/\bafternoon\b/.test(t)) hh = 14;
  else if (/\bevening\b/.test(t)) hh = 18;
  if (hh === null && !dayShift) return null;
  d.setDate(d.getDate() + dayShift);
  d.setHours(hh ?? 9, mm, 0, 0);
  if (!dayShift && d <= now) d.setDate(d.getDate() + 1);
  return d;
}

// ---------- calendar file (opens iPhone "Add to Calendar") ----------
const pad = (n) => String(n).padStart(2, "0");
const icsDate = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const icsEsc = (s) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
export function icsURL(title, when, minutes = 15) {
  const end = new Date(when.getTime() + minutes * 60000);
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Jarvis//EN", "BEGIN:VEVENT",
    `UID:${Date.now()}@jarvis`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(when)}`, `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEsc(title)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(title)}`, "TRIGGER:-PT0M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
}
export const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ---------- intent detection (runs before the AI, so tools are reliable) ----------
export function detect(text) {
  const t = text.trim();
  let m;
  if ((m = t.match(/^(?:remember|memorize|don'?t forget)(?: that)?[:,]?\s+(.{3,})$/i))) return { type: "remember", text: m[1] };
  if (/^(?:what do you (?:remember|know) about me|show (?:my )?memor(?:y|ies))\??$/i.test(t)) return { type: "memories" };
  if ((m = t.match(/^(?:note|take a note|save (?:a )?note|add (?:a )?note)[:,]?\s+(.{2,})$/i))) return { type: "note", text: m[1] };
  if (/^(?:show|list|read)(?: me)? (?:my )?notes\??$/i.test(t)) return { type: "notes" };
  if ((m = t.match(/\b(?:set|start)?\s*(?:a\s+)?timer\s+(?:for\s+)?(.+)$/i)) && parseDuration(m[1])) return { type: "timer", seconds: parseDuration(m[1]), label: t };
  if ((m = t.match(/^remind me (?:to |about )?(.+)$/i))) {
    const rest = m[1];
    const when = parseWhen(rest);
    const what = rest.replace(/\b(?:in\s+\d+(?:\.\d+)?\s*\w+|tomorrow|today|tonight|this (?:morning|afternoon|evening)|(?:on )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/gi, "").replace(/\s{2,}/g, " ").trim() || rest;
    return { type: "reminder", text: what, when };
  }
  if (/^(?:what(?:'s| is) the time|what time is it|time now)\??$/i.test(t)) return { type: "time" };
  if (/^(?:what(?:'s| is) (?:the )?date|what day is it|today'?s date)(?: today)?\??$/i.test(t)) return { type: "date" };
  if ((m = t.match(/^(?:calculate|calc|compute|what(?:'s| is)|solve)?\s*([-+*/().^%\d\s×÷x,]+|sqrt\s*\(?[\d.]+\)?)\s*=?\s*\??$/i)) && /\d/.test(m[1]) && /[-+*/^%×÷x]|sqrt/i.test(m[1])) {
    try { return { type: "calc", expr: m[1].trim(), value: calc(m[1]) }; } catch {}
  }
  return null;
}

// ---------- "remember this?" suggestions ----------
const MEM_PATTERNS = [
  /\bmy (?:name|exam|exams|test|birthday|mum|mother|dad|father|wife|husband|son|daughter|sister|brother|friend|school|university|hospital|ward|unit|course|programme|program|level|year|favourite|favorite|goal|dream|job|shift|placement|supervisor|lecturer|phone|church|mosque|hometown)\b[^.?!,\n]{3,90}/i,
  /\bI(?:'m| am) (?:a |an |in )?(?:\w+[ -]){0,4}(?:student|nurse|midwife|level \d{3}|year \d|final[- ]year|intern|allergic to \w+)[^.?!,\n]{0,60}/i,
  /\bI (?:have|'ve got|got) (?:an? |my )?(?:exam|test|quiz|placement|presentation|shift|interview|appointment)[^.?!,\n]{3,70}/i,
  /\bI (?:live|work|study) (?:in|at)\b[^.?!,\n]{2,60}/i,
  /\bI (?:prefer|always|never|hate|love)\b[^.?!,\n]{3,60}/i,
];
export function suggestMemory(text, existing = []) {
  if (text.length > 400) return null;
  for (const re of MEM_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const before = text.slice(0, m.index);
      if (/\b(?:what|when|where|who|which|how|is|are|do|does|did|can|could|tell me)\b[^.?!]{0,20}$/i.test(before)) continue;
      const rest = text.slice(m.index + m[0].length);
      if (/^[^.!\n,]*\?/.test(rest) && !/,/.test(rest.split("?")[0])) continue;
      let s = m[0].trim().replace(/\s+/g, " ").replace(/[,;:]+$/, "");
      s = s.replace(/^my\b/i, "My").replace(/^i\b/, "I");
      const low = s.toLowerCase();
      if (existing.some((e) => e.toLowerCase().includes(low) || low.includes(e.toLowerCase()))) return null;
      return s;
    }
  }
  return null;
}
