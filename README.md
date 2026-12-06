# NurseHub AI (formerly Jarvis)

**Version 6:** a NurseHub AI brand and new icon, a splash screen and "What's new" notes, 4 more nursing decks (147 cards in total), a Premium unlock with signed keys, and a landing page at `/get/`.

**Selling Premium:**
- Edit `js/config.js` to set your prices, your Paystack Payment Page link (`PAYSTACK_URL`) and your WhatsApp number (`WHATSAPP`).
- Make each buyer's key with your private key-maker file. Never upload that file here.
- Free: chat, files, flashcards, 2 starter decks, the drug-dose calculator, tools, voice, backup and app lock.
- Premium: mock exams, drug-calc practice, the writing studio, the daily briefing and calls, all decks and accent colours.

# Jarvis for iPhone (advanced)

A private AI assistant whose brain runs entirely on your iPhone. Chats, memories, files and notes stay on the phone, and it works offline once the model has downloaded. Web search and random calls are optional.

## What's new
- **Multiple chats**: tap ☰ (top left) for your chat list, search, and new chats.
- **Memory**: say "remember that …", tap **Remember** under any message you sent, or add facts in Settings → You. Jarvis keeps them in mind in every chat.
- **Read your files**: tap **+ → Add a file** (PDF, Word .docx, .txt, .md). Then just ask questions. Answers show which file and page they came from. The **My files** button above the message box turns this on or off.
- **Tools** (type naturally, or tap **+**):
  - `what is 23*47`: calculator
  - `set a timer for 10 minutes`: keep Jarvis open while it runs
  - `remind me to revise pharmacology tomorrow at 7am`: adds an event with an alert to your iPhone Calendar, which works even when Jarvis is closed
  - `note: buy gloves` / `show my notes`
  - `what do you remember about me`
  - `Quiz me with 3 multiple-choice questions on malaria`
- **Hands-free voice call**: tap the phone icon (top right). Jarvis listens, answers out loud, then listens again. Say "bye" or tap End.
- **Random calls**: Jarvis sends a "Jarvis is calling" notification at random times. Tap it to answer and talk.
- **Web search (optional)**: turn it on in Settings → Web. A **Web search** button appears above the message box. Without a key it searches Wikipedia. With a free Tavily key (tavily.com) it searches the whole web, including news.

## Version 5
- **Starter nursing decks** (Study → Starter nursing decks): 80 ready-made cards in 5 decks: Vital signs & observations, Pharmacology essentials, Maternal & newborn care, Communicable diseases (Ghana focus) and Infection prevention & control. They're standard textbook facts, but guidelines differ and change, so check every card against your lecture notes and local protocols.
- **Writing studio** (+ → Writing studio): fill in a few details and get a structured draft. Templates: nursing care plan, SBAR handover, Gibbs reflection, case study, community health talk, email/letter and CV/personal statement. You can choose tone and length, copy the result or continue in chat. Never type real patient names, and always check and edit the draft.
- **Smart memory**: when you mention something like "my exam is on 12 January" or "I'm a level 300 nursing student", Jarvis asks **Remember this? Yes / No**.
- **Look & lock** (Settings → Look & lock):
  - Auto, light or dark theme, plus 6 accent colours.
  - App lock with a 4–6 digit passcode, optional **Face ID** (through a passkey) and auto-lock after 0, 1, 5 or 15 minutes away.
  - The lock is a privacy screen: your data isn't encrypted.
  - If you forget the passcode, the only way back in is erasing Jarvis data. Make a backup first.

## Premium update
- **Welcome setup**: a short first-run tour asks your name and what you do, then helps you pick a brain for your iPhone (Fast / Balanced / Smart) and download it. Run it again any time from Settings → Backup → Run setup again.
- **Today**: a home dashboard that opens once a day. It shows your greeting, a daily review goal ring, your streak, cards due, cards mastered, your last exam score, a 7-day chart and one-tap actions. Open it any time from ☰ → Today or + → Today.
- **Mock exam**: timed multiple-choice exams built from your flashcards. They work offline with no AI; the wrong options come from your other cards.
  - Pick a deck, the number of questions and the timer.
  - Results show your score, a breakdown by deck and every missed question. Missed cards are sent straight back for review.
- **Drug calculations**:
  - **Practice**: endless random questions (tablets, liquids/injections, IV drip rate, pump rate, weight-based, paediatric divided doses, unit conversions, infusion time), each with step-by-step working.
  - **Calculator**: the same formulas with your own numbers.
  - All the maths is exact code, not AI. It's for learning only, so always follow your local protocol and double-check high-risk doses with a colleague.
- **Backup & restore**: Settings → Backup → **Save backup** opens the share sheet. Choose "Save to Files" (iCloud Drive or Google Drive work too). **Restore** can replace everything or merge with what's there. Backups include chats, memory, notes, files, flashcards, stats and settings. The AI model isn't included; it downloads again.

## New in version 3
- **Daily briefing**: a morning "call" covering today's reminders, flashcards due, recent notes, things you asked Jarvis to remember, a tip and a question of the day. Get one any time with **+ → Daily briefing** or by saying "brief me".
  - The morning call needs the calls setup below. It arrives at 06:xx Ghana time by default. Add a repository variable `BRIEFING_HOUR` (e.g. `7`) to change the hour, or set it to `off` to stop.
  - To test it: Actions → Jarvis random calls → Run workflow → Kind of call: **briefing**.
- **Study & flashcards**: **+ → Study & flashcards** (also in the ☰ menu).
  - Make cards from one of your files, a photo, pasted notes or just a topic.
  - Review them with spaced repetition: tap **Again / Hard / Good / Easy**, and cards you find hard come back sooner.
  - **Quiz** on any deck turns it into multiple-choice questions in the chat.
  - AI-made cards can contain mistakes. Check them, and remember that topic-only cards come from the model's own knowledge.
- **Read a photo**: **+ → Read a photo**, then take a picture or pick one.
  - Jarvis pulls the text out on your phone. You can then **Read aloud**, **Explain**, **Make flashcards** or **Save to my files**.
  - Clear printed text works best; handwriting is often misread.
  - The first use downloads the photo reader (about 15 MB) and needs internet.
- **Reply language**: Settings → You → Reply language: English, French, Twi, Hausa or Ewe.
  - French works fully, including voice.
  - Twi, Hausa and Ewe are basic. Small phone models know little of them, so expect mistakes and some English. iPhone has no voices for them, so spoken replies use an English voice.

## 1. Update your repository
1. Unzip this file and open the `jarvis-iphone` folder.
2. In your GitHub repository, click **Add file → Upload files**.
3. Select **everything inside the folder** (Ctrl+A), including the `js`, `scripts` and `.github` folders and the `.nojekyll` file, and drag it onto the page. Files with the same names will be replaced.
4. Click **Commit changes**. GitHub Pages republishes in a minute or two.

> If the `.github` folder doesn't upload (Windows sometimes hides it): click **Add file → Create new file**, type the name `.github/workflows/jarvis-calls.yml`, paste in the contents of that file from the zip, and commit.

## 2. Update the app on your iPhone
Open Jarvis from the Home Screen. If you still see the old version, close it (swipe it away in the app switcher) and open it again. Your downloaded model stays.

## 3. Set up random calls (optional, about 5 minutes)
1. On your iPhone, open Jarvis **from the Home Screen icon** → Settings (gear) → **Voice & calls** → **Enable calls on this iPhone** → **Allow**.
2. Three values appear: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `PUSH_SUBSCRIPTION`. Tap **Copy** for each and send them to your PC (for example with Notes or email to yourself).
3. In your repository on GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Create three secrets with exactly those names and paste in each value.
4. Test it: go to the **Actions** tab → **Jarvis random calls** → **Run workflow**. Your iPhone should get a call within a minute. (If GitHub asks you to enable workflows first, click the green button.)

How often calls come: on average **3 a day, between 07:00 and 21:00** Ghana time. To change this, go to Settings → Secrets and variables → Actions → **Variables** tab and add:
- `CALLS_PER_DAY`, e.g. `2`
- `CALL_START_HOUR`, e.g. `8`
- `CALL_END_HOUR`, e.g. `22`

Notes:
- To stop calls, go to Actions → Jarvis random calls → **⋯ → Disable workflow**.
- GitHub turns off scheduled workflows in repositories with no activity for 60 days. If calls stop, re-enable the workflow or make any small commit.
- If you reinstall Jarvis or turn notifications off and on, tap **Enable calls** again and update the `PUSH_SUBSCRIPTION` secret.
- iPhone Focus modes and Do Not Disturb can silence calls.

## Good to know
- **Privacy**: the AI runs on your phone. Only web searches (when you turn them on) and voice input leave the phone. Voice input uses Apple's speech recognition, which may send audio to Apple. Spoken replies use built-in iPhone voices and work offline.
- **Small brain**: phone-sized models are much less capable than ChatGPT or Claude. For better answers about your files, try Qwen 2.5 1.5B or bigger if your iPhone can handle it.
- **If the app closes while thinking**, iOS ran out of memory. Pick a smaller model or close other apps.
- **Timers** only ring while Jarvis is open. For anything important, use a reminder.
- **Scanned PDFs** (photos of pages) have no text, so Jarvis can't read them.
- Jarvis can't send texts, make real phone calls or control other apps. iOS only allows that for App Store apps.
