# Jarvis for iPhone

A private AI assistant that runs entirely on your iPhone. Chats stay on the phone and it works offline after the first download.

## What you need
- An iPhone on **iOS 26 or newer**, using **Safari** (other iPhone browsers can't run it)
- iPhone 12 or newer recommended. iPhone 15 Pro or newer for the larger models.
- About 1–2 GB of free storage

## 1. Put it online (free, one time) with GitHub Pages
1. Sign in at github.com and create a new **public** repository, e.g. `jarvis`.
2. Click **Add file → Upload files** and drag in every file from this folder (index.html, worker.js, sw.js, manifest.webmanifest and the three .png icons). Click **Commit changes**.
3. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**, then click **Save**.
4. After a minute or two, your link appears at the top of that page, like `https://YOUR-NAME.github.io/jarvis/`.

The link only delivers the app to your phone. The AI never runs on GitHub.

## 2. Install it on your iPhone
1. Open the link in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. **Open Jarvis from the new Home Screen icon.** Do the download inside the Home Screen app, not in a Safari tab. They keep separate storage, and a model downloaded in Safari won't show up in the app.

## 3. Download a brain
1. Tap the gear icon (top right).
2. Pick a model. **Llama 3.2 1B** is recommended to start.
3. Tap **Download & start**, connect to Wi-Fi if you can, and keep the screen open until it says Ready.

After that, Jarvis works in airplane mode.

## Tips
- If the app closes while loading, iOS ran out of memory. Close other apps or pick a smaller model.
- "About you" in settings gives Jarvis permanent context about you.
- Turn on "Read replies out loud" to hear answers. Voices are built into iOS and work offline.
- The mic button uses Apple's dictation, which may send audio to Apple. For fully offline input, type or use the keyboard's own mic.
- Jarvis can't control other apps (texts, alarms, calls). iOS only allows that for App Store apps.
