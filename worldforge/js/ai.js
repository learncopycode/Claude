// Claude layer. Three ways to reach Claude, tried in order:
//  1. Claude artifact runtime (window.claude.use('sample')) — no key needed
//     when this page is opened as a Claude artifact.
//  2. Anthropic API with a key the user pastes (stored in localStorage only).
//     Buildless app, so raw HTTP + the direct-browser-access CORS header.
//  3. A small local command parser, so the app works with no AI at all.
//
// Claude never touches the scene directly: it returns a JSON list of "ops"
// (world.js applyOps) — small, reviewable, undoable steps.

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';
const KEY = 'worldforge.apiKey';

export const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setKey = (k) => { try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); } catch {} };

let samplePromise;
function getSample() {
  if (!samplePromise) samplePromise = window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null);
  return samplePromise;
}
export async function aiMode() {
  if (await getSample()) return 'claude';
  return getKey() ? 'key' : 'local';
}

export const SYSTEM = `You are the builder inside WorldForge, a walkable 3D space. The user is a character standing in the world and talks to you through a chat bar. You build the world ONE STEP AT A TIME: do what this message asks (no more), then suggest a few natural next steps.

Coordinates: metres, y is up, ground is y=0, the avatar starts near [0,0,0] facing -z. Positions are the BASE of an object (it sits on the ground at y=0). Keep things within the ground radius (env.groundSize/2). Place new things where the user can see them: in front of the avatar (more negative z) and not on top of existing entities unless asked.

Reply with ONLY a JSON object, no prose around it:
{"reply": "1-2 friendly sentences on what you did", "ops": [ ... ], "suggestions": ["short next step", "...", "..."]}

OPS (applied in order):
- {"op":"add","id":"kebab-id","shape":S,"position":[x,y,z],"rotation":[degX,degY,degZ],"scale":[sx,sy,sz] or number,"size":1,"color":"#hex", ...props}
  S = box | sphere | cylinder | cone | torus | capsule | octahedron | rock | plane | water | tree | house | portal | light | text | group
  props: label (floating name), text (for shape "text"), textSize, emissive "#hex" + glow, opacity 0-1, metalness, roughness, wireframe, roof (house roof colour), trunk (tree trunk colour), intensity/distance (light).
  Compose complex things (cars, robots, furniture, stages) with "shape":"group" and "parts":[ ...child specs with positions relative to the group... ].
  anim: {"type":"spin|bob|pulse|orbit|sway","speed":1,"axis":"y","amount":0.4,"radius":3,"center":[x,y,z]}
  onClick: [ops] — run when the user clicks it. onNear: [ops] (+ "nearDistance") — run when the avatar walks within range.
  script: JS function BODY for custom behaviour, run every frame as (self, dt, t, api). self is a THREE.Object3D; api = {THREE, avatar (Vector3), time, get(id)->Object3D, say(text), run(ops), distanceToAvatar(obj), state (persistent object for this entity), spec}. Keep scripts short and safe; no network, no DOM. Example: "self.position.y = 1 + Math.sin(t*2)*0.5;"
- {"op":"update","id":"...","...any props to change"} (id "*" = everything in the space; set a prop to null to remove it)
- {"op":"remove","id":"..."} or {"op":"remove","ids":[...]}
- {"op":"clear"} — empty the current space
- {"op":"env","preset":"day|sunset|night|space|ocean|desert|snow", optional "sky","ground","fog","sun","ambient","groundSize","groundVisible"}
- {"op":"space","id":"...","name":"...","preset":"..."} — create a new space (a world within the world)
- {"op":"portal","to":"spaceId","toName":"...","preset":"...","position":[x,0,z],"color":"#hex"} — walkable portal; creates the target space and a return portal if needed
- {"op":"goto","space":"spaceId"} — take the user there
- {"op":"say","text":"..."} — speech bubble above the user's character
- {"op":"camera","position":[x,y,z],"target":[x,y,z],"duration":2,"follow":false}
- {"op":"avatar","color":"#hex","walkTo":[x,0,z],"position":[x,0,z]}
- {"op":"timeline","mode":"append|replace","steps":[{"at":seconds,"caption":"on-screen text / narration line","ops":[...]}],"removeIds":[...]}
  The timeline is the "Sequence" that plays when the user presses Play (for making videos). Steps run at their time. Entities added in steps pop in; removed ones shrink away. Use camera ops in steps for shots. Only touch the timeline when the user is talking about the sequence/video/order/play, or you are in SEQUENCE mode.

Rules: reuse existing ids when changing things ("make it bigger" = update the most recently added or most relevant entity). Prefer anim/onClick/onNear over script; use script when the user asks for real behaviour (physics-ish motion, following the player, counters, games). If a request is huge, do the first sensible slice and suggest the rest. If something can't be done with these ops, say so in reply and offer the closest thing.`;

function buildPrompt({ message, mode, worldDesc, history, audioScript }) {
  const parts = [];
  parts.push(`MODE: ${mode === 'sequence' ? 'SEQUENCE (the user is editing the play-button sequence for a video)' : 'BUILD (live editing of the space)'}`);
  parts.push('CURRENT WORLD STATE:\n' + JSON.stringify(worldDesc));
  if (audioScript) parts.push('NARRATION SCRIPT / AUDIO (timestamps are seconds into the video):\n' + audioScript);
  if (history.length) parts.push('RECENT CONVERSATION:\n' + history.map(h => `${h.role === 'user' ? 'User' : 'You'}: ${h.text}`).join('\n'));
  parts.push('USER MESSAGE:\n' + message);
  return parts.join('\n\n');
}

export async function askClaude(ctx) {
  const sample = await getSample();
  const prompt = buildPrompt(ctx);
  if (sample) {
    try {
      const parsed = await sample.json(SYSTEM + '\n\n' + prompt, { cache: false });
      return normalize(parsed);
    } catch (err) {
      if (!['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(err?.code)) throw new Error(err?.message || 'Claude could not answer');
    }
  }
  const key = getKey();
  if (key) return normalize(extractJSON(await callAPI(key, prompt)));
  return localParse(ctx.message, ctx.worldDesc, ctx.mode);
}

async function callAPI(key, prompt) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    if (res.status === 401) throw new Error('That API key was rejected (401). Check it in Settings.');
    if (res.status === 429) throw new Error('Rate limited by the API — wait a moment and try again.');
    throw new Error(`Claude API error ${res.status}: ${detail}`);
  }
  const data = await res.json();
  if (data.stop_reason === 'refusal') throw new Error('Claude declined that request.');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  if (data.stop_reason === 'max_tokens' && !text.trim().endsWith('}')) throw new Error('The answer was too long and got cut off — try a smaller step.');
  return text;
}

export function extractJSON(text) {
  try { return JSON.parse(text); } catch {}
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch {} }
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch {} }
  return { reply: text.slice(0, 400) || 'I could not produce a change for that.', ops: [] };
}

function normalize(r) {
  if (!r || typeof r !== 'object') return { reply: 'No answer.', ops: [], suggestions: [] };
  return {
    reply: String(r.reply || r.message || 'Done.'),
    ops: Array.isArray(r.ops) ? r.ops : [],
    suggestions: Array.isArray(r.suggestions) ? r.suggestions.slice(0, 4).map(String) : [],
  };
}

// ---------------- local fallback ----------------
const COLORS = { red: '#e5484d', orange: '#f76b15', yellow: '#ffcf4a', green: '#46a758', blue: '#3e8ed0', purple: '#8e4ec6', pink: '#e93d82', white: '#f5f5f5', black: '#222222', gray: '#8b8d98', grey: '#8b8d98', brown: '#8a5a3b', gold: '#d4a72c', silver: '#c0c4cc', cyan: '#4ccce6', teal: '#12a594' };
const SHAPES = { cube: 'box', box: 'box', block: 'box', sphere: 'sphere', ball: 'sphere', orb: 'sphere', cylinder: 'cylinder', pillar: 'cylinder', cone: 'cone', torus: 'torus', ring: 'torus', donut: 'torus', capsule: 'capsule', crystal: 'octahedron', gem: 'octahedron', rock: 'rock', stone: 'rock', tree: 'tree', trees: 'tree', house: 'house', home: 'house', houses: 'house', lamp: 'light', light: 'light', pond: 'water', lake: 'water', water: 'water', sign: 'text', text: 'text' };
const NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 };

export function localParse(msg, w, mode) {
  const m = msg.toLowerCase().trim();
  const ents = w.currentSpace.entities;
  const last = ents[ents.length - 1];
  const findTarget = () => {
    for (const e of [...ents].reverse()) {
      const words = [e.id, e.label, e.text, e.shape].filter(Boolean).join(' ').toLowerCase();
      if (m.split(/\W+/).some(word => word.length > 2 && words.includes(word) && !['the', 'make', 'remove', 'delete', 'spin', 'all'].includes(word))) return e;
    }
    return /\b(it|that|this)\b/.test(m) ? last : null;
  };
  const color = Object.keys(COLORS).find(c => new RegExp(`\\b${c}\\b`).test(m));
  const sugg = ['Add a red cube that spins', 'Make it night', 'Open a portal to a new space called Ocean'];
  const note = ' (Offline mode: connect Claude in Settings for open-ended requests.)';

  for (const p of ['day', 'sunset', 'night', 'snow', 'desert', 'ocean', 'space']) {
    if (new RegExp(`\\b(make it|set|switch to|change to)\\b.*\\b${p}\\b`).test(m) || m === p) return { reply: `Switched to ${p}.`, ops: [{ op: 'env', preset: p }], suggestions: sugg };
  }
  let mm;
  if ((mm = m.match(/(?:portal|door|gate)\s+(?:to|into)\s+(?:a\s+)?(?:new\s+)?(?:space\s+|world\s+)?(?:called\s+)?["']?([\w\s-]+?)["']?$/))) {
    const name = mm[1].trim(); const id = name.replace(/\s+/g, '-');
    const preset = ['ocean', 'desert', 'snow', 'night', 'space', 'sunset'].find(p => name.includes(p)) || 'day';
    return { reply: `Opened a portal to "${name}". Walk into it to travel.`, ops: [{ op: 'portal', to: id, toName: name, preset, position: [6, 0, -10] }], suggestions: [`Go to ${name}`, 'Add trees around the portal'] };
  }
  if ((mm = m.match(/^(?:go|travel|take me)\s+(?:to|home)\s*(.*)$/))) {
    const target = (mm[1] || 'home').trim().replace(/\s+/g, '-') || 'home';
    return { reply: `Taking you to ${target}.`, ops: [{ op: 'goto', space: target }], suggestions: [] };
  }
  if (/\b(clear|reset|empty)\b.*\b(everything|all|space|world)\b/.test(m)) return { reply: 'Cleared this space.', ops: [{ op: 'clear' }], suggestions: sugg };
  if (/\b(remove|delete|hide|get rid of|disappear)\b/.test(m)) {
    const t = findTarget();
    return t ? { reply: `Removed ${t.label || t.id}.`, ops: [{ op: 'remove', id: t.id }], suggestions: sugg } : { reply: 'Which object? Click it or name it.' + note, ops: [], suggestions: [] };
  }
  if (/\b(spin|rotate|bob|float|pulse|sway|orbit)\b/.test(m) && !/\badd|create|make a|place|put\b/.test(m)) {
    const t = findTarget() || last; const type = m.match(/\b(spin|bob|float|pulse|sway|orbit)\b/)?.[1] || 'spin';
    return t ? { reply: `${t.id} now ${type}s.`, ops: [{ op: 'update', id: t.id, anim: { type, speed: 1 } }], suggestions: sugg } : { reply: 'Nothing to animate yet.', ops: [], suggestions: sugg };
  }
  if (/\b(bigger|larger|smaller|tiny|huge)\b/.test(m)) {
    const t = findTarget() || last; if (!t) return { reply: 'Nothing to resize yet.', ops: [], suggestions: sugg };
    const f = /bigger|larger|huge/.test(m) ? 1.6 : 0.6; const s = (t.scale || [1, 1, 1]).map(v => +(v * f).toFixed(2));
    return { reply: `Resized ${t.id}.`, ops: [{ op: 'update', id: t.id, scale: s }], suggestions: sugg };
  }
  if (color && /\b(make|paint|color|colour|turn)\b/.test(m) && !/\b(add|create|place|put)\b/.test(m)) {
    const t = findTarget() || last;
    return t ? { reply: `Painted ${t.id} ${color}.`, ops: [{ op: 'update', id: t.id, color: COLORS[color] }], suggestions: sugg } : { reply: 'Nothing to paint yet.', ops: [], suggestions: sugg };
  }
  const shapeWord = Object.keys(SHAPES).find(s => new RegExp(`\\b${s}\\b`).test(m));
  if (shapeWord) {
    const shape = SHAPES[shapeWord];
    const nWord = m.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/)?.[1];
    const n = Math.min(20, nWord ? (+nWord || NUMS[nWord] || 1) : 1);
    const ops = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI - Math.PI / 2;
      const pos = n === 1 ? [((Math.random() * 6) - 3).toFixed(1) * 1, 0, -6 - Math.random() * 3] : [Math.sin(ang) * 7, 0, -8 + Math.cos(ang) * 3];
      const spec = { op: 'add', shape, position: pos.map(v => +(+v).toFixed(2)) };
      if (color) spec.color = COLORS[color];
      if (shape === 'text') { spec.text = msg.match(/["“](.+?)["”]/)?.[1] || 'Hello world'; spec.position[1] = 2; }
      if (shape === 'light') spec.position[1] = 3;
      if (/spin|rotat/.test(m)) spec.anim = { type: 'spin', speed: 1 };
      if (/float|bob|hover/.test(m)) spec.anim = { type: 'bob', speed: 1 };
      ops.push(spec);
    }
    let timelineOps = null;
    if (mode === 'sequence' || /\b(after|at|seconds?|then)\b.*\d/.test(m)) {
      const at = +(m.match(/(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?\b/)?.[1] ?? 0);
      timelineOps = [{ op: 'timeline', mode: 'append', steps: [{ at, caption: '', ops }] }];
    }
    return { reply: timelineOps ? `Added a step at the right time in the sequence.` : `Added ${n > 1 ? n + ' ' : 'a '}${color ? color + ' ' : ''}${shapeWord}.`, ops: timelineOps || ops, suggestions: ['Make it spin', 'Make it bigger', 'Make it night'] };
  }
  return { reply: "I only understand simple commands offline — like \"add 3 trees\", \"make it night\", \"remove the house\", \"portal to ocean\"." + note, ops: [], suggestions: sugg };
}
