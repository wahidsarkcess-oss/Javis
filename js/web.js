// Optional web search. Tavily (free key, best for news and general web) with a
// no-key Wikipedia fallback. Only runs when you turn web search on.
async function tavily(query, key) {
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({ query, max_results: 4, search_depth: "basic", include_answer: false }),
  });
  if (!r.ok) throw new Error("Tavily error " + r.status);
  const j = await r.json();
  return (j.results || []).map((x) => ({ title: x.title, url: x.url, text: (x.content || "").slice(0, 900) }));
}

async function wikipedia(query, lang = "en") {
  const base = `https://${lang}.wikipedia.org/w/api.php?format=json&origin=*`;
  const s = await (await fetch(`${base}&action=query&list=search&srlimit=3&srsearch=${encodeURIComponent(query)}`)).json();
  const hits = s?.query?.search || [];
  if (!hits.length) return [];
  const ids = hits.map((h) => h.pageid).join("|");
  const e = await (await fetch(`${base}&action=query&prop=extracts&exintro=1&explaintext=1&pageids=${ids}`)).json();
  const pages = e?.query?.pages || {};
  return hits.map((h) => {
    const p = pages[h.pageid] || {};
    return { title: h.title, url: `https://${lang}.wikipedia.org/?curid=${h.pageid}`, text: (p.extract || "").slice(0, 900) };
  }).filter((x) => x.text);
}

export async function webSearch(query, key) {
  if (!navigator.onLine) throw new Error("You're offline");
  if (key) {
    try { const r = await tavily(query, key); if (r.length) return { results: r, via: "Tavily" }; }
    catch (e) { console.warn("Tavily failed, using Wikipedia", e); }
  }
  return { results: await wikipedia(query), via: "Wikipedia" };
}

export const wantsWeb = (t) => /^(?:search|google|look up|lookup|find online|web)\b|\b(?:latest|news|today'?s|this week|current|price of|weather|score)\b/i.test(t);
