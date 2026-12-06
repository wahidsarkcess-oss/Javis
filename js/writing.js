// Writing studio: guided templates that turn a few details into a structured draft.
export const TEMPLATES = [
  {
    id: "careplan", name: "Nursing care plan", fields: [
      ["situation", "Patient situation (no names)", "e.g. 58-year-old man, day 2 after hernia repair, pain 7/10, not passing urine since surgery", true],
      ["problem", "Main problem or nursing diagnosis (optional)", "e.g. Acute pain; risk of urinary retention"],
    ],
    build: (v) => `Write a nursing care plan using the nursing process for this patient: ${v.situation}.${v.problem ? ` Focus on: ${v.problem}.` : ""}
Use these headings: Assessment (subjective and objective data), Nursing diagnoses (prioritised), Goals (SMART), Nursing interventions with a short rationale for each, Evaluation. Use evidence-based, realistic interventions for a ward in a low-resource setting.`,
  },
  {
    id: "sbar", name: "SBAR handover", fields: [
      ["details", "What's happening (no names)", "e.g. Bed 4, 70-year-old woman with pneumonia, RR 28, SpO2 89% on room air, confused since 2pm", true],
      ["ask", "What do you need from the doctor? (optional)", "e.g. Review within 30 minutes"],
    ],
    build: (v) => `Turn these notes into a clear, concise SBAR handover a nurse could read out on the phone to a doctor: ${v.details}.${v.ask ? ` The nurse's request: ${v.ask}.` : ""}
Use the headings Situation, Background, Assessment, Recommendation. Keep each to 1–3 short sentences. Don't invent observations that weren't given; where key information is missing, put it in [brackets] as a prompt.`,
  },
  {
    id: "gibbs", name: "Reflective essay (Gibbs)", fields: [
      ["event", "What happened?", "e.g. First time caring for a dying patient on night shift", true],
      ["feel", "How did you feel? What did you learn? (optional)", "e.g. Anxious, unsure what to say to family; learned the value of silence"],
    ],
    build: (v) => `Write a first-person reflective piece for a nursing student using Gibbs' reflective cycle about: ${v.event}.${v.feel ? ` Feelings and learning to include: ${v.feel}.` : ""}
Use headings: Description, Feelings, Evaluation, Analysis, Conclusion, Action plan. Keep patient details anonymous. Mention where the student could link to theory or literature with [add reference] placeholders rather than inventing citations.`,
  },
  {
    id: "case", name: "Case study summary", fields: [
      ["case", "Case details (no names)", "e.g. 6-year-old with severe malaria, Hb 6 g/dL, convulsions on admission, treated with IV artesunate", true],
    ],
    build: (v) => `Write a structured nursing case study summary for: ${v.case}.
Headings: Patient profile, Presenting complaint and history, Assessment findings, Medical diagnosis and treatment, Nursing problems and care given, Outcome, Key learning points. Don't invent results that weren't given; mark gaps with [to complete].`,
  },
  {
    id: "talk", name: "Health talk", fields: [
      ["topic", "Topic", "e.g. Preventing malaria in children under 5", true],
      ["audience", "Audience", "e.g. Mothers at a CHPS child welfare clinic"],
    ],
    build: (v) => `Prepare a short community health talk on "${v.topic}" for ${v.audience || "a community audience"}.
Use simple words that are easy to translate into local languages. Include: Introduction and greeting, Why it matters, Key messages (3–5, practical), Common myths and the facts, Demonstration or activity idea, Questions to check understanding, Closing. Base it on WHO/Ghana Health Service guidance.`,
  },
  {
    id: "email", name: "Email or letter", fields: [
      ["to", "To whom?", "e.g. My clinical placement coordinator", true],
      ["purpose", "Purpose and key points", "e.g. Ask to swap my placement week because of an exam clash on 14 Jan", true],
    ],
    build: (v) => `Write an email to ${v.to}. Purpose and key points: ${v.purpose}. Include a clear subject line. Be polite, direct and brief.`,
  },
  {
    id: "cv", name: "CV / personal statement", fields: [
      ["kind", "What do you need?", "e.g. Personal statement for a nursing internship / CV profile section", true],
      ["about", "Your background and strengths", "e.g. Final-year BSc Nursing, placements in paediatrics and community health, volunteer health educator", true],
    ],
    build: (v) => `Write a ${v.kind} for this person: ${v.about}. Make it specific and confident without exaggerating. Use [placeholders] for details that need to be filled in rather than inventing them.`,
  },
];

const TONES = { formal: "Use a professional, academic tone.", simple: "Use plain, simple English.", warm: "Use a warm, friendly tone." };
const LENGTHS = { short: ["Keep it short (about 150 words).", 320], medium: ["Aim for about 300 words.", 560], long: ["Be thorough (about 500 words).", 900] };

export function initWriting({ esc, md, llm, ensureModel, system, toChat }) {
  const $ = (id) => document.getElementById(id);
  let tpl = TEMPLATES[0], running = false, last = "";

  function open(id) { if (id) tpl = TEMPLATES.find((t) => t.id === id) || tpl; $("write").hidden = false; render(); }
  function close() { if (running) llm.stop(); $("write").hidden = true; }
  function render() {
    $("wrBody").innerHTML = `
      <div class="chips">${TEMPLATES.map((t) => `<button class="chipbtn" data-tpl="${t.id}" aria-pressed="${t.id === tpl.id}">${esc(t.name)}</button>`).join("")}</div>
      <form id="wrForm">
        ${tpl.fields.map(([k, label, ph, req]) => `<label class="f" for="w_${k}">${esc(label)}</label><textarea class="field wr-in" id="w_${k}" data-k="${k}" placeholder="${esc(ph)}" ${req ? "required" : ""}></textarea>`).join("")}
        <div class="two">
          <div><label class="f" for="wrTone">Tone</label><select class="field" id="wrTone"><option value="formal">Professional</option><option value="simple">Simple</option><option value="warm">Warm</option></select></div>
          <div><label class="f" for="wrLen">Length</label><select class="field" id="wrLen"><option value="short">Short</option><option value="medium" selected>Medium</option><option value="long">Long</option></select></div>
        </div>
        <div class="row"><button class="btn pri wide" id="wrGo">Write it</button></div>
        <p class="hint">Don't type real patient names or hospital numbers. Always check and edit the draft: it's a starting point, and the AI can be wrong.</p>
      </form>
      <div id="wrOut" hidden><div class="msg bot wr-out" id="wrText"></div>
        <div class="row"><button class="mini" id="wrCopy">Copy</button><button class="mini" id="wrChat">Continue in chat</button><button class="mini" id="wrAgain">Try again</button></div></div>`;
    $("wrForm").onsubmit = go;
  }
  async function go(e) {
    e && e.preventDefault();
    if (running) { llm.stop(); return; }
    const v = {};
    let missing = false;
    document.querySelectorAll(".wr-in").forEach((i) => { v[i.dataset.k] = i.value.trim(); if (i.required && !v[i.dataset.k]) missing = true; });
    if (missing) return;
    const tone = $("wrTone").value, [lenTxt, max] = LENGTHS[$("wrLen").value];
    const prompt = tpl.build(v) + ` ${TONES[tone]} ${lenTxt} Use Markdown headings (##) and short paragraphs or bullet points.`;
    $("wrOut").hidden = false; $("wrText").innerHTML = '<span class="hint">Waking up the brain…</span>';
    if (!(await ensureModel())) { $("wrText").innerHTML = "<p>Download a brain first: Settings → Brain → Download &amp; start.</p>"; return; }
    running = true; $("wrGo").textContent = "Stop";
    $("wrText").scrollIntoView({ block: "start", behavior: "smooth" });
    try {
      last = await llm.chat([{ role: "system", content: system() }, { role: "user", content: prompt }], (t) => { $("wrText").innerHTML = md(t) + '<span class="tail"></span>'; }, { maxTokens: max, temperature: 0.6 });
      $("wrText").innerHTML = md(last);
      last = { prompt, text: last };
    } catch (err) { $("wrText").innerHTML = `<p>Something went wrong: ${esc(err.message || err)}</p>`; }
    finally { running = false; $("wrGo").textContent = "Write it"; }
  }
  $("writeClose").addEventListener("click", close);
  $("wrBody").addEventListener("click", async (e) => {
    const t = e.target.closest("[data-tpl]");
    if (t) { tpl = TEMPLATES.find((x) => x.id === t.dataset.tpl); render(); return; }
    if (e.target.closest("#wrCopy")) { try { await navigator.clipboard.writeText(last.text || ""); e.target.textContent = "Copied"; } catch { e.target.textContent = "Couldn't copy"; } setTimeout(() => (e.target.textContent = "Copy"), 1500); }
    if (e.target.closest("#wrAgain")) go();
    if (e.target.closest("#wrChat") && last.text) { close(); toChat(tpl.name, last.prompt, last.text); }
  });
  return { open };
}
