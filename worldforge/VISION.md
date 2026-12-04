# WorldForge: vision, gaps and a path to reality

## The idea in one line

**A world you walk around in instead of a chat window.** You talk to an AI builder
from inside a 3D space you own. Every request is a small step you can see, undo and
replay. Your space can turn into a video, a game, an app, or a place other people
visit.

## Is it a good idea?

Yes. Three things make it more than "a chatbot plus a 3D view":

1. **Step-by-step, undoable building.** Most AI generators do "one big prompt, then
   you get what you get." Here you build in a loop, one change at a time. People can
   steer that, it's cheaper, and the AI makes fewer mistakes because each step is small.
2. **The build history is the content.** Every step is recorded, so the build itself
   can be replayed as a video, a tutorial or a "making of." Creators get content for
   free just by building.
3. **Spaces as containers for projects.** "A world inside a world" is a navigable
   project folder. Walk into the portal for project X and you're in project X. That's
   a new way to organise work, and it stays fun.

It's also realistic. The prototype in this folder already does the core loop.
Everything below is building out from there, not a research problem.

## What exists now (prototype)

- A walkable world with a character, an AI chat bar, and step-by-step ops with undo
- Spaces connected by portals, a Home world, and extra project worlds
- Claude-written behaviours (scripts, triggers, animations), so the functionality is open-ended
- Sequence mode with timed steps, captions, camera moves, audio, "suggest from script", capture-build-as-video, and recording
- Export and import of worlds as JSON

## Gaps you haven't mentioned yet (by importance)

### 1. Good-looking 3D content
Primitives get you prototypes, not delight. A world people want to share needs:
- **An asset pipeline.** Text-to-3D models (generated meshes), a curated library of
  low-poly models (glTF), and an "import my own model" option.
- **Materials and lighting.** Textures, sky boxes, post-processing (bloom, ambient
  occlusion) and weather.
- **Terrain.** Hills, paths and water that you can sculpt by asking ("raise a hill behind the house").
- **Style consistency.** A world-level "art direction" setting (low-poly, cozy, sci-fi,
  realistic), so every new object matches.

### 2. Safety of "infinite functionality"
Today, scripts run directly in the page. That's fine for your own world. Once worlds
are shared, it isn't. You need:
- **Sandboxed scripts.** Run behaviours in a Web Worker or an isolated runtime (QuickJS/WASM)
  with a narrow API (move this object, listen to this event). No DOM, network or storage.
- **Permissions per world.** For example, "this world wants to use your microphone".
- **Moderation** of shared worlds, names and assets.

### 3. Real application logic, not only scenery
For "turn my world into an app," the world needs app parts:
- **Data.** Per-world storage (a guestbook, high scores, inventory), plus forms and buttons
  as 3D objects.
- **UI panels in 3D.** Screens, menus and HUDs that Claude can place.
- **Events and state machines.** "When all 3 crystals are collected, open the gate."
- **APIs.** Calling external services (weather, payments) through a controlled proxy.
- **Export targets.** A standalone web app (single HTML/PWA), a mobile app wrapper, a
  game build, or a 2D web page made from the same content.

### 4. Memory and project understanding
The AI needs to understand a world that grows huge.
- **A scene graph Claude can search** instead of sending the whole world on every message.
- **Named intents.** "This area is the shop" or "this is Act 2 of my video", so requests
  like "make the shop busier" work.
- **Per-world notes** where Claude keeps track of the plan, style and to-dos.

### 5. Version control for worlds
Undo helps in one session. Projects need more:
- Checkpoints, branches ("try a night version"), compare, merge, and a visual history
  you can walk through.
- That same history drives the "replay the build" video feature.

### 6. The video studio (expanding Sequence mode)
- **A real timeline.** Tracks for camera, objects, audio and captions, with drag-to-retime and easing curves.
- **Speech-to-script.** Upload audio, get an automatic transcript with timestamps, then
  Claude proposes visuals for each line. You approve or edit each one.
- **Voices.** Text-to-speech narration, and lip-sync for your character.
- **Camera language.** Dolly, orbit, close-up and "follow the character" presets. Make
  aspect ratios (9:16 for shorts, 16:9) first-class options.
- **Export.** MP4 rendering on a server for high quality, plus auto-generated thumbnails.

### 7. Multiplayer and the "digital world"
This is your long-term vision, and these are the pieces it needs:
- **Identity.** Accounts, avatars and a Home world address (like a URL or a "plot").
- **A world map** of how worlds connect: your Home, friends' worlds and public places.
  Portals between people's worlds.
- **Real-time presence.** Other people walking around, voice and text chat, and
  co-building. Each person's AI requests are applied as ops, which already fits this design.
- **Permissions.** Who can visit, who can build, and which areas are private.
- **A server layer.** WebSocket or CRDT sync of world state (for example Yjs or
  Colyseus), with authoritative storage.

### 8. Economy (digital currency and buying what people make)
- **Start with a simple marketplace:** objects, behaviours, world templates and
  "experiences" for sale, paid in regular money (Stripe), with creator payouts.
- Add **credits** inside the app (they also pay for AI usage), and only then consider
  crypto or tokens, if there's a real reason. Payments, KYC, tax and consumer protection
  are the hard part here, not the technology.
- **Provenance.** Track who made what, so remixing is allowed and credited (as
  "remix of …", with a revenue share).

### 9. Cost and performance
- Every AI step costs money. You need caching (prompt caching on the big system prompt
  and world summary), smaller or faster models for simple edits and the best model for
  hard ones, and per-user quotas or credits.
- 3D on phones: level-of-detail, instancing for repeated objects (forests), and
  loading spaces only when you enter them (already the case).

### 10. Onboarding and discoverability
- A **guided first five minutes**: build your house, add a pet, make a 10-second clip.
- **Templates**: a café, a classroom, a gallery, a pitch-deck world, a game level.
- **Accessibility**: voice input (talk to build), keyboard-only control, captions, and
  a reduced-motion setting.

## How it could become a real product

| Phase | Goal | Key work |
|---|---|---|
| **0. Prototype** *(this repo)* | Prove the loop feels magical | Done: chat → ops → undo, spaces, sequence/video |
| **1. Creator alpha** (~2–3 months, small team) | Worlds you'd show a friend | Accounts and cloud save, glTF asset library and text-to-3D, sandboxed scripts, a better timeline, MP4 export, share links that let people visit read-only |
| **2. Social beta** | Visit each other | Real-time multiplayer, Home addresses, a world map, permissions, voice chat, moderation |
| **3. Platform** | Creators earn | Marketplace, credits, remixing, export to app/PWA, public APIs/SDK for behaviours |

**Suggested tech stack:** Three.js or Babylon.js in the browser (WebGPU later), with a
TypeScript backend, Postgres and object storage for assets, a CRDT/WebSocket sync
service, a worker sandbox for scripts, and the Claude API as the builder. Use tool
use / structured outputs for ops and prompt caching for the world context. Use a
Managed Agent for long "build me a whole level" jobs that run in the background.

## Risks to keep in mind

- **"Do everything" scope.** The platforms this resembles (Roblox, Minecraft, Rec Room,
  Horizon) took years. Win first on one sharp use case. **"Make short explainer videos
  by building a 3D scene with AI"** is the strongest wedge, because it pays off on day one
  and every video becomes an ad for the app.
- **AI quality drops as worlds grow.** Invest early in the scene summary and memory (gap 4).
- **Safety of user code and content** (gap 2) becomes a blocker as soon as worlds are shared.
- **Costs.** Price AI usage into credits from the start.

## Feature ideas to keep in the back pocket

- **Talk to build.** Push-to-talk voice in place of typing, so you speak while walking around.
- **"Explain this world"**: Claude gives visitors a guided tour.
- **NPCs powered by Claude** that live in your world and answer visitors.
- **Live data in 3D**: dashboards as rooms, and a "memory palace" where notes are placed in space.
- **Education**: teachers build lessons as walkable worlds, and students replay them as videos.
- **Screenshot-to-world**: paste a photo or sketch and Claude lays out a first draft.
- **Time-lapse of your Home world** over months, as a shareable story.
