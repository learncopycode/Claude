// App glue: worlds & persistence, chat with Claude, undo/redo, travel,
// sequence editing, playback and video recording.
import { Engine } from './engine.js';
import { applyOps, clone, describeForAI, newWorld, space, starterWorld, uid } from './world.js';
import { aiMode, askClaude, getKey, setKey } from './ai.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'worldforge.worlds', LS_ACTIVE = 'worldforge.active', LS_HOME = 'worldforge.home';

// ---------------- persistence ----------------
function load(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }

let worlds = load(LS, null);
let homeId = load(LS_HOME, null);
if (!worlds || !Object.keys(worlds).length) {
  const w = starterWorld();
  worlds = { [w.id]: w }; homeId = w.id;
}
if (!homeId || !worlds[homeId]) homeId = Object.keys(worlds)[0];
let world = worlds[load(LS_ACTIVE, homeId)] || worlds[homeId];
const save = () => { if (playback) return; worlds[world.id] = world; store(LS, worlds); store(LS_HOME, homeId); store(LS_ACTIVE, world.id); };

// ---------------- engine ----------------
let mode = 'build';
let selected = null;
let history = []; // chat turns for Claude context
const undoStack = [], redoStack = [];
let playback = null;

const engine = new Engine($('scene'), {
  onOps: (ops, source) => runOps(ops, { source, record: false }),
  onTravel: (to) => travel(to),
  onSay: (text) => engine.say(text),
  onError: (msg) => toast(msg),
  onSelect: (spec) => select(spec),
  onFrame: () => playback && playbackFrame(),
});
engine.worldRef = world;
engine.reset(world);
engine.frameAvatar();

// Apply ops coming from Claude, a click/near trigger, or a timeline step.
function runOps(ops, { source = 'chat', record = true, undoable = true } = {}) {
  if (!ops?.length) return { summary: [] };
  // Interaction triggers during normal play still change the world, but
  // only chat edits go onto the undo stack.
  const pre = !playback && source === 'chat' ? clone(world) : null;
  if (undoable && pre) { undoStack.push(pre); redoStack.length = 0; }
  const before = world.current;
  const fx = applyOps(world, ops);
  afterChange(fx, before);
  if (record && !playback && source === 'chat' && mode === 'build' && $('captureToggle').checked) captureStep(ops, pre);
  if (!playback) save();
  return fx;
}

function afterChange(fx, beforeSpace) {
  engine.worldRef = world;
  if (world.current !== beforeSpace) arrive(beforeSpace);
  else engine.sync(world);
  fx.say?.forEach(t => engine.say(t));
  if (fx.camera) engine.moveCamera(fx.camera);
  if (fx.avatarMove?.position) engine.placeAvatar(fx.avatarMove.position);
  if (fx.avatarMove?.walkTo) engine.walkTo({ x: fx.avatarMove.walkTo[0], z: fx.avatarMove.walkTo[2] });
  renderSpaces(); renderSteps(); updateUndo();
}

// Arriving in a space: rebuild and stand next to the portal back.
function arrive(fromSpace) {
  engine.reset(world);
  const back = space(world).entities[`portal-${fromSpace}`];
  const p = back?.position || [0, 0, 0];
  engine.placeAvatar([p[0], 0, p[2] - 3]);
  engine.frameAvatar();
  toast(`Welcome to ${space(world).name}`);
}

function travel(to) {
  if (!world.spaces[to] || to === world.current) return;
  const from = world.current;
  world.current = to;
  arrive(from);
  renderSpaces();
  if (!playback) save();
}

// ---------------- undo / redo ----------------
function restore(snapshot) {
  const cur = world.current;
  world = snapshot; worlds[world.id] = world;
  engine.worldRef = world;
  if (world.current !== cur) arrive(cur); else engine.sync(world);
  renderAll(); save();
}
function undo() { if (!undoStack.length || playback) return; redoStack.push(clone(world)); restore(undoStack.pop()); toast('Undone'); }
function redo() { if (!redoStack.length || playback) return; undoStack.push(clone(world)); restore(redoStack.pop()); toast('Redone'); }
function updateUndo() { $('undoBtn').disabled = !undoStack.length; $('redoBtn').disabled = !redoStack.length; }
$('undoBtn').onclick = undo; $('redoBtn').onclick = redo;
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if (e.key === 'Enter') { e.preventDefault(); $('chatInput').focus(); }
  if (e.key === 'Escape') select(null);
});

// ---------------- chat ----------------
const log = $('log');
function addMsg(cls, html) {
  const d = document.createElement('div');
  d.className = 'msg ' + cls; d.innerHTML = html;
  log.append(d); log.scrollTop = log.scrollHeight;
  while (log.children.length > 40) log.firstChild.remove();
  return d;
}
function setChips(list) {
  $('chips').innerHTML = (list || []).map(s => `<button type="button">${esc(s)}</button>`).join('');
  [...$('chips').children].forEach(b => b.onclick = () => send(b.textContent));
}
let busy = false;
async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $('sendBtn').disabled = true;
  $('chatInput').value = '';
  $('chatInput').blur(); // so WASD walks right away
  addMsg('user', esc(text));
  const thinking = addMsg('thinking', 'Claude is building');
  const p = engine.avatar.group.position;
  const desc = describeForAI(world, [+p.x.toFixed(1), 0, +p.z.toFixed(1)]);
  if (selected && space(world).entities[selected]) desc.selectedEntity = selected;
  const scriptText = $('script').value.trim();
  try {
    const res = await askClaude({ message: text, mode, worldDesc: desc, history: history.slice(-8), audioScript: mode === 'sequence' ? scriptText : '' });
    thinking.remove();
    const fx = runOps(res.ops, { source: 'chat' });
    const sum = fx.summary?.length ? `<div class="ops">${esc(fx.summary.join('\n'))}</div>` : '';
    addMsg('ai', esc(res.reply) + sum);
    history.push({ role: 'user', text }, { role: 'assistant', text: res.reply + (fx.summary?.length ? ` [did: ${fx.summary.join('; ')}]` : '') });
    setChips(res.suggestions);
  } catch (err) {
    thinking.remove();
    addMsg('err', esc(err.message || String(err)));
  } finally {
    busy = false; $('sendBtn').disabled = false;
  }
}
$('chatForm').onsubmit = (e) => { e.preventDefault(); send($('chatInput').value); };

function select(spec) {
  selected = spec?.id || null;
  const t = $('selTag');
  t.hidden = !selected;
  t.textContent = selected ? `● ${spec.label || spec.id}` : '';
  t.title = 'Selected — your next message is about this. Click to clear.';
}
$('selTag').onclick = () => select(null);

// ---------------- mode ----------------
function setMode(m) {
  mode = m;
  $('modeBuild').classList.toggle('on', m === 'build'); $('modeBuild').setAttribute('aria-selected', m === 'build');
  $('modeSeq').classList.toggle('on', m === 'sequence'); $('modeSeq').setAttribute('aria-selected', m === 'sequence');
  $('seqPanel').hidden = m !== 'sequence';
  document.body.classList.toggle('seq-open', m === 'sequence');
  $('modeTag').textContent = m === 'sequence' ? 'Sequence' : 'Build';
  $('chatInput').placeholder = m === 'sequence'
    ? 'Ask Claude: “at 4s fly the camera to the house and say ‘this is home’”'
    : 'Ask Claude: “add a glowing tree that sways when I walk near it”';
  setChips(m === 'sequence'
    ? ['Make a 20-second tour of my world', 'At 0s start with a wide shot', 'Make each tree pop in one by one']
    : ['Add a red cube that spins', 'Build a small café with tables', 'Open a portal to a new space called Ocean', 'Make it sunset']);
  renderSteps();
}
$('modeBuild').onclick = () => setMode('build');
$('modeSeq').onclick = () => setMode('sequence');

// ---------------- spaces & worlds ----------------
function renderSpaces() {
  const sel = $('spaceSel');
  sel.innerHTML = Object.values(world.spaces).map(s => `<option value="${esc(s.id)}"${s.id === world.current ? ' selected' : ''}>${esc(s.name)}${s.id === 'home' ? ' ⌂' : ''}</option>`).join('');
  $('worldName').textContent = world.name;
}
$('spaceSel').onchange = (e) => travel(e.target.value);

function renderWorlds() {
  $('worldList').innerHTML = Object.values(worlds).map(w => `<li data-id="${esc(w.id)}" class="${w.id === world.id ? 'cur' : ''}"><span class="n">${esc(w.name)}</span>${w.id === homeId ? '<span class="badge">Home</span>' : `<button class="x" data-del="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">✕</button>`}</li>`).join('');
}
$('worldBtn').onclick = (e) => { e.stopPropagation(); const m = $('worldMenu'); m.hidden = !m.hidden; renderWorlds(); };
document.addEventListener('pointerdown', (e) => { if (!$('worldMenu').hidden && !$('worldMenu').contains(e.target) && e.target !== $('worldBtn') && !$('worldBtn').contains(e.target)) $('worldMenu').hidden = true; });
let pendingDelete = null;
$('worldList').onclick = (e) => {
  const del = e.target.closest('[data-del]');
  if (del) {
    const id = del.dataset.del;
    if (pendingDelete !== id) { pendingDelete = id; del.textContent = 'Sure?'; return; }
    delete worlds[id]; pendingDelete = null;
    if (world.id === id) switchWorld(homeId); else { save(); renderWorlds(); }
    return;
  }
  const li = e.target.closest('li'); if (li) switchWorld(li.dataset.id);
};
function switchWorld(id) {
  if (!worlds[id]) return;
  save();
  world = worlds[id]; undoStack.length = redoStack.length = 0; history = []; log.innerHTML = '';
  engine.worldRef = world; engine.reset(world); engine.placeAvatar([0, 0, 0]); engine.frameAvatar();
  renderAll(); save(); $('worldMenu').hidden = true;
  toast(`Opened “${world.name}”`);
}
$('newWorldForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('newWorldName').value.trim() || 'Untitled world';
  const w = newWorld(name); w.spaces.home.name = name;
  worlds[w.id] = w; $('newWorldName').value = '';
  switchWorld(w.id);
  addMsg('ai', esc(`A blank world called “${name}”. Tell me what to build first.`));
};

// export / import
$('exportBtn').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(world, null, 1)); toast('World JSON copied'); }
  catch { toast('Copy was blocked by the browser'); }
};
$('downloadBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(world, null, 1)], { type: 'application/json' }));
  a.download = `${world.name.replace(/\W+/g, '-')}.world.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
$('importBtn').onclick = () => { $('worldMenu').hidden = true; $('importDlg').showModal(); };
$('importFile').onchange = async (e) => { const f = e.target.files[0]; if (f) $('importText').value = await f.text(); };
$('importDlg').addEventListener('close', () => {
  if ($('importDlg').returnValue !== 'ok') return;
  try {
    const w = JSON.parse($('importText').value);
    if (!w.spaces || !w.spaces.home) throw new Error('not a world');
    w.id = 'w' + Date.now().toString(36); w.timeline ||= { steps: [] }; w.avatar ||= { color: '#ffcf4a', name: 'You' };
    w.current = w.spaces[w.current] ? w.current : 'home';
    worlds[w.id] = w; switchWorld(w.id);
  } catch (err) { toast('That is not a WorldForge world: ' + err.message); }
});

// ---------------- settings ----------------
async function refreshAiStatus() {
  const m = await aiMode();
  const label = { claude: 'Claude connected (artifact)', key: 'Claude connected (API key)', local: 'Offline commands — add a key in Settings for Claude' }[m];
  $('aiStatus').textContent = label;
  $('modeExplain').textContent = m === 'claude' ? 'You are using Claude through the Claude app — no key needed.' : m === 'key' ? 'Using your Anthropic API key.' : 'No Claude connection yet: simple commands work offline.';
}
$('settingsBtn').onclick = () => {
  $('apiKey').value = getKey(); $('avatarColor').value = world.avatar.color; $('avatarName').value = world.avatar.name;
  refreshAiStatus(); $('settings').showModal();
};
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'save') return;
  setKey($('apiKey').value.trim());
  world.avatar.color = $('avatarColor').value; world.avatar.name = $('avatarName').value.trim() || 'You';
  engine.setAvatarColor(world.avatar.color); save(); refreshAiStatus(); toast('Saved');
});
$('camBtn').onclick = () => engine.frameAvatar();

// ---------------- sequence editor ----------------
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function opsSummary(ops) {
  return ops.map(o => o.op === 'add' ? `+${o.label || o.text || o.shape || ''}` : o.op === 'remove' ? `−${[].concat(o.ids || o.id).join(',')}` : o.op === 'update' ? `~${o.id}` : o.op === 'camera' ? '🎥 camera' : o.op === 'say' ? `💬 “${o.text}”` : o.op).join('  ') || '(nothing yet)';
}
function renderSteps() {
  const list = $('steps');
  if ($('seqPanel').hidden) return;
  list.innerHTML = world.timeline.steps.map((s, i) => `
    <li class="step" data-i="${i}">
      <label class="at"><input type="number" min="0" step="0.5" value="${s.at}" data-f="at" aria-label="Time in seconds">s</label>
      <input class="cap" value="${esc(s.caption || '')}" placeholder="Caption / narration (optional)" data-f="caption" aria-label="Caption">
      <div class="sum">${esc(opsSummary(s.ops))}</div>
      <div class="acts"><button data-a="from">▶ From here</button><button data-a="edit">Edit ops</button><button data-a="dup">Duplicate</button><button data-a="del">Delete</button></div>
    </li>`).join('');
  const st = world.timeline.start;
  $('startInfo').textContent = st ? `Plays from a saved start scene (${Object.keys(st.spaces[st.current]?.entities || {}).length} objects in ${st.spaces[st.current]?.name}).` : 'Plays from whatever is in the scene when you press Play.';
}
$('steps').addEventListener('change', (e) => {
  const li = e.target.closest('.step'); if (!li) return;
  const s = world.timeline.steps[+li.dataset.i];
  if (e.target.dataset.f === 'at') { s.at = Math.max(0, +e.target.value || 0); world.timeline.steps.sort((a, b) => a.at - b.at); renderSteps(); }
  if (e.target.dataset.f === 'caption') s.caption = e.target.value;
  if (e.target.dataset.f === 'ops') {
    try { s.ops = JSON.parse(e.target.value); e.target.style.borderColor = ''; renderSteps(); }
    catch { e.target.style.borderColor = 'var(--rec)'; return; }
  }
  save();
});
$('steps').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const li = b.closest('.step'); const i = +li.dataset.i; const s = world.timeline.steps[i];
  if (b.dataset.a === 'del') { undoStack.push(clone(world)); world.timeline.steps.splice(i, 1); renderSteps(); save(); updateUndo(); }
  if (b.dataset.a === 'dup') { world.timeline.steps.splice(i + 1, 0, { ...clone(s), id: uid('st'), at: s.at + 1 }); renderSteps(); save(); }
  if (b.dataset.a === 'from') play({ from: s.at });
  if (b.dataset.a === 'edit') {
    if (li.querySelector('textarea')) return li.querySelector('textarea').remove();
    const ta = document.createElement('textarea');
    ta.rows = 6; ta.dataset.f = 'ops'; ta.value = JSON.stringify(s.ops, null, 1);
    ta.setAttribute('aria-label', 'Step operations JSON');
    li.append(ta); ta.focus();
  }
});
$('addStepBtn').onclick = () => {
  const last = world.timeline.steps.at(-1);
  world.timeline.steps.push({ id: uid('st'), at: last ? last.at + 2 : 0, caption: '', ops: [] });
  renderSteps(); save();
};
$('setStartBtn').onclick = () => {
  world.timeline.start = { current: world.current, spaces: clone(world.spaces) };
  renderSteps(); save(); toast('Start scene saved — Play will always begin from here');
};
function captureStep(ops, pre) {
  // The start scene is the world as it was before the first captured edit.
  if (!world.timeline.start) world.timeline.start = { current: pre.current, spaces: clone(pre.spaces) };
  const last = world.timeline.steps.at(-1);
  world.timeline.steps.push({ id: uid('st'), at: last ? last.at + 2.5 : 1, caption: '', ops: ops.filter(o => o.op !== 'timeline') });
  renderSteps();
}
$('captureToggle').onchange = (e) => {
  if (e.target.checked) {
    world.timeline.start = { current: world.current, spaces: clone(world.spaces) };
    save(); renderSteps();
    toast('Capturing: each change you make in Build mode becomes a step');
  }
};
$('suggestBtn').onclick = () => {
  if (!$('script').value.trim()) { toast('Write a script first (or load audio and type what is said)'); return; }
  setMode('sequence');
  send('Suggest a sequence of steps that matches my narration script: what should appear, change or disappear, and where the camera should look, at each line. Replace the current sequence.');
};

// audio
const audio = $('audio');
$('audioFile').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  audio.src = URL.createObjectURL(f); audio.hidden = false;
  toast(`Audio loaded: ${f.name}`);
};

// ---------------- playback & recording ----------------
function play({ from = 0, record = false } = {}) {
  if (playback) return stop();
  const steps = world.timeline.steps;
  if (!steps.length) { toast('Add some steps first'); return; }
  const snapshot = clone(world);
  const st = world.timeline.start;
  if (st) { world.spaces = clone(st.spaces); world.current = st.current; }
  engine.reset(world);
  engine.playing = true;
  // Fast-forward steps before the start time.
  let idx = 0;
  while (idx < steps.length && steps[idx].at < from) { applyOps(world, steps[idx].ops); idx++; }
  engine.sync(world, { animate: false });
  const end = Math.max(steps.at(-1).at + 3, audio.src ? (audio.duration || 0) : 0);
  playback = { snapshot, idx, from, start: performance.now(), end, record: null };
  if (audio.src) { audio.currentTime = from; audio.play().catch(() => {}); }
  if (record) startRecording();
  document.body.classList.add('playing');
  $('playBtn').textContent = '■ Stop'; $('playBtn').classList.add('on');
}
function elapsed() {
  if (audio.src && !audio.paused) return audio.currentTime;
  return playback.from + (performance.now() - playback.start) / 1000;
}
function playbackFrame() {
  const t = elapsed();
  const steps = world.timeline.steps;
  while (playback.idx < steps.length && steps[playback.idx].at <= t) {
    const s = steps[playback.idx++];
    const before = world.current;
    const fx = applyOps(world, s.ops);
    if (world.current !== before) { engine.reset(world); } else engine.sync(world);
    fx.say.forEach(x => engine.say(x));
    if (fx.camera) engine.moveCamera(fx.camera);
    if (fx.avatarMove?.walkTo) engine.walkTo({ x: fx.avatarMove.walkTo[0], z: fx.avatarMove.walkTo[2] });
    if (fx.avatarMove?.position) engine.placeAvatar(fx.avatarMove.position);
    if (s.caption) showCaption(s.caption);
    document.querySelectorAll('.step').forEach(li => li.classList.toggle('live', +li.dataset.i === playback.idx - 1));
  }
  if (playback.record) drawRecordFrame();
  if (t > playback.end) stop();
}
let capTimer;
function showCaption(text) {
  const c = $('caption'); c.textContent = text; c.hidden = false;
  clearTimeout(capTimer); capTimer = setTimeout(() => (c.hidden = true), 3500);
  if (playback) playback.caption = { text, until: performance.now() + 3500 };
}
function stop() {
  if (!playback) return;
  const pb = playback; playback = null;
  engine.playing = false;
  audio.pause();
  if (pb.record) stopRecording(pb.record);
  world = pb.snapshot; worlds[world.id] = world; engine.worldRef = world;
  engine.reset(world); engine.frameAvatar();
  $('caption').hidden = true;
  document.body.classList.remove('playing');
  $('playBtn').textContent = '▶ Play'; $('playBtn').classList.remove('on');
  $('recBtn').classList.remove('on');
  renderAll();
}
$('playBtn').onclick = () => (playback ? stop() : play());
$('recBtn').onclick = () => (playback ? stop() : play({ record: true }));

let audioNode, audioDest, audioCtx;
function startRecording() {
  if (!window.MediaRecorder) { toast('Recording is not supported in this browser'); return; }
  const src = $('scene');
  const comp = document.createElement('canvas');
  comp.width = src.width; comp.height = src.height;
  const stream = comp.captureStream(30);
  try {
    if (audio.src) {
      audioCtx ||= new AudioContext();
      audioNode ||= audioCtx.createMediaElementSource(audio);
      audioDest ||= audioCtx.createMediaStreamDestination();
      audioNode.connect(audioDest); audioNode.connect(audioCtx.destination);
      audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
  } catch {}
  const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${world.name.replace(/\W+/g, '-')}-sequence.${(rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
    toast('Video saved — if nothing downloaded, open the app outside the Claude viewer to record');
  };
  rec.start(250);
  playback.record = { rec, comp, ctx: comp.getContext('2d') };
  $('recBtn').classList.add('on');
}
function drawRecordFrame() {
  const { comp, ctx } = playback.record; const src = $('scene');
  if (comp.width !== src.width || comp.height !== src.height) { comp.width = src.width; comp.height = src.height; }
  ctx.drawImage(src, 0, 0);
  const cap = playback.caption;
  if (cap && performance.now() < cap.until) {
    const fs = Math.round(comp.height * 0.045);
    ctx.font = `600 ${fs}px Sora, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = Math.min(ctx.measureText(cap.text).width + fs * 1.4, comp.width * 0.92);
    const y = comp.height * 0.76;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect((comp.width - w) / 2, y - fs, w, fs * 2, fs * 0.4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(cap.text, comp.width / 2, y, comp.width * 0.88);
  }
}
function stopRecording(r) { try { r.rec.stop(); } catch {} try { audioNode?.disconnect(audioDest); } catch {} }

// ---------------- misc ----------------
let toastTimer;
function toast(text) {
  const t = $('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
}
function renderAll() { renderSpaces(); renderSteps(); updateUndo(); }

renderAll();
setMode('build');
refreshAiStatus();
addMsg('ai', esc(`Hi! You're standing in “${world.name}”. Walk with WASD or click the ground. Tell me what to build — one step at a time — and switch to Sequence to turn it into a video.`));
