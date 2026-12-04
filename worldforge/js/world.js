// World state: plain JSON, so it can be saved, undone, sent to Claude and
// exported. The 3D scene is always rebuilt *from* this state (engine.js).
//
// world = {
//   id, name, current: spaceId,
//   spaces: { [id]: { id, name, env, entities: { [id]: spec } } },
//   timeline: { steps: [ { id, at, caption, ops } ] },
//   avatar: { color, name }
// }

export const ENV_PRESETS = {
  day:    { sky: '#9fd6ff', ground: '#7cc576', fog: 0.012, sun: 1.6, ambient: 0.75, time: 'day' },
  sunset: { sky: '#ffb38a', ground: '#a8a36b', fog: 0.016, sun: 1.1, ambient: 0.55, time: 'sunset' },
  night:  { sky: '#0b1430', ground: '#1f3a33', fog: 0.02,  sun: 0.25, ambient: 0.28, time: 'night' },
  space:  { sky: '#04040c', ground: '#22223a', fog: 0.0,   sun: 0.9, ambient: 0.35, time: 'space' },
  ocean:  { sky: '#8fd3f4', ground: '#2c7fb8', fog: 0.01,  sun: 1.5, ambient: 0.7, time: 'day' },
  desert: { sky: '#f6d7a0', ground: '#e0b872', fog: 0.008, sun: 1.8, ambient: 0.8, time: 'day' },
  snow:   { sky: '#dfeaf5', ground: '#f4f8fb', fog: 0.02,  sun: 1.2, ambient: 0.9, time: 'day' },
};

export function newSpace(id, name, preset = 'day') {
  return { id, name: name || id, env: { ...ENV_PRESETS[preset] || ENV_PRESETS.day, groundSize: 80 }, entities: {} };
}

export function newWorld(name = 'Home') {
  const w = {
    id: 'w' + Date.now().toString(36),
    name,
    current: 'home',
    spaces: { home: newSpace('home', 'Home') },
    timeline: { steps: [] },
    avatar: { color: '#ffcf4a', name: 'You' },
  };
  return w;
}

// A small starter home so the first screen isn't empty.
export function starterWorld() {
  const w = newWorld('Home');
  const e = w.spaces.home.entities;
  const add = (s) => (e[s.id] = s);
  add({ id: 'house', shape: 'house', position: [-6, 0, -8], scale: [1.4, 1.4, 1.4], color: '#f2e6d0', roof: '#c2553d', label: 'My house' });
  add({ id: 'tree1', shape: 'tree', position: [5, 0, -6], color: '#3f9b52' });
  add({ id: 'tree2', shape: 'tree', position: [8, 0, -2], scale: [0.8, 1.1, 0.8], color: '#4aa85e' });
  add({ id: 'tree3', shape: 'tree', position: [-11, 0, -3], color: '#2f8a46' });
  add({ id: 'sign', shape: 'text', position: [0, 3.9, -4], text: 'Welcome home — ask me to build anything', color: '#ffffff' });
  add({ id: 'crystal', shape: 'octahedron', position: [0, 1.6, -4], scale: [0.7, 1.1, 0.7], color: '#6fd3ff', emissive: '#2a8fd0', anim: { type: 'spin', speed: 0.8 }, onClick: [{ op: 'say', text: 'You found the crystal! Ask Claude to give things behaviours like this.' }] });
  return w;
}

let seq = 0;
export function uid(prefix = 'e') {
  return prefix + (Date.now() % 1e6).toString(36) + (seq++).toString(36);
}

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const space = (w) => w.spaces[w.current] || w.spaces.home;

const NUM3 = (v, d) => Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(+n)) ? v.map(Number) : d;

// Keep a spec well-formed whatever the model sent.
export function cleanSpec(s) {
  const out = { ...s };
  delete out.op;
  if (out.position) out.position = NUM3(out.position, [0, 0, 0]);
  if (out.rotation) out.rotation = NUM3(out.rotation, [0, 0, 0]);
  if (out.scale !== undefined) out.scale = typeof out.scale === 'number' ? [out.scale, out.scale, out.scale] : NUM3(out.scale, [1, 1, 1]);
  if (Array.isArray(out.parts)) out.parts = out.parts.map(cleanSpec);
  return out;
}

function deepMerge(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) o[k] = deepMerge(a[k], v);
    else if (v === null) delete o[k];
    else o[k] = v;
  }
  return o;
}

// Apply a list of ops to the world. Returns side effects the UI should act
// on (speech, camera moves, travel) and a human summary of what changed.
export function applyOps(w, ops, { quiet = false } = {}) {
  const fx = { say: [], camera: null, summary: [] };
  if (!Array.isArray(ops)) return fx;
  for (const raw of ops) {
    if (!raw || typeof raw !== 'object') continue;
    const op = raw.op;
    const sp = raw.space && w.spaces[raw.space] ? w.spaces[raw.space] : space(w);
    try {
      switch (op) {
        case 'add': {
          const id = raw.id && !sp.entities[raw.id] ? String(raw.id) : uid(raw.shape || 'e');
          const spec = cleanSpec({ ...raw, id });
          delete spec.space;
          sp.entities[id] = spec;
          fx.summary.push(`+ ${spec.label || spec.text || spec.shape || 'object'} (${id})`);
          break;
        }
        case 'update': {
          const ids = raw.id === '*' ? Object.keys(sp.entities) : [].concat(raw.ids || raw.id);
          for (const id of ids) {
            if (!sp.entities[id]) continue;
            const patch = cleanSpec(raw);
            delete patch.id; delete patch.ids; delete patch.space;
            sp.entities[id] = deepMerge(sp.entities[id], patch);
            fx.summary.push(`~ ${id}`);
          }
          break;
        }
        case 'remove': {
          for (const id of [].concat(raw.ids || raw.id)) {
            if (sp.entities[id]) { delete sp.entities[id]; fx.summary.push(`− ${id}`); }
          }
          break;
        }
        case 'clear': {
          sp.entities = {};
          fx.summary.push('cleared space');
          break;
        }
        case 'env': {
          const base = raw.preset && ENV_PRESETS[raw.preset] ? ENV_PRESETS[raw.preset] : {};
          const patch = { ...base, ...raw };
          delete patch.op; delete patch.preset; delete patch.space;
          sp.env = { ...sp.env, ...patch };
          fx.summary.push(`environment → ${raw.preset || 'custom'}`);
          break;
        }
        case 'space': {
          const id = String(raw.id || uid('s'));
          if (!w.spaces[id]) w.spaces[id] = newSpace(id, raw.name, raw.preset);
          else if (raw.name) w.spaces[id].name = raw.name;
          if (raw.env) w.spaces[id].env = { ...w.spaces[id].env, ...raw.env };
          fx.summary.push(`space "${w.spaces[id].name}"`);
          break;
        }
        case 'portal': {
          const to = String(raw.to || '');
          if (!to) break;
          if (!w.spaces[to]) w.spaces[to] = newSpace(to, raw.toName || to, raw.preset);
          const id = raw.id || `portal-${to}`;
          sp.entities[id] = cleanSpec({ id, shape: 'portal', to, position: raw.position || [0, 0, -10], color: raw.color || '#6fd3ff', label: raw.label || `→ ${w.spaces[to].name}`, rotation: raw.rotation });
          // Make sure there is a way back.
          const back = w.spaces[to];
          const backId = `portal-${sp.id}`;
          if (!back.entities[backId]) {
            back.entities[backId] = { id: backId, shape: 'portal', to: sp.id, position: [0, 0, 8], color: '#ffcf4a', label: `→ ${sp.name}` };
          }
          fx.summary.push(`portal → ${w.spaces[to].name}`);
          break;
        }
        case 'goto': {
          const to = raw.space || raw.id;
          if (w.spaces[to]) { w.current = to; fx.travel = to; fx.summary.push(`went to ${w.spaces[to].name}`); }
          break;
        }
        case 'say':
          if (raw.text) fx.say.push(String(raw.text));
          break;
        case 'camera':
          fx.camera = { position: NUM3(raw.position, null), target: NUM3(raw.target, null), duration: +raw.duration || 1.5, follow: !!raw.follow };
          break;
        case 'avatar': {
          if (raw.color) w.avatar.color = raw.color;
          if (raw.name) w.avatar.name = raw.name;
          if (raw.position || raw.walkTo) fx.avatarMove = { position: NUM3(raw.position, null), walkTo: NUM3(raw.walkTo, null) };
          fx.summary.push('avatar updated');
          break;
        }
        case 'timeline': {
          const steps = (raw.steps || []).map(s => ({
            id: s.id || uid('st'),
            at: Math.max(0, +s.at || 0),
            caption: s.caption ? String(s.caption) : '',
            ops: Array.isArray(s.ops) ? s.ops.filter(o => o && o.op !== 'timeline') : [],
          }));
          if (raw.mode === 'replace') w.timeline.steps = steps;
          else w.timeline.steps.push(...steps);
          if (raw.removeIds) w.timeline.steps = w.timeline.steps.filter(s => !raw.removeIds.includes(s.id));
          w.timeline.steps.sort((a, b) => a.at - b.at);
          fx.summary.push(`sequence: ${steps.length} step(s)${raw.mode === 'replace' ? ' (replaced)' : ''}`);
          break;
        }
        default:
          if (!quiet) fx.summary.push(`? unknown op "${op}"`);
      }
    } catch (err) {
      fx.summary.push(`! ${op}: ${err.message}`);
    }
  }
  return fx;
}

// Compact description of the world for Claude: current space in full, other
// spaces by name, the sequence by step.
export function describeForAI(w, avatarPos) {
  const sp = space(w);
  return {
    world: w.name,
    currentSpace: { id: sp.id, name: sp.name, env: sp.env, entities: Object.values(sp.entities) },
    otherSpaces: Object.values(w.spaces).filter(s => s.id !== sp.id).map(s => ({ id: s.id, name: s.name, entityCount: Object.keys(s.entities).length })),
    avatar: { ...w.avatar, position: avatarPos },
    sequence: w.timeline.steps.map(s => ({ id: s.id, at: s.at, caption: s.caption, ops: s.ops })),
  };
}
