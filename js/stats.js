// Daily activity: reviews, exams, drug-calc practice. Powers streaks and charts.
const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function createStats(db) {
  let data = { days: {}, goal: 20 };
  const save = () => db.setKV("stats", data);
  return {
    async load() { data = Object.assign({ days: {}, goal: 20 }, (await db.getKV("stats", null)) || {}); },
    bump(field, n = 1) {
      const k = dayKey();
      const d = (data.days[k] = data.days[k] || {});
      d[field] = (d[field] || 0) + n;
      save();
    },
    today() { return data.days[dayKey()] || {}; },
    get goal() { return data.goal || 20; },
    set goal(v) { data.goal = v; save(); },
    active(k) { const d = data.days[k]; return !!(d && (d.reviews || d.exams || d.calc)); },
    streak() {
      let n = 0;
      const d = new Date();
      if (!this.active(dayKey(d))) d.setDate(d.getDate() - 1); // today not done yet doesn't break it
      while (this.active(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    week() {
      const out = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const v = data.days[dayKey(d)] || {};
        out.push({ label: d.toLocaleDateString(undefined, { weekday: "narrow" }), reviews: v.reviews || 0, today: i === 0 });
      }
      return out;
    },
    raw: () => data,
  };
}
