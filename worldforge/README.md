# WorldForge — build 3D worlds by talking to Claude, one step at a time

You're a character standing in a 3D world. At the bottom is a chat bar. You ask
Claude for something, like "add a pond with a bridge", "make the lamp glow when I
walk near it", or "open a portal to a new space called Ocean". Claude makes that one
change, tells you what it did, and suggests next steps. You can undo anything.

When you want a video, switch to **Sequence**. You (or Claude) put changes on a
timeline. Press **Play** and they happen in order, with captions, camera moves and
your own audio. Press **Record** to save it as a video file.

## What works today

| Feature | How |
|---|---|
| Walkable 3D world | WASD / arrow keys (Shift to run), click the ground to walk there, drag to orbit, right-drag to pan, scroll to zoom |
| Your character | A small figure that walks, swings its arms and shows speech bubbles. Change its colour and name in ⚙ Settings |
| AI chat bar | Every message becomes a small list of **ops** (add / update / remove / env / portal / camera / say / timeline…). These are applied to the world, listed under Claude's reply, and can be undone |
| Step-by-step building | Undo/redo (Ctrl+Z / Ctrl+Shift+Z), suggestion chips after every reply, and click an object to **select** it so "make *this* bigger" knows what you mean |
| Unlimited behaviour | Besides built-in animations (spin, bob, pulse, orbit, sway) and triggers (`onClick`, `onNear`), Claude can attach a short **script** to any object that runs every frame. That covers robots that follow you, counters, mini-games and so on |
| Complex objects | Claude builds them from parts (`shape: "group"` with `parts`), such as cars, cafés, robots and stages |
| Spaces within spaces | `portal` creates a new space (ocean, desert, night sky…) and a return portal automatically. Walk through to travel, or use the space picker |
| Home world plus project worlds | Your first world is **Home** (it can't be deleted). Create more worlds for projects from the world menu (● top-left) |
| Sequence mode (video) | Timed steps with captions. Edit the time, caption or raw ops of any step. Use ▶ From here, duplicate or delete. You can save a **start scene** |
| Capture build steps | Turn it on, then build normally. Each change becomes a sequence step, so your build session turns into a replayable video |
| Audio and script | Load an audio track and write a timestamped script. **Ask Claude to suggest steps** reads the script and proposes what should appear at each line. You then fine-tune it |
| Recording | Record plays the sequence and saves a `.webm` with captions and audio |
| Export / import | Copy or download a world as JSON, or import one |

## Running it

It's a static app with no build step. Three.js is vendored in `vendor/`. Serve the
folder:

```bash
cd worldforge
python3 -m http.server 8080   # then open http://localhost:8080
```

### Connecting Claude

There are three ways, and the app picks the first one that works:

1. **Opened as a Claude artifact.** The app uses the built-in Claude capability, so no key is needed.
2. **Your Anthropic API key.** Paste it in ⚙ Settings. It's stored only in this
   browser's localStorage and sent only to `api.anthropic.com` (using direct-browser-access CORS mode).
   The app uses `claude-opus-5-5` with server-side refusal fallback turned on.
3. **Offline.** A small built-in parser handles simple commands like "add 3 red trees",
   "make it night", "remove the house" and "portal to ocean".

> ⚠️ Scripts that Claude writes run as JavaScript in your browser tab. That's what
> makes "add any functionality" possible. Import only worlds you trust, because an
> imported world's scripts run too.

## Layout

```
index.html        UI shell (top rail, chat dock, sequence panel, dialogs)
css/world.css     styling
js/world.js       world state + applyOps (the "verbs" Claude can use)
js/engine.js      Three.js scene, shapes, animations, scripts, avatar, portals
js/ai.js          Claude prompt + providers + offline parser
js/main.js        chat, undo, worlds, sequence editor, playback, recording
vendor/           three.js r170 + OrbitControls (MIT)
VISION.md         brainstorm: where this goes next
```
