// Sends a "Jarvis is calling" push notification. Used by .github/workflows/jarvis-calls.yml.
import webpush from "web-push";

const env = process.env;
const manual = env.MANUAL === "true";
const perDay = Math.max(0, parseFloat(env.CALLS_PER_DAY || "3"));
const start = parseInt(env.CALL_START_HOUR || "7", 10);
const end = parseInt(env.CALL_END_HOUR || "21", 10);
const briefHourRaw = (env.BRIEFING_HOUR || "6").trim().toLowerCase();
const briefHour = briefHourRaw === "off" ? -1 : parseInt(briefHourRaw, 10);
let mode = (env.CALL_TYPE || "call").trim();
const eveRaw = (env.EVENING_HOUR || "19").trim().toLowerCase();
const eveHour = eveRaw === "off" ? -1 : parseInt(eveRaw, 10);
const who = (env.ASSISTANT_NAME || "Jarvis").trim();

if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.PUSH_SUBSCRIPTION) {
  console.log("Secrets missing: add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and PUSH_SUBSCRIPTION. Skipping.");
  process.exit(0);
}

if (!manual && new Date().getUTCHours() === briefHour) {
  mode = "briefing";
  console.log("Morning briefing time.");
} else if (!manual && new Date().getUTCHours() === eveHour) {
  mode = "nudge";
  console.log("Evening nudge time.");
} else if (!manual) {
  const hour = new Date().getUTCHours();
  const windowHours = Math.max(1, end - start);
  if (hour < start || hour >= end) { console.log(`Outside call hours (${start}:00–${end}:00). Skipping.`); process.exit(0); }
  const chance = Math.min(1, perDay / windowHours);
  const roll = Math.random();
  if (roll > chance) { console.log(`No call this hour (roll ${roll.toFixed(2)} > ${chance.toFixed(2)}).`); process.exit(0); }
  const waitMin = Math.floor(Math.random() * 45);
  console.log(`Calling after a random wait of ${waitMin} min.`);
  await new Promise((r) => setTimeout(r, waitMin * 60000));
}

const lines = [
  "Hey, got a minute? I wanted to check in on your day.",
  "Quick check-in: what are you working on right now?",
  "Time for a short study break. Want a quick quiz?",
  "How are you feeling today? Talk to me.",
  "Have you had water and something to eat recently?",
  "What's one thing you want to finish before tonight?",
  "Let's plan the rest of your day together.",
  "Tell me one thing that went well today.",
  "Want to go over something you learned this week?",
  "Just checking on you. Anything on your mind?",
];
const briefingLines = ["Good morning! Ready for your briefing?", "Morning! Let me run you through today.", "Good morning. Here's your day in a minute."];
const pickFrom = (a) => a[Math.floor(Math.random() * a.length)];
const nudgeLines = ["Got 5 minutes? I've got something for you.", "Quick one before the day ends: tap to see what's next.", "Your study partner has a suggestion for tonight.", "A few flashcards now and you'll thank yourself tomorrow."];
const body = (env.MESSAGE || "").trim() || (mode === "briefing" ? pickFrom(briefingLines) : mode === "nudge" ? pickFrom(nudgeLines) : pickFrom(lines));

webpush.setVapidDetails("mailto:jarvis@example.com", env.VAPID_PUBLIC_KEY.trim(), env.VAPID_PRIVATE_KEY.trim());
try {
  const res = await webpush.sendNotification(
    JSON.parse(env.PUSH_SUBSCRIPTION),
    JSON.stringify({ title: mode === "briefing" ? "Your morning briefing" : mode === "nudge" ? who : `${who} is calling`, body, mode: mode === "briefing" || mode === "nudge" ? mode : "" }),
    { TTL: 600, urgency: "high" }
  );
  console.log("Call sent:", res.statusCode, body);
} catch (e) {
  console.error("Push failed:", e.statusCode, e.body || e.message);
  if (e.statusCode === 404 || e.statusCode === 410) console.error("Your iPhone subscription expired. Open Jarvis → Settings → Calls → Enable again, then update PUSH_SUBSCRIPTION.");
  process.exit(1);
}
