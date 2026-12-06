// Proactive engine: works out what matters right now and how to bring it up.
const DAY = 864e5;
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const daysUntil = (iso, now = new Date()) => Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY);

// Finds a calendar date in text: "12 January", "Jan 12th", "12/01", "tomorrow", "next Monday", "in 2 weeks".
export function parseDate(text, now = new Date()) {
  const t = text.toLowerCase();
  let m;
  const fix = (d) => { if (startOfDay(d) < startOfDay(now)) d.setFullYear(d.getFullYear() + 1); return startOfDay(d); };
  if ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?/)))
    return m[3] ? startOfDay(new Date(+m[3], MONTHS[m[2]], +m[1])) : fix(new Date(now.getFullYear(), MONTHS[m[2]], +m[1]));
  if ((m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/)))
    return m[3] ? startOfDay(new Date(+m[3], MONTHS[m[1]], +m[2])) : fix(new Date(now.getFullYear(), MONTHS[m[1]], +m[2]));
  if ((m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/))) {
    const d = +m[1], mo = +m[2] - 1; // day/month, as written in Ghana
    if (d >= 1 && d <= 31 && mo >= 0 && mo <= 11) {
      if (m[3]) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return startOfDay(new Date(y, mo, d)); }
      return fix(new Date(now.getFullYear(), mo, d));
    }
  }
  if (/\btomorrow\b/.test(t)) return startOfDay(new Date(now.getTime() + DAY));
  if (/\btoday\b|\btonight\b/.test(t)) return startOfDay(now);
  if ((m = t.match(/\bin\s+(\d+|a|one|two|three|four)\s+(day|week|month)s?\b/))) {
    const n = { a: 1, one: 1, two: 2, three: 3, four: 4 }[m[1]] || +m[1];
    const d = new Date(now);
    if (m[2] === "day") d.setDate(d.getDate() + n); else if (m[2] === "week") d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n);
    return startOfDay(d);
  }
  if (/\bnext week\b/.test(t)) return startOfDay(new Date(now.getTime() + 7 * DAY));
  const wd = WEEKDAYS.findIndex((w) => new RegExp(`\\b(?:on |this |next )?${w}\\b`).test(t));
  if (wd >= 0) { let add = (wd - now.getDay() + 7) % 7 || 7; if (new RegExp(`next ${WEEKDAYS[wd]}`).test(t) && add < 7) add += 7; return startOfDay(new Date(now.getTime() + add * DAY)); }
  return null;
}

const KINDS = "exams?|test|quiz|paper|assessment|osce|practical|placement|presentation|interview|deadline|submission|assignment|defen[cs]e|viva|resit";
// "My pharmacology exam is on 12 January" → { title: "Pharmacology exam", date }
export function detectEvent(text, now = new Date()) {
  if (text.length > 500 || /\?\s*$/.test(text.trim()) && !/\bmy\b/i.test(text)) return null;
  const k = text.match(new RegExp(`((?:[A-Za-z&]+\\s){0,2})(${KINDS})\\b`, "i"));
  if (!k) return null;
  const date = parseDate(text, now);
  if (!date || daysUntil(date, now) < 0 || daysUntil(date, now) > 400) return null;
  const skip = /^(my|the|a|an|our|final|next|this|i|have|got|is|on|for)$/i;
  const lead = k[1].trim().split(/\s+/).filter((w) => w && !skip.test(w)).join(" ");
  let title = (lead ? lead + " " : "") + k[2].toLowerCase().replace(/s$/, "");
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return { title, date: date.toISOString() };
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const whenTxt = (d) => (d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`);

// Ranked list of things worth raising right now.
export function moments(ctx) {
  const { name, events = [], followups = [], due = 0, totalCards = 0, today = {}, streak = 0, reminder, newDoc, lastActive = 0, briefedToday, now = new Date() } = ctx;
  const hi = name ? `${name}, ` : "";
  const H = now.getHours();
  const out = [];

  for (const e of events) {
    const d = daysUntil(e.date, now);
    if (d < 0 || d > 30) continue;
    const score = d <= 1 ? 100 : d <= 3 ? 90 : d <= 7 ? 80 : d <= 14 ? 62 : 42;
    let text, spoken, actions;
    if (d === 0) { text = `${hi}it's ${e.title} day. You've prepared for this. Want a quick confidence check: 5 easy questions, nothing heavy?`; actions = [["Quick review", "review"], ["Calm-down tips", "ask:Give me 5 quick tips to stay calm and focused before an exam today."]]; }
    else if (d === 1) { text = `${hi}your ${e.title} is tomorrow. Let's do a light review now and keep tonight for rest.`; actions = [["Light review", "review"], ["Last-minute tips", "ask:Give me a short last-night revision plan and exam-day tips."]]; }
    else if (d <= 7) { text = pick([`${e.title} is ${whenTxt(d)}. A timed mock exam now would show where to focus.`, `${hi}${d} days to your ${e.title}. ${due ? `You have ${due} cards due. ` : ""}Want to test yourself?`]); actions = [["Mock exam", "exam"], ["Review cards", "review"]]; }
    else { text = `${hi}your ${e.title} is ${whenTxt(d)}. Shall I make you a day-by-day study plan?`; actions = [["Make a plan", `ask:Make me a realistic day-by-day study plan for my ${e.title} in ${d} days. I'm a nursing student; keep each day to about 1–2 hours.`], ["Not now", "later"]]; }
    spoken = text;
    out.push({ id: "event:" + e.id + ":" + d, score, text, spoken, actions, context: `The user's ${e.title} is ${whenTxt(d)}.` });
  }

  for (const f of followups) {
    if (f.done || new Date(f.due) > now) continue;
    out.push({ id: "follow:" + f.id, score: 85, text: `${hi}yesterday we talked about ${f.topic}. Ready for a quick 3-question check to make it stick?`, spoken: `Yesterday we talked about ${f.topic}. Want a quick three-question check?`, actions: [["Quiz me", `quiz:${f.id}`], ["Later", "later"]], context: `Earlier the user studied: ${f.topic}.` });
  }

  if (reminder) {
    const mins = Math.round((reminder.when - now) / 60000);
    if (mins > 0 && mins <= 180) out.push({ id: "rem:" + reminder.title + reminder.when.getTime(), score: 95, text: `Heads up: “${reminder.title}” is at ${reminder.when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${mins < 60 ? `, in ${mins} minutes` : ""}.`, spoken: `Heads up, ${reminder.title} is coming up soon.`, actions: [["Thanks", "later"]], context: `The user has "${reminder.title}" soon.` });
  }

  if (H >= 17 && streak > 0 && !(today.reviews || today.exams || today.calc)) {
    out.push({ id: "streak:" + now.toDateString(), score: 76, text: `${hi}your ${streak}-day streak ends at midnight. Five minutes of cards keeps it alive.`, spoken: `Your ${streak} day streak is still waiting for today. Five minutes of cards keeps it going.`, actions: [["Keep my streak", "review"], ["Skip today", "later"]], context: `The user has a ${streak}-day study streak and hasn't studied today.` });
  }

  if (H >= 5 && H < 11 && !briefedToday) {
    out.push({ id: "brief:" + now.toDateString(), score: 56, text: `Good morning${name ? ", " + name : ""}. Want your briefing for today?`, spoken: `Good morning. Want your briefing for today?`, actions: [["Brief me", "briefing"], ["Not now", "later"]], context: "It's morning." });
  }

  if (due >= 5) {
    out.push({ id: "due:" + now.toDateString() + ":" + Math.floor(due / 10), score: 48 + Math.min(due, 30), text: pick([`${due} flashcards are ready for review. About ${Math.max(2, Math.round(due / 4))} minutes.`, `${hi}${due} cards are due. Reviewing now is the fastest way to remember them for good.`]), spoken: `You have ${due} flashcards ready to review.`, actions: [["Review now", "review"], ["Later", "later"]], context: `The user has ${due} flashcards due.` });
  } else if (!totalCards) {
    out.push({ id: "start-cards", score: 30, text: `${hi}want to start with a ready-made nursing deck? Vital signs takes about 5 minutes.`, spoken: "Want to start with a ready-made nursing flashcard deck?", actions: [["Open Study", "study"], ["Not now", "later"]], context: "" });
  }

  if (newDoc) out.push({ id: "doc:" + newDoc.id, score: 40, text: `You added “${newDoc.name}”. Want a summary, or flashcards from it?`, spoken: `You added a new file. Want me to summarise it?`, actions: [["Summarise it", `ask:Summarise ${newDoc.name}`], ["Make flashcards", "study"]], context: "" });

  const away = lastActive ? (now - lastActive) / DAY : 0;
  if (away >= 3) out.push({ id: "back:" + now.toDateString(), score: 45, text: `Welcome back${name ? ", " + name : ""}! It's been ${Math.floor(away)} days. Want to ease back in with a quick review?`, spoken: `Welcome back! Want to ease in with a quick review?`, actions: [["Quick review", "review"], ["Just chat", "later"]], context: "" });

  return out.sort((a, b) => b.score - a.score);
}

// Opening line for a check-in call, built from the top moments.
export function callOpener(list, name) {
  const top = list.find((m) => m.score >= 45);
  if (top) return { line: (name ? `Hey ${name}! ` : "Hey! ") + top.spoken, context: list.slice(0, 3).map((m) => m.context).filter(Boolean).join(" ") };
  return { line: pick([`Hey${name ? " " + name : ""}! Just checking in. How's your day going?`, "Hi! Got a minute? Tell me what you're working on.", "Hey! Quick check-in: how are you feeling today?"]), context: "" };
}
