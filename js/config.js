// ===== Brand & business settings: edit these to rebrand or change prices =====
export const CONFIG = {
  APP_NAME: "NurseHub AI",
  TAGLINE: "Your private study partner and assistant, on your phone.",
  ASSISTANT_DEFAULT: "Nova", // name new users' assistant starts with (they can rename it)
  VERSION: "6.2.3",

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
  "Stops the crash loop: if iOS closes the app for using too much memory, it reopens safely without loading the brain",
  "Low-memory mode now uses noticeably less memory and turns on automatically after a crash",
  "One-tap switch to the lightest-memory brain if crashes keep happening, with memory needs shown for each brain",
  "Voice calls no longer hang up on their own (6.2.1)",
];
