// ===== Brand & business settings: edit these to rebrand or change prices =====
export const CONFIG = {
  APP_NAME: "NurseHub AI",
  TAGLINE: "Your private study partner and assistant, on your phone.",
  ASSISTANT_DEFAULT: "Nova", // name new users' assistant starts with (they can rename it)
  VERSION: "6.2.1",

  // Premium
  PRICE_LIFETIME: "GH₵ 60",
  PRICE_YEAR: "GH₵ 25",
  PAYSTACK_URL: "", // paste your Paystack Payment Page link here, e.g. "https://paystack.com/pay/nursehub-ai"
  WHATSAPP: "", // your WhatsApp number in international format, digits only, e.g. "233241234567"
  SUPPORT_EMAIL: "", // optional

  // Public half of your licence signing key (safe to publish). The private half is in your key-maker file.
  LICENSE_PUBLIC_KEY: { kty: "EC", crv: "P-256", x: "IOCpIVDTvn_qhcgzt7nqblPS99vGyA4yd3s7Yi078oI", y: "bueRwz5IFP_7_oTMpO2PuXLTpTPhGnM3lSSxBhXOm-8" },
};

export const WHATS_NEW = [
  "Voice calls no longer hang up on their own: it keeps listening until you speak, and pauses after long silence",
  "Fixed calls freezing while the assistant was speaking",
  "Screen stays awake during calls",
  "Proactive assistant: exam countdowns, follow-up quizzes, personal check-in calls (from 6.2)",
];
