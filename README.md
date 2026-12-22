# Dérive

A pocket recorder and journal for drifting. Everything you capture stays in the phone's browser; this repository holds only the app.

## Put it online (GitHub Pages, free)

1. Make a new **public** repository called `derive`.
2. Add file, Upload files: upload every file in this folder (no subfolders), then Commit.
3. Settings, Pages: Source "Deploy from a branch", branch `main`, folder `/ (root)`, Save.
4. After a minute or two it is at `https://YOUR-NAME.github.io/derive/`.

## Put it on your phone

1. Open that address in Chrome. Menu, "Add to Home screen", Install.
2. Tap "Turn on location", then record once and allow the microphone.
3. One-tap recording: long-press the Dérive icon, then drag "Record sound" onto the Home screen.

Keep the same address. Your memories belong to it, so moving means a backup and restore.

## Walks planned by Claude

The app looks up named places around you in OpenStreetMap, then opens the Claude app with the question typed in. Copy Claude's answer, come back and paste it. No API key needed. "Shuffle one" picks places at random without Claude.

## Make it yours

Daily lines are in `prompts.js` and colour sets are at the top of `app.js`. After changing any file, raise the number in `const V` in `sw.js`.

Maps and place names: © OpenStreetMap contributors. Fonts: M PLUS Rounded 1c, Zen Kaku Gothic New, Klee One, DotGothic16 and Zen Old Mincho (SIL Open Font License).
