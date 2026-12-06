// Daily briefing: a short spoken or written rundown of your day.
export function collectBriefing({ chats, notes, memories, study }) {
  const now = new Date();
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  const tomorrowEnd = new Date(end.getTime() + 864e5);
  const reminders = [];
  for (const c of chats) for (const m of c.msgs) {
    if (m.card?.kind === "reminder" && m.card.when) {
      const w = new Date(m.card.when);
      if (w >= now && w <= tomorrowEnd) reminders.push({ title: m.card.title, when: w });
    }
  }
  reminders.sort((a, b) => a.when - b.when);
  const card = study.randomCard();
  return {
    now,
    reminders,
    due: study.dueCount(),
    notes: notes.slice(0, 3).map((n) => n.text),
    memories: memories.slice(-8).map((m) => m.text),
    question: card ? { q: card.q, a: card.a } : null,
  };
}

export function briefingPrompt(d, name, spoken) {
  const h = d.now.getHours();
  const part = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
  const lines = [
    `Time: ${d.now.toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} (${part}).`,
    d.reminders.length ? "Upcoming reminders: " + d.reminders.map((r) => `${r.title} at ${r.when.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })}`).join("; ") + "." : "No reminders set for today or tomorrow.",
    d.due ? `Flashcards due for review: ${d.due}.` : "No flashcards due.",
    d.notes.length ? "Recent notes: " + d.notes.join("; ") + "." : "",
    d.memories.length ? "Things to keep in mind about the user: " + d.memories.join("; ") + "." : "",
    d.question ? `Question of the day (ask it, don't give the answer yet): ${d.question.q}` : "",
  ].filter(Boolean).join("\n");
  return `You are ${name}. Give the user their ${part} briefing based ONLY on the facts below. Start with a warm greeting for the ${part}, then cover reminders, study, and anything to keep in mind, then one short practical tip for the day${d.question ? ", then ask the question of the day" : ""}. ${spoken ? "This will be spoken aloud: use 4 to 7 short natural sentences, no lists or Markdown." : "Keep it under 120 words; use a short list for reminders if there are any."} Don't invent events.\n\n${lines}`;
}
