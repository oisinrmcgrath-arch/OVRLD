/* Rep Book logic. Pure functions, no DOM. Works in the page and in node. */
(function (g) {
'use strict';
const DAY = 864e5;
const MUSCLES = ['PECS','LATS','TRAPS','FRONT DELTS','SIDE DELTS','REAR DELTS','BICEPS','TRICEPS','QUADS','HAMSTRINGS','GLUTES','CALVES','ABS','ERECTOR SPINAE','ADDUCTORS','ABDUCTORS','FOREARMS'];
const EQUIP = ['Barbell','Dumbbell','Machine','Cable','Plates','EZ Barbell','Bodyweight','Weighted Bodyweight','Kettlebell'];
const MUSCLE_LABEL = {'FRONT DELTS':'Front delts','SIDE DELTS':'Side delts','REAR DELTS':'Rear delts','ERECTOR SPINAE':'Lower back'};
const label = m => MUSCLE_LABEL[m] || (m.charAt(0) + m.slice(1).toLowerCase());

// name | equipment | main muscles | synergists
const LIB_RAW = `
Dumbbell Standing Calf Raise|Dumbbell|CALVES|
Bodyweight Calf Raise|Bodyweight|CALVES|
Glute Bridge|Bodyweight|GLUTES|HAMSTRINGS
Dumbbell Hip Thrust|Dumbbell|GLUTES|HAMSTRINGS
Nordic Hamstring Curl|Bodyweight|HAMSTRINGS|
Dumbbell Pullover|Dumbbell|LATS|PECS,TRICEPS
Decline Sit-Up|Bodyweight|ABS|
Plank|Bodyweight|ABS|
Pec Deck Chest Fly|Machine|PECS|
Cable One Arm Overhead Triceps Extension|Cable|TRICEPS|
Hammer Seated Shoulder Press|Plates|FRONT DELTS|SIDE DELTS,TRICEPS
Dumbbell Incline Bench Press|Dumbbell|PECS|FRONT DELTS,TRICEPS
Cable Lateral Raise|Cable|SIDE DELTS|
Machine Seated Leg Extension|Machine|QUADS|
Cable Straight Arm Pulldown|Cable|LATS|TRICEPS
Reverse Pec Deck|Machine|REAR DELTS|SIDE DELTS
Machine Preacher Curl|Machine|BICEPS|
Machine Hip Thrust|Machine|GLUTES|
Dumbbell Curl|Dumbbell|BICEPS|
Cable Close-Grip Lat Pulldown|Cable|LATS|TRAPS,BICEPS
Plate-Loaded Chest Press|Plates|PECS|FRONT DELTS,TRICEPS
Cable Overhead Triceps Extension (with Rope)|Cable|TRICEPS|
Cable One Arm Lateral Raise|Cable|SIDE DELTS|
Cable Pushdown (with Straight Bar)|Cable|TRICEPS|
Cable Pushdown (with Rope)|Cable|TRICEPS|
Barbell Seated Overhead Press|Barbell|FRONT DELTS|SIDE DELTS,TRICEPS
Dumbbell Hammer Curl|Dumbbell|BICEPS|
Machine Seated Row (Chest Supported)|Machine|LATS,TRAPS|BICEPS,REAR DELTS
Face Pulls|Cable|REAR DELTS|TRAPS
Seated Dumbbell Incline Curl|Dumbbell|BICEPS|
Dumbbell Standing Overhead Press|Dumbbell|FRONT DELTS|SIDE DELTS,TRICEPS
Machine Lateral Raise|Machine|SIDE DELTS|
Barbell JM Bench Press|Barbell|TRICEPS|
Cable Wide-Grip Lat Pulldown|Cable|LATS|BICEPS
Cable Curl (Straight Bar)|Cable|BICEPS|
Cable Hammer Curl|Cable|BICEPS|
Cable Seated Row|Cable|LATS,TRAPS|BICEPS,REAR DELTS
Smith Machine Bulgarian Split Squat|Plates|QUADS|GLUTES
Machine Chest Press|Machine|PECS|FRONT DELTS,TRICEPS
Machine Triceps Extension|Machine|TRICEPS|
Dumbbell Incline Triceps Extension|Dumbbell|TRICEPS|
Plate Loaded Single Leg Extension|Plates|QUADS|
Pull-Up (Neutral Grip)|Weighted Bodyweight|LATS|BICEPS,TRAPS
Dumbbell Preacher Curl|Dumbbell|BICEPS|
EZ Barbell Curl|EZ Barbell|BICEPS|
Barbell Curl|Barbell|BICEPS|
Machine Lat Pulldown|Machine|LATS|TRAPS,BICEPS
Cable Middle Fly|Cable|PECS|
Barbell Bench Press|Barbell|PECS|FRONT DELTS,TRICEPS
Bodyweight Reverse Lunge|Bodyweight|QUADS,GLUTES|
Dumbbell Bench Press|Dumbbell|PECS|TRICEPS,FRONT DELTS
Dumbbell Reverse Lunge|Dumbbell|QUADS,GLUTES|
Machine Seated Dip|Machine|PECS|FRONT DELTS,TRICEPS
Dumbbell Seated Press|Dumbbell|FRONT DELTS|SIDE DELTS,TRICEPS
Cable One Arm Curl|Cable|BICEPS|
Machine Seated Shoulder Press|Machine|FRONT DELTS|SIDE DELTS,TRICEPS
T-Bar Row (Chest Supported)|Plates|LATS,TRAPS|BICEPS,REAR DELTS
Dumbbell Lateral Raise|Dumbbell|SIDE DELTS|
Cable Triceps Pushdown (V-bar)|Cable|TRICEPS|
Cable Single Arm Rear Delt Fly|Cable|REAR DELTS|TRAPS
Dumbbell Spider Curl|Dumbbell|BICEPS|
Flat Dumbbell Fly|Dumbbell|PECS|
Barbell Reverse Spider Curl|Barbell|BICEPS|
Barbell Reverse Lunge|Barbell|QUADS,GLUTES|
Single Leg Press (Plate-Loaded)|Plates|QUADS|GLUTES
Trap-Bar Deadlift|Barbell|HAMSTRINGS,GLUTES|ERECTOR SPINAE
Machine Seated Calf Raise|Machine|CALVES|
Leg Press (Plate-Loaded)|Plates|QUADS|GLUTES
Machine Seated Crunch|Machine|ABS|
Dumbbell Romanian Deadlift|Dumbbell|HAMSTRINGS,GLUTES|ERECTOR SPINAE
Machine Seated Leg Curl|Machine|HAMSTRINGS|
Walking Lunge|Dumbbell|QUADS,GLUTES|
Dumbbell Lying Triceps Extension|Dumbbell|TRICEPS|
Barbell Romanian Deadlift|Barbell|HAMSTRINGS,GLUTES|ERECTOR SPINAE
Barbell Standing Overhead Press|Barbell|FRONT DELTS|SIDE DELTS,TRICEPS
Barbell Back Squat|Barbell|QUADS|GLUTES
Dumbbell Incline Row|Dumbbell|LATS,TRAPS|BICEPS,REAR DELTS
Cable Incline Fly|Cable|PECS|
Machine Standing Calf Raise|Machine|CALVES|
Barbell Front Squat|Barbell|QUADS|GLUTES
Hack Squat Machine|Machine|QUADS|GLUTES
Leg Press (Machine)|Machine|QUADS|GLUTES
Dumbbell Goblet Squat|Dumbbell|QUADS|GLUTES
Dumbbell Bulgarian Split Squat|Dumbbell|QUADS,GLUTES|
Smith Machine Squat|Plates|QUADS|GLUTES
Machine Lying Leg Curl|Machine|HAMSTRINGS|
Barbell Hip Thrust|Barbell|GLUTES|HAMSTRINGS
Cable Pull-Through|Cable|GLUTES|HAMSTRINGS
Machine Hip Abduction|Machine|ABDUCTORS|
Machine Hip Adduction|Machine|ADDUCTORS|
Barbell Conventional Deadlift|Barbell|HAMSTRINGS,GLUTES|ERECTOR SPINAE,TRAPS
Machine Back Extension|Machine|ERECTOR SPINAE|GLUTES
Barbell Bent-Over Row|Barbell|LATS,TRAPS|BICEPS,REAR DELTS
Barbell Pendlay Row|Barbell|LATS,TRAPS|BICEPS,REAR DELTS
Dumbbell One Arm Row|Dumbbell|LATS|TRAPS,BICEPS
Machine High Row|Machine|LATS|TRAPS,BICEPS
Pull-Up (Pronated Grip)|Weighted Bodyweight|LATS|BICEPS,TRAPS
Chin-Up|Weighted Bodyweight|LATS|BICEPS
Machine Assisted Pull-Up|Machine|LATS|BICEPS,TRAPS
Cable Neutral-Grip Lat Pulldown|Cable|LATS|BICEPS,TRAPS
Barbell Incline Bench Press|Barbell|PECS|FRONT DELTS,TRICEPS
Machine Incline Chest Press|Machine|PECS|FRONT DELTS,TRICEPS
Cable Crossover|Cable|PECS|
Dumbbell Incline Fly|Dumbbell|PECS|
Weighted Dip|Weighted Bodyweight|PECS,TRICEPS|FRONT DELTS
Push-Up|Bodyweight|PECS|FRONT DELTS,TRICEPS
Dumbbell Arnold Press|Dumbbell|FRONT DELTS|SIDE DELTS,TRICEPS
Dumbbell Rear Delt Fly|Dumbbell|REAR DELTS|TRAPS
Barbell Shrug|Barbell|TRAPS|
Dumbbell Shrug|Dumbbell|TRAPS|
Barbell Skull Crusher|EZ Barbell|TRICEPS|
Barbell Close-Grip Bench Press|Barbell|TRICEPS,PECS|FRONT DELTS
Dumbbell Overhead Triceps Extension|Dumbbell|TRICEPS|
EZ Barbell Preacher Curl|EZ Barbell|BICEPS|
Dumbbell Incline Curl|Dumbbell|BICEPS|
Cable Crunch|Cable|ABS|
Hanging Leg Raise|Bodyweight|ABS|
Ab Wheel Rollout|Bodyweight|ABS|
Standing Calf Raise (Smith Machine)|Plates|CALVES|
Dumbbell Wrist Curl|Dumbbell|FOREARMS|
`;

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ISO = /(Plank|Sit-Up|Fly|Curl|Extension|Raise|Pushdown|Pec Deck|Face Pull|Calf|Crunch|Shrug|Straight Arm|Pullover|Abduction|Adduction|Rear Delt|Wheel|Leg Raise|Kickback|Skull)/i;

function baseLibrary() {
  return LIB_RAW.trim().split('\n').map(l => {
    const p = l.split('|');
    return { id: slug(p[0]), name: p[0], eq: p[1], main: p[2].split(','), syn: p[3] ? p[3].split(',') : [], comp: !ISO.test(p[0]), custom: false };
  });
}

// ---------- csv / history ----------
function parseCSV(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; rows.push(row); row = []; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const dayIdx = n => { const m = /day\s*(\d+)/i.exec(n || ''); return m ? +m[1] : null; };

function buildHistory(csv) {
  const rows = parseCSV(csv); rows.shift();
  const map = new Map();
  for (const r of rows) {
    if (r.length < 7) continue;
    const date = r[0], end = r[1], workout = r[2], exercise = r[3];
    let w = map.get(end);
    if (!w) { w = { id: 'p' + end.replace(/\D/g, ''), date, end, name: workout, day: dayIdx(workout), ex: [], src: 'push' }; map.set(end, w); }
    const id = slug(exercise);
    let e = w.ex.find(x => x.id === id);
    if (!e) { e = { id, name: exercise, sets: [] }; w.ex.push(e); }
    e.sets.push({ r: +r[5], w: +r[6] });
  }
  return [...map.values()].sort((a, b) => a.end < b.end ? -1 : 1);
}

const suspectBase = s => s.r > 30 || s.w > 300;
// fixes: { "<workoutId>|<exId>|<setIndex>": {r?, w?, ok?} }
function applyFixes(ws, fixes) {
  fixes = fixes || {};
  for (const w of ws) for (const e of w.ex) e.sets.forEach((s, i) => {
    if (s.r0 === undefined) { s.r0 = s.r; s.w0 = s.w; }
    const f = fixes[w.id + '|' + e.id + '|' + i];
    s.r = s.r0; s.w = s.w0; s.fixed = false;
    if (f) { if (f.r != null) s.r = f.r; if (f.w != null) s.w = f.w; s.fixed = true; }
    s.x = f && f.ok ? false : suspectBase(s);
  });
  return ws;
}

const valid = s => s.r > 0 && !s.x && s.w >= 0;
const hard = s => s.i == null || s.i === '' || +s.i <= 3; // Push counts hard sets: close to, but not quite, failure
const e1rm = (w, r) => r > 0 ? w * (1 + r / 30) : 0;
const r1 = x => Math.round(x * 10) / 10;
const fmt = x => { const v = Math.round(x * 100) / 100; return String(v); };

function indexHistory(ws) {
  const byEx = new Map(), pbs = [], run = new Map();
  const tot = { workouts: 0, sets: 0, vol: 0, reps: 0 };
  const sorted = ws.slice().sort((a, b) => a.end < b.end ? -1 : 1);
  for (const w of sorted) {
    let any = false;
    for (const e of w.ex) {
      let best = 0, top = null, vol = 0, pb = false, n = 0;
      for (const s of e.sets) {
        s.pb = false;
        if (!valid(s)) continue;
        n++; any = true;
        const e1 = e1rm(s.w, s.r); vol += s.w * s.r; tot.sets++; tot.reps += s.r;
        if (e1 > best) { best = e1; top = s; }
        const prev = run.get(e.id) || 0;
        if (e1 > prev + 1e-9) { if (prev > 0) { s.pb = true; pb = true; } run.set(e.id, e1); }
      }
      if (!n) continue;
      tot.vol += vol;
      const sess = { wid: w.id, date: w.date, end: w.end, sets: e.sets, n, best, top, vol, pb, name: e.name, mode: e.mode || null, base: e.base || null };
      if (!byEx.has(e.id)) byEx.set(e.id, []);
      byEx.get(e.id).push(sess);
      if (pb) pbs.push({ date: w.date, id: e.id, name: e.name, w: top.w, r: top.r, e1: best });
    }
    if (any) tot.workouts++;
  }
  return { byEx, pbs, tot };
}

// ---------- targets ----------
function stepFor(eq, w) { if (eq === 'Dumbbell') return w < 20 ? 1 : 2; if (eq === 'Kettlebell') return 2; return 2.5; }
function describeSets(sets) {
  const vs = sets.filter(valid); if (!vs.length) return '';
  const ws = [...new Set(vs.map(s => s.w))];
  if (ws.length === 1) {
    const rs = vs.map(s => s.r);
    return rs.every(r => r === rs[0]) ? `${vs.length}×${rs[0]} @ ${fmt(ws[0])}` : `${rs.join(', ')} @ ${fmt(ws[0])}`;
  }
  return vs.map(s => `${fmt(s.w)}×${s.r}`).join(', ');
}
const maxW = ss => Math.max(...ss.sets.filter(valid).map(s => s.w));
const tReps = ss => ss.sets.filter(valid).reduce((a, s) => a + s.r, 0);
// Push: progress means more weight, or more total reps at the same weight or heavier.
function progressed(cur, prev) {
  const cw = maxW(cur), pw = maxW(prev);
  if (cw > pw + 1e-9) return true;
  return cw >= pw - 1e-9 && tReps(cur) > tReps(prev);
}
function stuckStreak(sessions) {
  let n = 0;
  for (let i = sessions.length - 1; i >= 1; i--) {
    if (sessions[i].mode || sessions[i - 1].mode) break;
    if (progressed(sessions[i], sessions[i - 1])) break;
    n++;
  }
  return n;
}
const STUCK_AT = 3;
function plateau(sessions) {
  if (!sessions || sessions.length < 5) return null;
  const n = stuckStreak(sessions);
  return n >= STUCK_AT ? { stalled: true, streak: n } : null;
}
// Push progression: add weight when every working set hits the rep target, otherwise add reps.
// Plateau breaker: one heavy session (reps do not matter), then retry the stuck weight, then swap or drop ~10%.
function nextTarget(sessions, eq, P) {
  const last = sessions && sessions[sessions.length - 1];
  if (!last) return null;
  const lastText = describeSets(last.sets);
  const W = maxW(last), step = stepFor(eq, W);
  const vs = last.sets.filter(valid), atW = vs.filter(s => Math.abs(s.w - W) < 0.01);
  const minR = atW.length ? Math.min(...atW.map(s => s.r)) : 0;
  if (last.mode === 'overload' && last.base)
    return { w: last.base.w, r: last.base.r, mode: 'retry', base: last.base, up: false, last: lastText, note: `Heavy session done. Back to ${fmt(last.base.w)} kg for ${last.base.r} reps, the weight you were stuck on.` };
  if (last.mode === 'retry' && last.base) {
    const ok = atW.length && W >= last.base.w - 1e-9 && minR >= last.base.r;
    if (!ok) { const dw = r1(Math.round(last.base.w * 0.9 / step) * step); return { w: dw, r: P, mode: 'deload', swap: true, up: false, last: lastText, note: `Still stuck. Swap the exercise, or drop about 10% to ${fmt(dw)} kg and build back up.` }; }
  }
  const st = stuckStreak(sessions);
  if (sessions.length >= 5 && st >= STUCK_AT)
    return { w: r1(W + 2 * step), r: P, mode: 'overload', base: { w: W, r: P }, up: true, last: lastText, note: `No progress for ${st} sessions. One heavy session at ${fmt(r1(W + 2 * step))} kg. Reps do not matter, you are just getting used to the load.` };
  const hit = atW.length > 0 && minR >= P && atW.length >= Math.ceil(vs.length / 2);
  const rirs = vs.filter(s => s.i != null && s.i !== '').map(s => +s.i);
  const easy = rirs.length >= 2 && rirs.reduce((a, b) => a + b, 0) / rirs.length >= 3;
  if (hit) { const j = easy ? 2 * step : step; return { w: r1(W + j), r: P, up: true, last: lastText, note: easy ? `Every set hit ${P} with plenty left. Add ${fmt(j)} kg.` : `Every set hit ${P}. Add ${fmt(j)} kg.` }; }
  return { w: W, r: Math.min(P, Math.max(minR + 1, 1)), up: false, last: lastText, note: `Same weight. Add a rep on every set until you reach ${P}, then add weight.` };
}
// Several lifts across different muscles stalled in the last workout: Push treats that as recovery, not exercise choice.
function lapse(ws, libMap, byEx, today) {
  const last = ws[ws.length - 1]; if (!last) return null;
  if ((toMs(today) - toMs(last.date)) / DAY > 10) return null;
  let tot = 0, stalled = 0; const ms = new Set();
  for (const e of last.ex) {
    const ss = byEx.get(e.id); if (!ss) continue;
    const i = ss.findIndex(q => q.wid === last.id); if (i < 1 || ss[i].mode || ss[i - 1].mode) continue;
    tot++; if (!progressed(ss[i], ss[i - 1])) { stalled++; const x = libMap.get(e.id); if (x) ms.add(x.main[0]); }
  }
  return tot >= 4 && stalled / tot >= 0.6 && ms.size >= 3 ? { stalled, tot } : null;
}

// ---------- muscles / recovery / consistency ----------
const toMs = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
function muscleVolume(ws, libMap, from, to) {
  const out = {}; for (const m of MUSCLES) out[m] = { direct: 0, syn: 0 };
  for (const w of ws) {
    if (w.date < from || w.date > to) continue;
    for (const e of w.ex) {
      const x = libMap.get(e.id); if (!x) continue;
      const n = e.sets.filter(q => valid(q) && hard(q)).length; if (!n) continue;
      for (const m of x.main) if (out[m]) out[m].direct += n;
      for (const m of x.syn) if (out[m]) out[m].syn += n;
    }
  }
  return out;
}
function planVolume(day, libMap) {
  const out = {}; for (const m of MUSCLES) out[m] = { direct: 0, syn: 0 };
  for (const p of day) { const x = libMap.get(p.id); if (!x) continue; for (const m of x.main) out[m].direct += p.sets; for (const m of x.syn) out[m].syn += p.sets; }
  return out;
}
function recovery(ws, libMap, today) {
  const t = toMs(today), res = {};
  for (const m of MUSCLES) res[m] = { last: null, days: null, sets72: 0, status: 'untrained' };
  for (const w of ws) {
    const age = (t - toMs(w.date)) / DAY; if (age < 0) continue;
    for (const e of w.ex) {
      const x = libMap.get(e.id); if (!x) continue;
      const n = e.sets.filter(valid).length; if (!n) continue;
      for (const m of x.main) {
        const r = res[m]; if (!r) continue;
        if (!r.last || w.date > r.last) { r.last = w.date; r.days = age; }
        if (age <= 2) r.sets72 += n;
      }
    }
  }
  for (const m of MUSCLES) { const r = res[m]; if (r.last) r.status = r.sets72 >= 6 ? 'avoid' : r.days >= 3 ? 'ready' : 'recovering'; }
  return res;
}
function mondayOf(ms) { const d = new Date(ms); const wd = (d.getUTCDay() + 6) % 7; return ms - wd * DAY; }
function consistency(ws, today) {
  const days = new Map(); for (const w of ws) { if (!w.ex.some(e => e.sets.some(valid))) continue; days.set(w.date, (days.get(w.date) || 0) + 1); }
  const t = toMs(today);
  let cur = 0, ms = days.has(today) ? t : t - DAY; while (days.has(iso(ms))) { cur++; ms -= DAY; }
  const all = [...days.keys()].sort(); let longest = 0, run = 0, prev = null;
  for (const d of all) { run = prev && toMs(d) - prev === DAY ? run + 1 : 1; prev = toMs(d); if (run > longest) longest = run; }
  // week streak: weeks (Mon-Sun) with 3+ workouts, current week counts only if already met
  const weekCount = new Map(); for (const [d, n] of days) { const k = mondayOf(toMs(d)); weekCount.set(k, (weekCount.get(k) || 0) + n); }
  let wk = mondayOf(t), weeks = 0; if ((weekCount.get(wk) || 0) < 3) wk -= 7 * DAY;
  while ((weekCount.get(wk) || 0) >= 3) { weeks++; wk -= 7 * DAY; }
  const wkNow = mondayOf(t); let sum = 0, cnt = 0; for (let i = 1; i <= 12; i++) { sum += weekCount.get(wkNow - i * 7 * DAY) || 0; cnt++; }
  const heat = []; for (let c = 25; c >= 0; c--) { const col = []; const start = wkNow - c * 7 * DAY; for (let r = 0; r < 7; r++) { const d = iso(start + r * DAY); col.push({ d, n: days.get(d) || 0, future: start + r * DAY > t }); } heat.push(col); }
  return { cur, longest, weeks, avg: sum / cnt, heat, total: days.size, thisWeek: weekCount.get(wkNow) || 0 };
}
function nextDay(prog, ws) {
  const days = prog.days.map((d, i) => ({ d, i })).filter(x => !x.d.rest && x.d.ex.length);
  if (!days.length) return null;
  let last = null; for (let i = ws.length - 1; i >= 0; i--) { if (ws[i].day != null) { last = ws[i]; break; } }
  if (!last) return days[0].i;
  const want = last.day + 1;
  const hit = days.find(x => dayIdx(x.d.name) === want);
  return (hit || days[0]).i;
}

// ---------- generator ----------
const GROUPS = { upper: ['PECS','LATS','TRAPS','FRONT DELTS','SIDE DELTS','REAR DELTS','BICEPS','TRICEPS'], lower: ['QUADS','HAMSTRINGS','GLUTES','CALVES','ABS'], push: ['PECS','FRONT DELTS','SIDE DELTS','TRICEPS'], pull: ['LATS','TRAPS','REAR DELTS','BICEPS'], legs: ['QUADS','HAMSTRINGS','GLUTES','CALVES','ABS'] };
GROUPS.full = [...GROUPS.upper, ...GROUPS.lower];
const ORDER = ['QUADS','HAMSTRINGS','GLUTES','PECS','LATS','TRAPS','FRONT DELTS','SIDE DELTS','REAR DELTS','TRICEPS','BICEPS','CALVES','ABS'];
// Push: 10 to 20 hard sets a muscle a week, no more than 6 to 8 of one muscle in a day. Assisting sets count half.
const WEEKLY = { PECS: 12, LATS: 12, TRAPS: 8, 'FRONT DELTS': 6, 'SIDE DELTS': 12, 'REAR DELTS': 10, BICEPS: 10, TRICEPS: 10, QUADS: 12, HAMSTRINGS: 10, GLUTES: 10, CALVES: 8, ABS: 8 };
const DAY_MAX = 8, WEEK_MIN = 10, WEEK_MAX = 30;
const fatigue = x => (x.comp ? 10 : 0) + x.syn.length * 1.5 + (x.eq === 'Barbell' ? 3 : x.eq === 'Dumbbell' ? 1 : 0);
// Movement patterns: each has an ordered list of preferred exercises (best first) and a fallback muscle.
// role: main = heavy compound, comp = other compound, iso = single joint
const PAT = {
  squat:   { m: 'QUADS', role: 'main', p: ['Barbell Back Squat', 'Leg Press (Machine)', 'Hack Squat Machine', 'Barbell Front Squat', 'Smith Machine Squat', 'Leg Press (Plate-Loaded)', 'Dumbbell Goblet Squat'] },
  squat2:  { m: 'QUADS', role: 'comp', p: ['Leg Press (Machine)', 'Hack Squat Machine', 'Leg Press (Plate-Loaded)', 'Smith Machine Squat', 'Barbell Front Squat', 'Dumbbell Goblet Squat', 'Barbell Back Squat'] },
  lunge:   { m: 'QUADS', role: 'comp', p: ['Dumbbell Bulgarian Split Squat', 'Walking Lunge', 'Dumbbell Reverse Lunge', 'Smith Machine Bulgarian Split Squat', 'Barbell Reverse Lunge', 'Bodyweight Reverse Lunge'] },
  quadiso: { m: 'QUADS', role: 'iso', p: ['Machine Seated Leg Extension', 'Plate Loaded Single Leg Extension'] },
  hinge:   { m: 'HAMSTRINGS', role: 'main', p: ['Barbell Romanian Deadlift', 'Trap-Bar Deadlift', 'Barbell Conventional Deadlift', 'Dumbbell Romanian Deadlift'] },
  hinge2:  { m: 'HAMSTRINGS', role: 'comp', p: ['Dumbbell Romanian Deadlift', 'Cable Pull-Through', 'Machine Back Extension', 'Barbell Romanian Deadlift', 'Trap-Bar Deadlift'] },
  hamcurl: { m: 'HAMSTRINGS', role: 'iso', p: ['Machine Seated Leg Curl', 'Machine Lying Leg Curl', 'Nordic Hamstring Curl'] },
  glute:   { m: 'GLUTES', role: 'comp', p: ['Barbell Hip Thrust', 'Machine Hip Thrust', 'Dumbbell Hip Thrust', 'Cable Pull-Through', 'Glute Bridge'] },
  hpush:   { m: 'PECS', role: 'main', p: ['Barbell Bench Press', 'Dumbbell Bench Press', 'Machine Chest Press', 'Plate-Loaded Chest Press', 'Machine Seated Dip', 'Push-Up'] },
  incpush: { m: 'PECS', role: 'comp', p: ['Dumbbell Incline Bench Press', 'Machine Incline Chest Press', 'Barbell Incline Bench Press', 'Machine Chest Press', 'Dumbbell Bench Press'] },
  fly:     { m: 'PECS', role: 'iso', p: ['Cable Middle Fly', 'Pec Deck Chest Fly', 'Cable Incline Fly', 'Cable Crossover', 'Dumbbell Incline Fly', 'Flat Dumbbell Fly'] },
  vpush:   { m: 'FRONT DELTS', role: 'comp', p: ['Dumbbell Seated Press', 'Machine Seated Shoulder Press', 'Barbell Seated Overhead Press', 'Hammer Seated Shoulder Press', 'Dumbbell Standing Overhead Press', 'Barbell Standing Overhead Press'] },
  vpull:   { m: 'LATS', role: 'main', p: ['Cable Wide-Grip Lat Pulldown', 'Pull-Up (Pronated Grip)', 'Machine Lat Pulldown', 'Cable Neutral-Grip Lat Pulldown', 'Pull-Up (Neutral Grip)', 'Cable Close-Grip Lat Pulldown', 'Chin-Up', 'Machine Assisted Pull-Up'] },
  hpull:   { m: 'LATS', role: 'comp', p: ['Machine Seated Row (Chest Supported)', 'Cable Seated Row', 'T-Bar Row (Chest Supported)', 'Dumbbell One Arm Row', 'Barbell Bent-Over Row', 'Dumbbell Incline Row', 'Machine High Row'] },
  side:    { m: 'SIDE DELTS', role: 'iso', p: ['Cable Lateral Raise', 'Dumbbell Lateral Raise', 'Machine Lateral Raise', 'Cable One Arm Lateral Raise'] },
  rear:    { m: 'REAR DELTS', role: 'iso', p: ['Reverse Pec Deck', 'Face Pulls', 'Dumbbell Rear Delt Fly', 'Cable Single Arm Rear Delt Fly'] },
  biceps:  { m: 'BICEPS', role: 'iso', p: ['Seated Dumbbell Incline Curl', 'Cable Curl (Straight Bar)', 'Dumbbell Hammer Curl', 'EZ Barbell Curl', 'Dumbbell Curl', 'Machine Preacher Curl', 'Cable Hammer Curl', 'Barbell Curl'] },
  triceps: { m: 'TRICEPS', role: 'iso', p: ['Cable Overhead Triceps Extension (with Rope)', 'Cable Pushdown (with Rope)', 'Cable Pushdown (with Straight Bar)', 'Dumbbell Overhead Triceps Extension', 'Machine Triceps Extension', 'Dumbbell Lying Triceps Extension', 'Cable Triceps Pushdown (V-bar)'] },
  calves:  { m: 'CALVES', role: 'iso', p: ['Machine Standing Calf Raise', 'Machine Seated Calf Raise', 'Standing Calf Raise (Smith Machine)', 'Dumbbell Standing Calf Raise', 'Bodyweight Calf Raise'] },
  abs:     { m: 'ABS', role: 'iso', p: ['Cable Crunch', 'Machine Seated Crunch', 'Hanging Leg Raise', 'Ab Wheel Rollout', 'Decline Sit-Up', 'Plank'] },
  shrug:   { m: 'TRAPS', role: 'iso', p: ['Dumbbell Shrug', 'Barbell Shrug'] }
};
const FOCUS_PAT = { PECS: 'fly', LATS: 'vpull', TRAPS: 'shrug', 'FRONT DELTS': 'vpush', 'SIDE DELTS': 'side', 'REAR DELTS': 'rear', BICEPS: 'biceps', TRICEPS: 'triceps', QUADS: 'quadiso', HAMSTRINGS: 'hamcurl', GLUTES: 'glute', CALVES: 'calves', ABS: 'abs' };
const T = s => s.split(' ').map(t => { const [k, n] = t.split(':'); return [k, +n]; });
// Day templates, heaviest lifts first. Several variants rotate so the same day type is not identical twice.
const TEMPL = {
  full2: [T('squat:4 hpush:4 vpull:4 hamcurl:3 side:3 triceps:2 calves:3'), T('hinge:4 vpush:3 hpull:4 squat2:3 incpush:3 biceps:3 abs:2')],
  full3: [T('squat:4 hpush:4 vpull:3 hamcurl:3 side:3 triceps:2 abs:2'), T('hinge:4 vpush:3 hpull:4 squat2:3 glute:3 fly:2 biceps:3 calves:3'), T('incpush:4 vpull:3 lunge:3 hinge2:3 hpull:3 rear:3 side:3 biceps:2 triceps:2 calves:3')],
  full4: [T('squat:4 hpush:4 vpull:3 hinge:3 side:3 triceps:3 abs:2'), T('vpush:3 hpull:4 squat2:3 glute:3 hamcurl:3 biceps:3 calves:3'), T('incpush:4 vpull:3 lunge:3 hinge2:3 rear:3 side:3 triceps:2'), T('hpush:3 hpull:3 quadiso:3 hamcurl:3 fly:2 biceps:3 calves:3 abs:2')],
  upper: [T('hpush:4 hpull:4 vpush:3 vpull:3 side:3 triceps:3 biceps:3'), T('incpush:4 vpull:4 hpull:3 vpush:3 rear:3 fly:2 triceps:3 biceps:3')],
  lower: [T('squat:4 hinge:4 hamcurl:3 lunge:3 calves:4 abs:3'), T('squat2:4 glute:4 hamcurl:3 quadiso:3 hinge2:3 calves:4 abs:3')],
  push: [T('hpush:3 vpush:3 incpush:3 fly:2 side:4 triceps:3 triceps:3'), T('incpush:3 vpush:3 hpush:3 side:4 fly:2 triceps:3 triceps:3')],
  pull: [T('vpull:4 hpull:4 rear:3 biceps:3 biceps:3 shrug:2'), T('hpull:4 vpull:3 rear:3 biceps:3 biceps:3 shrug:2')],
  legs: [T('squat:4 hinge:3 hamcurl:3 lunge:3 calves:4 abs:3'), T('squat2:4 glute:3 hamcurl:3 quadiso:3 hinge2:3 calves:4 abs:3')]
};
const DROP_ORDER = ['abs', 'calves', 'shrug', 'rear', 'fly', 'quadiso', 'biceps', 'triceps', 'side', 'hamcurl'];
const WK_BOOST_MAX = 16;
function dayTypes(split, n) {
  if (split === 'fullbody') return Array(n).fill('full');
  if (split === 'upperlower') return Array.from({ length: n }, (_, i) => i % 2 ? 'lower' : 'upper');
  const seq = ['push', 'pull', 'legs']; return Array.from({ length: n }, (_, i) => seq[i % 3]);
}
// opts: {days, split, minutes, equip:[...], focus:[...], lib:[...], usage: Map id->sessions}
function generate(opts) {
  const types = dayTypes(opts.split, opts.days);
  const setCap = Math.max(8, Math.round(opts.minutes / 2.3));
  const pool = opts.lib.filter(x => opts.equip.includes(x.eq));
  const poolById = new Map(pool.map(x => [x.id, x]));
  const byId = new Map(opts.lib.map(x => [x.id, x]));
  const usage = opts.usage;
  const hist = id => (usage && usage.get && (usage.get(id) || []).length) || 0;
  const usedProg = new Map(), occ = {}, focusDays = {};
  const pick = (key, dayIds) => {
    const P = PAT[key];
    let c = P.p.map((n, i) => ({ x: poolById.get(slug(n)), i })).filter(o => o.x && !dayIds.has(o.x.id));
    if (!c.length) c = pool.filter(x => !dayIds.has(x.id) && x.main.includes(P.m) && (P.role === 'iso' ? !x.comp : x.comp)).map(x => ({ x, i: 9 }));
    if (!c.length) return null;
    const sc = o => -3 * (usedProg.get(o.x.id) || 0) - 0.7 * o.i + Math.min(2, hist(o.x.id) / 20);
    c.sort((a, b) => sc(b) - sc(a));
    return c[0].x;
  };
  const days = types.map((t, di) => {
    const key = t === 'full' ? (opts.days <= 2 ? 'full2' : opts.days === 3 ? 'full3' : 'full4') : t;
    occ[key] = key in occ ? occ[key] + 1 : 0;
    const arr = TEMPL[key], tpl = arr[occ[key] % arr.length].map(x => x.slice());
    for (const f of (opts.focus || [])) {
      if (GROUPS[t].includes(f) && FOCUS_PAT[f] && (focusDays[f] || 0) < 2) { tpl.push([FOCUS_PAT[f], 3]); focusDays[f] = (focusDays[f] || 0) + 1; }
    }
    const ids = new Set(), ex = [];
    for (const [k, sets] of tpl) {
      const x = pick(k, ids); if (!x) continue;
      ids.add(x.id); usedProg.set(x.id, (usedProg.get(x.id) || 0) + 1);
      ex.push({ id: x.id, sets, k, role: PAT[k].role, m: x.main[0], f: fatigue(x) });
    }
    const rank = { main: 0, comp: 1, iso: 2 };
    ex.sort((a, b) => (rank[a.role] - rank[b.role]) || (b.f - a.f));
    // fit to the time you have: trim finishers first, then top sets
    const total = () => ex.reduce((s, e) => s + e.sets, 0);
    let guard = 80;
    while (total() > setCap && guard--) {
      let c = ex.filter(e => e.role === 'iso' && e.sets > 2).sort((a, b) => DROP_ORDER.indexOf(a.k) - DROP_ORDER.indexOf(b.k) || b.sets - a.sets)[0];
      if (!c) c = ex.filter(e => e.role !== 'iso' && e.sets > 3).sort((a, b) => b.sets - a.sets)[0];
      if (c) { c.sets--; continue; }
      const di2 = ex.map((e, i) => ({ e, i })).filter(o => o.e.role === 'iso').sort((a, b) => DROP_ORDER.indexOf(a.e.k) - DROP_ORDER.indexOf(b.e.k))[0];
      if (di2) { ex.splice(di2.i, 1); continue; }
      c = ex.filter(e => e.sets > 2).sort((a, b) => b.sets - a.sets)[0]; if (c) c.sets--; else break;
    }
    // Push: no more than DAY_MAX hard sets of one muscle in a day
    for (const m of MUSCLES) {
      let g3 = 30; const dd = () => ex.reduce((a, e) => a + (e.m === m ? e.sets : 0), 0);
      while (dd() > DAY_MAX && g3--) { const c = ex.filter(e => e.m === m && e.sets > 2).sort((a, b) => b.sets - a.sets)[0]; if (c) c.sets--; else { const i = ex.findIndex(e => e.m === m); if (i < 0) break; ex.splice(i, 1); } }
    }
    return { t, ex };
  });
  // longer sessions: add sets to the muscles with the least weekly volume, within Push's limits
  const wkVol = () => { const w = {}; for (const m of MUSCLES) w[m] = 0; days.forEach(d => { const v = planVolume(d.ex.map(e => ({ id: e.id, sets: e.sets })), byId); for (const m of MUSCLES) w[m] += v[m].direct + 0.5 * v[m].syn; }); return w; };
  days.forEach(d => {
    let g2 = 60;
    while (g2--) {
      const tot = d.ex.reduce((s, e) => s + e.sets, 0); if (tot >= setCap - 0.5) break;
      const w = wkVol(), dayDirect = m => d.ex.reduce((a, e) => a + (e.m === m ? e.sets : 0), 0);
      const c = d.ex.filter(e => e.sets < (e.role === 'iso' ? 4 : 5) && dayDirect(e.m) < DAY_MAX && (w[e.m] || 0) < WK_BOOST_MAX).sort((a, b) => ((w[a.m] || 0) + (a.m === 'CALVES' || a.m === 'ABS' ? 6 : 0)) - ((w[b.m] || 0) + (b.m === 'CALVES' || b.m === 'ABS' ? 6 : 0)))[0];
      if (!c) break; c.sets++;
    }
  });
  const nm = { full: 'Full body', upper: 'Upper', lower: 'Lower', push: 'Push', pull: 'Pull', legs: 'Legs' };
  return days.map((d, di) => {
    const odd = di % 2 === 1; let heavy = false;
    d.ex.forEach(e => {
      if (e.role !== 'iso' && !heavy) { e.reps = odd ? 8 : 6; heavy = true; }
      else if (e.role !== 'iso') e.reps = odd ? 10 : 8;
      else e.reps = odd ? 15 : 12;
    });
    return { name: `Day ${di + 1} (${nm[d.t]})`, rest: false, ex: d.ex.map(e => ({ id: e.id, sets: e.sets, reps: e.reps })) };
  });
}

function planCheck(prog, libMap) {
  const wk = {}, out = { low: [], high: [], day: [] };
  for (const m of MUSCLES) wk[m] = 0;
  prog.days.forEach(d => {
    const v = planVolume(d.ex.map(e => ({ id: e.id, sets: e.sets })), libMap);
    const prim = {}; d.ex.forEach(e => { const x = libMap.get(e.id); if (x) prim[x.main[0]] = (prim[x.main[0]] || 0) + e.sets; });
    for (const m of MUSCLES) { wk[m] += v[m].direct + 0.5 * v[m].syn; if ((prim[m] || 0) > DAY_MAX) out.day.push({ m, day: d.name, n: prim[m] }); }
  });
  for (const m of Object.keys(WEEKLY)) { if (wk[m] > 0 && wk[m] < WEEK_MIN) out.low.push({ m, n: wk[m] }); if (wk[m] > WEEK_MAX) out.high.push({ m, n: wk[m] }); }
  return out;
}
g.RB = { lapse, planCheck, DAY_MAX, WEEK_MIN, WEEK_MAX, STUCK_AT, progressed, stuckStreak, hard, MUSCLES, EQUIP, label, slug, baseLibrary, parseCSV, buildHistory, applyFixes, valid, e1rm, fmt, r1, indexHistory, nextTarget, plateau, describeSets, stepFor, muscleVolume, planVolume, recovery, consistency, nextDay, generate, dayIdx, toMs, iso, GROUPS, WEEKLY, DAY };
if (typeof module !== 'undefined') module.exports = g.RB;
})(typeof window !== 'undefined' ? window : globalThis);
