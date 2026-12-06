// "Today" dashboard.
export function renderToday(ctx) {
  const { esc, name, assistant, stats, cards, reminder, lastExam, events = [], top, daysUntil } = ctx;
  const h = new Date().getHours();
  const hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const due = cards.filter((c) => (c.due || 0) <= Date.now()).length;
  const mastered = cards.filter((c) => (c.interval || 0) >= 21).length;
  const done = stats.today().reviews || 0, goal = stats.goal;
  const pct = Math.min(1, done / goal);
  const R = 42, C = 2 * Math.PI * R;
  const week = stats.week();
  const max = Math.max(goal, ...week.map((w) => w.reviews));
  const streak = stats.streak();

  return `
  <div class="t-hero">
    <div>
      <p class="t-date">${esc(new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }))}</p>
      <h2>${hello}${name ? ", " + esc(name) : ""}.</h2>
      <p class="hint">${due ? `You have <b>${due}</b> flashcard${due > 1 ? "s" : ""} to review.` : cards.length ? "You're all caught up on flashcards." : "Make your first flashcards to start a streak."}${reminder ? ` Next up: <b>${esc(reminder.title)}</b> at ${esc(reminder.when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}${reminder.when.toDateString() !== new Date().toDateString() ? " " + esc(reminder.when.toLocaleDateString(undefined, { weekday: "short" })) : ""}.` : ""}</p>
    </div>
    <div class="ring" role="img" aria-label="${done} of ${goal} reviews today">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" class="ring-bg"/><circle cx="50" cy="50" r="${R}" class="ring-fg" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}"/></svg>
      <div><b>${done}</b><span>of ${goal}</span></div>
    </div>
  </div>

  ${top ? `<div class="t-next"><div class="t-next-who"><span class="t-dot"></span>${esc(assistant)}</div><p>${esc(top.text)}</p><div class="row">${top.actions.filter(([, act]) => act !== "later").map(([l, act], k) => `<button class="${k === 0 ? "btn pri" : "btn"}" data-tnudge="${esc(act)}">${esc(l)}</button>`).join("")}</div></div>` : ""}
  ${events.length ? `<div class="t-evs">${events.map((e) => { const d = daysUntil(e.date); return `<div class="t-ev${d <= 3 ? " soon" : ""}"><b>${d === 0 ? "Today" : d}</b><span>${d === 0 ? "" : d === 1 ? "day" : "days"}</span><small>${esc(e.title)}</small></div>`; }).join("")}<button class="t-ev add" id="tAddEv" aria-label="Add exam or deadline">+<small>Add</small></button></div>` : `<button class="mini" id="tAddEv">+ Add an exam or deadline for a countdown</button>`}

  <div class="t-stats">
    <div><b>${streak}</b><span>day streak</span></div>
    <div><b>${due}</b><span>due now</span></div>
    <div><b>${mastered}</b><span>mastered</span></div>
    <div><b>${lastExam ? lastExam.score + "%" : "—"}</b><span>last exam</span></div>
  </div>

  <div class="t-actions">
    <button class="t-act pri" data-act="review" ${due ? "" : "disabled"}><svg><use href="#i-cards"/></svg><span>Review${due ? " " + due : ""}</span></button>
    <button class="t-act" data-act="briefing"><svg><use href="#i-sun"/></svg><span>Briefing</span></button>
    <button class="t-act" data-act="exam"><svg><use href="#i-quiz"/></svg><span>Mock exam</span></button>
    <button class="t-act" data-act="calc"><svg><use href="#i-pill"/></svg><span>Drug calc</span></button>
    <button class="t-act" data-act="photo"><svg><use href="#i-camera"/></svg><span>Read photo</span></button>
    <button class="t-act" data-act="call"><svg><use href="#i-phone"/></svg><span>Talk to ${esc(assistant)}</span></button>
  </div>

  <h3>This week</h3>
  <div class="t-week" role="img" aria-label="Flashcard reviews over the last 7 days">
    ${week.map((w) => `<div class="t-col${w.today ? " on" : ""}"><span class="t-n">${w.reviews || ""}</span><i style="height:${max ? Math.max(3, (w.reviews / max) * 100) : 3}%"></i><span class="t-l">${esc(w.label)}</span></div>`).join("")}
  </div>
  <div class="row between"><span class="hint">Daily goal: ${goal} reviews</span><span><button class="mini" data-goal="-5">−5</button> <button class="mini" data-goal="5">+5</button></span></div>

  <div class="row"><button class="btn wide" data-act="chat">Open chat</button></div>`;
}
