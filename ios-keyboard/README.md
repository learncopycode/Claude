# ThinkBoard: an AI keyboard for iPhone

A custom iOS keyboard for ideating and note-taking. It works like a normal
keyboard, with a suggestion bar on top that uses Claude to save you typing.
Pause while typing and three suggestions appear. Tap one to insert it.

| Mode (tap the mode button to cycle) | What a suggestion does |
|---|---|
| **Complete** | Finishes your current sentence or thought |
| **Expand** | Rewrites your shorthand line (`mtg w/ sam re budget → fri`) as a clean, full note |
| **Ideas** | Adds a new bullet with a next idea, follow-up or question, matching your bullet style |

The **⏻** button pauses or resumes AI. Suggestions are never requested in
password, one-time-code, credit-card or number fields.

## What it can and can't see

Apple gives keyboards only the text around the cursor in the current field.
ThinkBoard can't read your screen, other apps or notifications. It sends that
nearby text to the Claude API only after you pause typing, and only when
**Allow Full Access** is on and AI isn't paused.

## Build and run (needs a Mac)

1. Install Xcode 16+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen):
   `brew install xcodegen`
2. `cd ios-keyboard && xcodegen generate && open ThinkBoard.xcodeproj`
3. In `project.yml`, replace every `com.example.thinkboard` with your own
   identifier, and set `DEVELOPMENT_TEAM`. Run `xcodegen generate` again.
4. Run the **ThinkBoard** scheme on your iPhone.
5. On the phone, go to Settings → General → Keyboard → Keyboards → Add New
   Keyboard → ThinkBoard. Then tap ThinkBoard and turn on **Allow Full Access**.
6. Open the ThinkBoard app, paste your Anthropic API key (from
   console.anthropic.com), then tap **Save & test**.

CI (`.github/workflows/ios-keyboard.yml`) compiles the project on a macOS
runner on every push that touches `ios-keyboard/`.

## Project layout

```
project.yml                        XcodeGen spec: app + keyboard extension, shared App Group & Keychain
App/ThinkBoardApp.swift            container app entry point
App/ContentView.swift              setup steps, API key, model, personalization, try-it box
Keyboard/KeyboardViewController.swift  keys, debounce → fetch, applying suggestions
Keyboard/SuggestionBar.swift       mode button, suggestion chips, AI on/off
Shared/ClaudeClient.swift          Messages API call (raw HTTPS, structured JSON output)
Shared/SharedSettings.swift        settings shared between app and keyboard
```

## Model and cost

The default model is `claude-opus-5-5` at low effort. You can switch to
Sonnet 5.5 or Haiku 5.5 in the app. Haiku 5.5 is the fastest and cheapest,
which suits a keyboard that makes a request after each pause in typing.

## Before publishing to the App Store

- Bring-your-own-key works for personal use and TestFlight. Most App Store
  users won't have an API key, so add a small backend that holds your key, then
  point `ClaudeClient` at it. Add sign-in and rate limiting, and charge with a
  subscription. **Never ship your own API key inside the app.**
- Apple reviews "Full Access" keyboards closely. You need a clear privacy policy
  that says what text is sent, and the keyboard must still work as a basic
  keyboard when Full Access is off (it does).
- Add an app icon, and test on several iPhone sizes and in dark mode.
- Keyboard extensions have tight memory limits (~50 MB). Keep the extension
  free of heavy dependencies.
