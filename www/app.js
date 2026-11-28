/* Rep Book app. Vanilla JS. Data: history.csv (your Push export, read only) + the artifact database (everything new). */
(function () {
'use strict';
const R = window.RB;
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const localDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localISO = d => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
const fd = s => new Date(R.toMs(s)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fdy = s => new Date(R.toMs(s)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
const fmt = R.fmt;
const mlabel = R.label;

const A = {
  tab: 'train', ui: { metric: 'e1', range: 'all', plan: null, q: '', mf: 'ALL', lib: false, bodyKind: 'weight' },
  sheet: null, push: [], mine: [], ws: [], idx: null, fixes: {}, plans: [], custom: [], body: [],
  settings: { current: 'push-fullbody', rest: 90 }, active: null, lib: [], libMap: new Map(),
  rest: { end: 0 }, mode: 'local', today: localDate(new Date()), error: null
};

/* ---------------- storage ---------------- */
const Store = {
  db: null,
  async init() { A.mode = 'device'; },
  lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Storage is full. Export a backup.'); } },
  async load(coll) { return this.lsGet('rb:' + coll) || {}; },
  async write(coll, id, data) { const all = this.lsGet('rb:' + coll) || {}; all[id] = data; this.lsSet('rb:' + coll, all); }
};
const queue = new Map();
function put(coll, id, data) {
  const k = coll + '/' + id;
  const p = (queue.get(k) || Promise.resolve()).then(() => Store.write(coll, id, data)).catch(e => {
    toast("Couldn't save that. Check you're signed in and try again.");
    console.error(e);
  });
  queue.set(k, p); return p;
}
let activeTimer = null;
function persistActive() {
  if (A.active) A.active.saved = Date.now();
  Store.lsSet('rb:active', A.active);
  clearTimeout(activeTimer);
  activeTimer = setTimeout(() => put('meta', 'active', { a: A.active }), 900);
}

/* ---------------- data ---------------- */
function rebuildLib() { A.lib = [...R.baseLibrary(), ...A.custom]; A.libMap = new Map(A.lib.map(x => [x.id, x])); }
function recompute() {
  A.ws = [...A.push, ...A.mine].sort((a, b) => a.end < b.end ? -1 : 1);
  R.applyFixes(A.ws, A.fixes);
  A.idx = R.indexHistory(A.ws);
}
const slim = w => ({ id: w.id, date: w.date, end: w.end, name: w.name, day: w.day, src: 'app', mins: w.mins || 0, ex: w.ex.map(e => {
  const o = { id: e.id, name: e.name, sets: e.sets.map(s => { const q = { r: s.r0 != null ? s.r0 : s.r, w: s.w0 != null ? s.w0 : s.w }; if (s.i != null && s.i !== '') q.i = +s.i; return q; }) };
  if (e.mode) o.mode = e.mode; if (e.base) o.base = e.base; return o;
}) });
const curPlan = () => A.plans.find(p => p.id === A.settings.current) || A.plans[0];
const exName = id => (A.libMap.get(id) || { name: id }).name;
function sessions(id) { return A.idx.byEx.get(id) || []; }
function lastCount(id) { return sessions(id).length; }
const wkVol = w => w.ex.reduce((t, e) => t + e.sets.filter(R.valid).reduce((a, s) => a + s.w * s.r, 0), 0);
const wkSets = w => w.ex.reduce((t, e) => t + e.sets.filter(R.valid).length, 0);

let toastT = null;
const NP = () => (window.Capacitor && window.Capacitor.Plugins) || {};
async function native(name, method, arg) { try { const p = NP()[name]; if (p && p[method]) return await p[method](arg); } catch (e) { /* plugin missing or denied */ } }
const REST_ID = 7001;
function scheduleRest(sec) { native('LocalNotifications', 'schedule', { notifications: [{ id: REST_ID, title: 'Rest over', body: 'Time for your next set.', schedule: { at: new Date(Date.now() + sec * 1000), allowWhileIdle: true } }] }); }
function cancelRest() { native('LocalNotifications', 'cancel', { notifications: [{ id: REST_ID }] }); }
async function saveFile(name, text) {
  const P = NP();
  if (P.Filesystem && P.Share) { try { const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }); await P.Share.share({ title: name, url: r.uri, dialogTitle: 'Save ' + name }); return true; } catch (e) { if (e && /cancel/i.test(String(e.message || e))) return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return true;
}
function applyTheme() { const t = A.settings.theme; document.documentElement.dataset.theme = t === 'light' || t === 'label' ? 'light' : t === 'auto' ? 'auto' : 'dark'; }
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 2600); }

/* ---------------- charts ---------------- */
function chart(pts, unit) {
  if (pts.length < 2) return '<div class="empty">Not enough sessions in this range yet.</div>';
  const W = 340, H = 170, pl = 38, pr = 10, pt = 10, pb = 24;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) x1 = x0 + 1;
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pd = (y1 - y0) * 0.12 || 1; y0 = Math.max(0, y0 - pd); y1 += pd;
  const X = x => pl + (x - x0) / (x1 - x0) * (W - pl - pr), Y = y => pt + (1 - (y - y0) / (y1 - y0)) * (H - pt - pb);
  let g = '';
  for (let i = 0; i < 4; i++) { const v = y0 + (y1 - y0) * i / 3, y = Y(v); g += `<line class="gr" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  const area = d + ` L${X(x1).toFixed(1)} ${H - pb} L${X(x0).toFixed(1)} ${H - pb} Z`;
  const dots = pts.length <= 80 ? pts.map(p => `<circle class="dot${p.pb ? ' pb' : ''}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.pb ? 3.8 : 2.6}"/>`).join('') : '';
  const last = pts[pts.length - 1];
  const lab = ms => new Date(ms).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of ${esc(unit)} over time, latest ${fmt(R.r1(last.y))}">${g}<path class="ar" d="${area}"/><path class="ln" d="${d}"/>${dots}<circle class="dot" cx="${X(last.x).toFixed(1)}" cy="${Y(last.y).toFixed(1)}" r="5"/><text x="${pl}" y="${H - 6}">${lab(x0)}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${lab(x1)}</text></svg>`;
}

/* ---------------- views ---------------- */
const NAV = [['train', 'Train'], ['plan', 'Plan'], ['progress', 'Progress'], ['body', 'Muscles'], ['more', 'More']];
function render() {
  $('#nav').innerHTML = NAV.map(([k, l]) => `<button class="tab${A.tab === k ? ' on' : ''}" data-a="tab" data-k="${k}">${l}</button>`).join('');
  if (A.error) { $('#view').innerHTML = `<div class="card"><h2>Couldn't load your data</h2><p class="sub">${esc(A.error)}</p><button class="btn primary" data-a="reload">Try again</button></div>`; return; }
  if (!A.idx) return;
  const banner = '';
  const v = { train: viewTrain, plan: viewPlan, progress: viewProgress, body: viewBody, more: viewMore }[A.tab]();
  $('#view').innerHTML = banner + v;
  renderSheet(); renderRest();
}

/* ---- train ---- */
function viewTrain() { return A.active ? viewActive() : viewHome(); }
function viewHome() {
  const prog = curPlan(); const c = R.consistency(A.ws, A.today);
  const ni = prog ? R.nextDay(prog, A.ws) : null;
  let next = '';
  if (prog && ni != null) {
    const day = prog.days[ni];
    next = `<section class="card"><div class="eyebrow">Next up · ${esc(prog.name)}</div><h1>${esc(day.name)}</h1><div class="list" style="margin:6px 0 12px">${day.ex.map(p => {
      const x = A.libMap.get(p.id), t = R.nextTarget(sessions(p.id), x ? x.eq : '', p.reps);
      return `<div class="li"><div><div class="t">${esc(exName(p.id))}</div><div class="d">${isUnavail(p.id) ? 'Marked unavailable, will be swapped' : t ? 'Target ' + fmt(t.w) + ' kg × ' + t.r : 'New exercise'}</div></div><div class="num">${p.sets}×${p.reps}</div></div>`;
    }).join('')}</div><button class="btn primary wide" data-a="startday" data-p="${esc(prog.id)}" data-d="${ni}">Start ${esc(day.name)}</button></section>`;
    const others = prog.days.map((d, i) => [d, i]).filter(([d, i]) => !d.rest && i !== ni && d.ex.length);
    if (others.length) next += `<div class="chips" style="margin-bottom:12px"><span class="sub" style="align-self:center">Or train:</span>${others.map(([d, i]) => `<button class="chip" data-a="startday" data-p="${esc(prog.id)}" data-d="${i}">${esc(d.name)}</button>`).join('')}</div>`;
  } else next = `<section class="card"><h2>No programme yet</h2><p class="sub">Create one in the Plan tab, or start an empty workout.</p></section>`;
  const recent = A.ws.slice(-6).reverse();
  const lp = R.lapse(A.ws, A.libMap, A.idx.byEx, A.today);
  const lpHtml = lp ? `<div class="banner hz">${lp.stalled} of ${lp.tot} lifts did not progress last session, across several muscles. That points to recovery (sleep, stress, food) more than to your exercises. Consider an easier day before swapping anything.</div>` : '';
  return `<header class="top"><div><div class="eyebrow">${esc(fd(A.today))}</div><h1>OVRLD</h1></div></header>
  <div class="stat"><div class="tile"><b>${c.cur}</b><span>day streak</span></div><div class="tile"><b>${c.weeks}</b><span>weeks at 3+</span></div><div class="tile"><b>${c.thisWeek}</b><span>this week</span></div></div>
  ${lpHtml}${next}<button class="btn wide" data-a="startempty" style="margin-bottom:12px">Start an empty workout</button>
  <div class="hd"><h2>Recent</h2></div><section class="card list">${recent.map(w => `<div class="li" data-a="wdetail" data-id="${esc(w.id)}" style="cursor:pointer"><div><div class="t">${esc(w.name)}</div><div class="d">${esc(fd(w.date))} · ${wkSets(w)} sets</div></div><div class="num">${fmt(Math.round(wkVol(w)))} kg</div></div>`).join('')}</section>`;
}
function elapsed(a) { const s = Math.max(0, Math.floor((Date.now() - a.start) / 1000)); return `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' : ''}${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; }
function viewActive() {
  const a = A.active; let sets = 0, vol = 0;
  a.ex.forEach(e => e.sets.forEach(s => { if (s.done && +s.r > 0) { sets++; vol += (+s.w || 0) * +s.r; } }));
  return `<header class="top"><div><div class="eyebrow">In progress · <span id="elapsed">${elapsed(a)}</span> · ${sets} sets · ${fmt(Math.round(vol))} kg</div><h1>${esc(a.name)}</h1></div><div class="row"><button class="btn ghost small" data-a="discard">Discard</button><button class="btn primary" data-a="finish">Finish</button></div></header>
  ${a.ex.map(exCard).join('')}<button class="btn wide" data-a="addex">Add exercise</button>`;
}
function liveBest(id) { const s = sessions(id); return s.length ? Math.max(...s.map(x => x.best)) : 0; }
function exCard(e, ei) {
  const x = A.libMap.get(e.id) || { main: [], eq: '' };
  const ss = sessions(e.id), last = ss[ss.length - 1], pl = R.plateau(ss), best = liveBest(e.id);
  const tagName = { overload: 'Heavy one', retry: 'Retry', deload: 'Reset' }[e.tgt && e.tgt.mode];
  const tg = e.tgt ? `<div class="tgt${e.tgt.up ? ' up' : ''}">Target <b>${fmt(e.tgt.w)} kg × ${e.tgt.r}</b>${tagName ? `<span class="tag">${tagName}</span>` : ''}<span>Last time ${esc(e.tgt.last)}. ${esc(e.tgt.note)}${e.tgt.swap ? ` <button class="link" data-a="swaps" data-ei="${ei}">See swaps</button>` : ''}</span></div>` : `<div class="tgt">No history for this one. Pick a weight you could lift ${e.reps || 10} times with two reps spare.</div>`;
  const rows = e.sets.map((s, si) => {
    const pv = last && last.sets[si] && R.valid(last.sets[si]) ? `${fmt(last.sets[si].w)}×${last.sets[si].r}` : '–';
    const ok = s.done && +s.r > 0 && s.w !== '' && R.e1rm(+s.w, +s.r) > best && best > 0;
    return `<div class="n${s.done ? ' done' : ''}">${si + 1}</div><div class="prev">${pv}</div>
    <input class="in${s.done ? ' done' : ''}" inputmode="decimal" aria-label="Weight in kg, set ${si + 1}" data-f="w" data-ei="${ei}" data-si="${si}" value="${esc(s.w)}">
    <input class="in${s.done ? ' done' : ''}" inputmode="numeric" aria-label="Reps, set ${si + 1}" data-f="r" data-ei="${ei}" data-si="${si}" value="${esc(s.r)}">
    <input class="in sm${s.done ? ' done' : ''}" inputmode="numeric" placeholder="–" aria-label="Reps in reserve, set ${si + 1}" data-f="i" data-ei="${ei}" data-si="${si}" value="${esc(s.i == null ? '' : s.i)}">
    <button class="chk${s.done ? ' on' : ''}" data-a="toggle" data-ei="${ei}" data-si="${si}" aria-label="Mark set ${si + 1} ${s.done ? 'not done' : 'done'}">✓</button>${ok ? '<div class="pbtag">New personal best</div>' : ''}`;
  }).join('');
  return `<section class="card ex"><div class="exh"><div><h2>${esc(e.name)}</h2><div class="sub">${x.main.map(mlabel).join(', ')}${x.eq ? ' · ' + esc(x.eq) : ''}</div></div><button class="icon" data-a="exmenu" data-ei="${ei}" aria-label="Exercise options">⋯</button></div>${e.sub ? `<div class="sub" style="margin-bottom:8px">Instead of ${esc(e.sub)}, which you marked unavailable.</div>` : ''}${tg}
  ${pl && !(e.tgt && e.tgt.mode) ? `<div class="warn">Stuck: no progress in ${pl.streak} sessions. <button class="link" data-a="swaps" data-ei="${ei}">See swaps</button></div>` : ''}
  <div class="sets"><div class="sh">Set</div><div class="sh">Last</div><div class="sh">kg</div><div class="sh">Reps</div><div class="sh" title="Reps in reserve">RIR</div><div class="sh"></div>${rows}</div>
  <div class="sub" style="margin-top:6px">RIR is reps you had left. Sets with 4 or more spare do not count as hard sets.</div>
  <div class="row" style="margin-top:10px"><button class="btn small" data-a="addset" data-ei="${ei}">Add set</button>${e.sets.length > 1 ? `<button class="btn small ghost" data-a="rmset" data-ei="${ei}">Remove last set</button>` : ''}</div></section>`;
}

/* ---- plan ---- */
function planVolHtml(p) {
  const tot = {}; R.MUSCLES.forEach(m => { tot[m] = { direct: 0, syn: 0 }; });
  p.days.forEach(d => { const v = R.planVolume(d.ex.map(x => ({ id: x.id, sets: x.sets })), A.libMap); R.MUSCLES.forEach(m => { tot[m].direct += v[m].direct; tot[m].syn += v[m].syn; }); });
  const rows = R.MUSCLES.filter(m => tot[m].direct + tot[m].syn > 0).sort((a, b) => tot[b].direct - tot[a].direct);
  if (!rows.length) return '';
  return `<div class="hd"><h3>Planned sets per week</h3></div><section class="card">${rows.map(m => { const d = tot[m].direct, s = tot[m].syn * 0.5; return `<div class="vol"><span>${mlabel(m)}</span><div class="bar"><i class="dir" style="width:${Math.min(100, d / 20 * 100)}%"></i></div><span class="v">${d}${s ? ' +' + fmt(s) : ''}</span></div>`; }).join('')}<div class="sub">Direct sets, plus half a set for each set where the muscle assists. 10 to 20 direct sets a week is a common range for growth.</div></section>`;
}
function planCheckHtml(p) {
  const c = R.planCheck(p, A.libMap), n = [];
  c.low.forEach(x => n.push(`${mlabel(x.m)} is on ${fmt(x.n)} hard sets a week. Push aims for ${R.WEEK_MIN} to 20.`));
  c.high.forEach(x => n.push(`${mlabel(x.m)} is on ${fmt(x.n)} a week, past the ${R.WEEK_MAX} where returns are unproven.`));
  c.day.forEach(x => n.push(`${mlabel(x.m)} has ${x.n} sets on ${x.day}. More than ${R.DAY_MAX} in one day gives diminishing returns.`));
  return `<div class="hd"><h3>Check against Push's rules</h3></div><section class="card">${n.length ? n.map(t => `<div class="warn">${esc(t)}</div>`).join('') : '<div class="sub">Volume, frequency and daily limits all look right.</div>'}<div class="sub" style="margin-top:6px">Hard sets count when you had 3 or fewer reps in reserve. Assisting muscles count half.</div></section>`;
}
function viewPlan() {
  const open = A.plans.find(p => p.id === A.ui.plan);
  if (!open) {
    return `<header class="top"><h1>Plan</h1><button class="btn primary" data-a="gen">Generate</button></header>
    ${A.plans.map(p => { const sets = p.days.reduce((t, d) => t + d.ex.reduce((a, e) => a + e.sets, 0), 0); const wk = p.days.filter(d => !d.rest && d.ex.length).length; return `<section class="card"><div class="row"><div class="grow"><h2>${esc(p.name)}</h2><div class="sub">${wk} workouts · ${sets} sets a cycle</div></div>${p.id === A.settings.current ? '<span class="pill acc">Current</span>' : ''}</div><div class="row" style="margin-top:10px"><button class="btn small" data-a="popen" data-p="${esc(p.id)}">Open</button>${p.id !== A.settings.current ? `<button class="btn small" data-a="pcurrent" data-p="${esc(p.id)}">Make current</button>` : ''}</div></section>`; }).join('')}
    <button class="btn wide" data-a="pnew">New blank programme</button>`;
  }
  const p = open;
  const days = p.days.map((d, di) => `<section class="card"><div class="row"><input class="in txt grow" aria-label="Day name" data-f="dname" data-d="${di}" value="${esc(d.name)}"><button class="icon" data-a="dmove" data-d="${di}" data-dir="-1" aria-label="Move day up">↑</button><button class="icon" data-a="dmove" data-d="${di}" data-dir="1" aria-label="Move day down">↓</button></div>
  ${d.rest ? '<div class="sub" style="margin-top:8px">Rest day</div>' : d.ex.map((e, ei) => `<div class="pex"><div class="nm">${esc(exName(e.id))}${R.plateau(sessions(e.id)) ? ' <span class="pill bad">Stuck</span>' : ''}${isUnavail(e.id) ? ' <span class="pill">Unavailable</span>' : ''}</div><div class="stepper"><button data-a="pstep" data-d="${di}" data-e="${ei}" data-k="sets" data-delta="-1" aria-label="Fewer sets">−</button><b>${e.sets}</b><button data-a="pstep" data-d="${di}" data-e="${ei}" data-k="sets" data-delta="1" aria-label="More sets">+</button></div><span class="sub">×</span><div class="stepper"><button data-a="pstep" data-d="${di}" data-e="${ei}" data-k="reps" data-delta="-1" aria-label="Fewer reps">−</button><b>${e.reps}</b><button data-a="pstep" data-d="${di}" data-e="${ei}" data-k="reps" data-delta="1" aria-label="More reps">+</button></div><button class="icon" data-a="pexmenu" data-d="${di}" data-e="${ei}" aria-label="Exercise options">⋯</button></div>`).join('')}
  <div class="row" style="margin-top:10px">${d.rest ? '' : `<button class="btn small" data-a="paddex" data-d="${di}">Add exercise</button>`}<button class="btn small danger" data-a="pdelday" data-d="${di}">Delete day</button></div></section>`).join('');
  return `<header class="top"><div><button class="link" data-a="pback">All programmes</button><input class="in txt" style="margin-top:6px" aria-label="Programme name" data-f="pname" value="${esc(p.name)}"></div></header>
  <div class="row" style="margin-bottom:12px">${p.id !== A.settings.current ? `<button class="btn small primary" data-a="pcurrent" data-p="${esc(p.id)}">Make current</button>` : '<span class="pill acc">Current</span>'}<button class="btn small" data-a="pdup" data-p="${esc(p.id)}">Duplicate</button>${A.plans.length > 1 ? `<button class="btn small danger" data-a="pdel" data-p="${esc(p.id)}">Delete</button>` : ''}</div>
  ${days}<div class="row"><button class="btn small" data-a="paddday">Add workout day</button><button class="btn small" data-a="paddrest">Add rest day</button></div>${planCheckHtml(p)}${planVolHtml(p)}`;
}

/* ---- progress ---- */
function viewProgress() {
  const t = A.idx.tot;
  const ids = [...A.idx.byEx.keys()].sort((a, b) => sessions(b).length - sessions(a).length);
  let id = A.ui.pe && A.idx.byEx.has(A.ui.pe) ? A.ui.pe : ids[0];
  const head = `<header class="top"><h1>Progress</h1></header><div class="stat"><div class="tile"><b>${t.workouts}</b><span>workouts</span></div><div class="tile"><b>${t.sets.toLocaleString('en-GB')}</b><span>sets</span></div><div class="tile"><b>${fmt(Math.round(t.vol / 1000))}</b><span>tonnes lifted</span></div></div>`;
  if (!id) return head + '<div class="empty">Log a workout to see progress.</div>';
  const ss = sessions(id), x = A.libMap.get(id) || { eq: '', main: [] };
  const rng = { '3m': 92, '6m': 183, '1y': 365, all: 99999 }[A.ui.range]; const cutoff = R.toMs(A.today) - rng * R.DAY;
  const val = s => A.ui.metric === 'e1' ? s.best : A.ui.metric === 'top' ? Math.max(...s.sets.filter(R.valid).map(q => q.w)) : s.vol;
  const pts = ss.filter(s => R.toMs(s.date) >= cutoff).map(s => ({ x: R.toMs(s.date), y: val(s), pb: s.pb }));
  const unit = { e1: 'Estimated 1RM (kg)', top: 'Top weight (kg)', vol: 'Volume (kg)' }[A.ui.metric];
  const best = Math.max(...ss.map(s => s.best)), pl = R.plateau(ss);
  const plan = curPlan(); let P = 8; if (plan) plan.days.forEach(d => d.ex.forEach(e => { if (e.id === id) P = e.reps; }));
  const tgt = R.nextTarget(ss, x.eq, P);
  const alts = pl ? swapsFor(id).slice(0, 3) : [];
  return `${head}
  <button class="btn wide" data-a="pickprog" style="margin-bottom:10px;text-align:left"><span class="eyebrow">Exercise</span><br><b>${esc(exName(id))}</b></button>
  <section class="card"><div class="seg" role="tablist" style="margin-bottom:8px">${[['e1', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']].map(([k, l]) => `<button class="${A.ui.metric === k ? 'on' : ''}" data-a="metric" data-k="${k}">${l}</button>`).join('')}</div>
  <div class="chips" style="margin-bottom:8px">${[['3m', '3 months'], ['6m', '6 months'], ['1y', '1 year'], ['all', 'All time']].map(([k, l]) => `<button class="chip${A.ui.range === k ? ' on' : ''}" data-a="range" data-k="${k}">${l}</button>`).join('')}</div>
  ${chart(pts, unit)}<div class="sub" style="margin-top:4px">${unit}. Amber dots are new personal bests.</div></section>
  <div class="stat"><div class="tile"><b>${fmt(R.r1(best))}</b><span>best est. 1RM kg</span></div><div class="tile"><b>${ss.length}</b><span>sessions</span></div><div class="tile"><b>${ss.filter(s => s.pb).length}</b><span>PB sessions</span></div></div>
  ${tgt ? `<section class="card"><div class="eyebrow">Next session${tgt.mode ? ' · ' + ({ overload: 'heavy one', retry: 'retry', deload: 'reset' }[tgt.mode]) : ''}</div><h2>${fmt(tgt.w)} kg × ${tgt.r}</h2><div class="sub">Last time ${esc(tgt.last)}. ${esc(tgt.note)}</div></section>` : ''}
  ${pl ? `<section class="card"><h3>Stuck for ${pl.streak} sessions</h3><div class="sub">Next session is a heavy one, then a retry. If that fails, swap the exercise or drop about 10%. These swaps hit the same muscle.</div>${alts.map(a => `<div class="li" style="padding:8px 0"><div><div class="t">${esc(a.name)}</div><div class="d">${esc(a.eq)} · ${lastCount(a.id) ? lastCount(a.id) + ' sessions' : 'never tried'}</div></div></div>`).join('')}</section>` : ''}
  <div class="hd"><h3>Recent sessions</h3></div><section class="card list">${ss.slice(-8).reverse().map(s => `<div class="li"><div><div class="t">${esc(fd(s.date))}${s.pb ? ' <span class="pill pb">PB</span>' : ''}${s.mode ? ' <span class="pill">' + ({ overload: 'Heavy one', retry: 'Retry', deload: 'Reset' }[s.mode] || '') + '</span>' : ''}</div><div class="d">${esc(R.describeSets(s.sets))}</div></div><div class="num">${fmt(R.r1(s.best))}</div></div>`).join('')}</section>
  <div class="hd"><h3>Latest personal bests</h3></div><section class="card list">${A.idx.pbs.slice(-12).reverse().map(p => `<div class="li"><div><div class="t">${esc(p.name)}</div><div class="d">${esc(fdy(p.date))} · ${fmt(p.w)} kg × ${p.r}</div></div><div class="num">${fmt(R.r1(p.e1))}</div></div>`).join('')}</section>`;
}
const FAMILY = { Barbell: 'free', 'EZ Barbell': 'free', Dumbbell: 'free', Plates: 'free', Kettlebell: 'free', Machine: 'stack', Cable: 'stack', Bodyweight: 'body', 'Weighted Bodyweight': 'body' };
const PATTERNS = ['leg press', 'pulldown', 'pull-up', 'pullup', 'chin', 'pushdown', 'face pull', 'pullover', 'press', 'row', 'fly', 'curl', 'extension', 'raise', 'squat', 'lunge', 'deadlift', 'thrust', 'crunch', 'calf', 'shrug', 'dip', 'kickback', 'twist', 'plank', 'good morning', 'step'];
const MODS = ['incline', 'decline', 'overhead', 'seated', 'standing', 'lying', 'one arm', 'single', 'close-grip', 'wide-grip', 'reverse', 'romanian', 'front', 'hammer', 'smith', 'trap-bar'];
const hasAny = (n, list) => list.filter(w => n.includes(w));
const unavail = () => A.settings.unavail || [];
const isUnavail = id => unavail().includes(id);
// How close is y to x as a stand-in? Same muscles first, then equipment, then the movement itself.
function closeness(x, y) {
  let score = 0; const why = [];
  const sameMain = x.main.length === y.main.length && x.main.every(m => y.main.includes(m));
  if (sameMain) { score += 6; why.push('Same muscles'); } else if (y.main.includes(x.main[0])) { score += 3; why.push(mlabel(x.main[0])); }
  const xs = new Set(x.syn), ys = new Set(y.syn), inter = [...xs].filter(m => ys.has(m)).length, uni = new Set([...xs, ...ys]).size;
  if (uni) score += 3 * inter / uni;
  if (x.eq === y.eq) { score += 3; why.push(y.eq); } else if (FAMILY[x.eq] && FAMILY[x.eq] === FAMILY[y.eq]) { score += 1.5; why.push(y.eq); } else why.push(y.eq);
  if (x.comp === y.comp) score += 2;
  const xn = x.name.toLowerCase(), yn = y.name.toLowerCase();
  const pp = hasAny(xn, PATTERNS).filter(w => yn.includes(w));
  if (pp.length) { score += 4; why.push('same movement'); }
  score += hasAny(xn, MODS).filter(w => yn.includes(w)).length * 1.2;
  return { score, why: why.join(' · ') };
}
function swapsFor(id) {
  const x = A.libMap.get(id); if (!x) return [];
  const plan = curPlan(); const inPlan = new Set(); if (plan) plan.days.forEach(d => d.ex.forEach(e => inPlan.add(e.id)));
  return A.lib.filter(y => y.id !== id && !inPlan.has(y.id) && !isUnavail(y.id) && y.main.includes(x.main[0]))
    .map(y => Object.assign({}, y, closeness(x, y)))
    .sort((a, b) => b.score - a.score || lastCount(a.id) - lastCount(b.id));
}

/* ---- muscles ---- */
function viewBody() {
  const to = A.today, from = R.iso(R.toMs(to) - 6 * R.DAY);
  const v = R.muscleVolume(A.ws, A.libMap, from, to), rec = R.recovery(A.ws, A.libMap, A.today), c = R.consistency(A.ws, A.today);
  const plan = curPlan(); const pv = {}; R.MUSCLES.forEach(m => { pv[m] = 0; });
  if (plan) plan.days.forEach(d => { const q = R.planVolume(d.ex.map(e => ({ id: e.id, sets: e.sets })), A.libMap); R.MUSCLES.forEach(m => { pv[m] += q[m].direct; }); });
  const rows = R.MUSCLES.filter(m => v[m].direct + v[m].syn + pv[m] > 0).sort((a, b) => v[b].direct - v[a].direct);
  const hm = c.heat.map(col => col.map(d => `<i class="${d.n >= 2 ? 'l2' : d.n === 1 ? 'l1' : ''}${d.future ? ' fut' : ''}" title="${esc(d.d)}: ${d.n} workout${d.n === 1 ? '' : 's'}"></i>`).join('')).join('');
  const label = { ready: 'Ready', recovering: 'Recovering', avoid: 'Go easy', untrained: 'Not trained' };
  const rc = R.MUSCLES.filter(m => rec[m].status !== 'untrained' || pv[m] > 0).map(m => { const r = rec[m]; return `<div class="${r.status}"><b>${mlabel(m)}</b><span>${label[r.status]}${r.last ? ' · ' + (r.days < 1 ? 'today' : Math.round(r.days) + 'd ago') : ''}</span></div>`; }).join('');
  return `<header class="top"><h1>Muscles</h1></header>
  <section class="card"><h3>Hard sets in the last 7 days</h3><div class="sub" style="margin-bottom:10px">Hard means 3 or fewer reps in reserve. The figure after the plus is half credit for assisting sets.${plan ? ' The number after the slash is your plan.' : ''} Push aims for 10 to 20 a muscle a week.</div>
  ${rows.map(m => { const d = v[m].direct, s = v[m].syn * 0.5; return `<div class="vol"><span>${mlabel(m)}</span><div><div class="bar"><i class="dir" style="width:${Math.min(100, d / 20 * 100)}%"></i></div></div><span class="v">${d}${s ? '+' + fmt(s) : ''}${pv[m] ? ' / ' + pv[m] : ''}</span></div>`; }).join('') || '<div class="empty">No sets in the last 7 days.</div>'}</section>
  <section class="card"><h3>Recovery</h3><div class="sub" style="margin-bottom:10px">A muscle is marked go easy after 6 or more direct sets in the last 3 days, and ready after 3 days off.</div><div class="rec">${rc}</div></section>
  <section class="card"><h3>Consistency</h3><div class="stat" style="margin:10px 0"><div class="tile"><b>${c.cur}</b><span>day streak</span></div><div class="tile"><b>${c.longest}</b><span>longest streak</span></div><div class="tile"><b>${c.avg.toFixed(1)}</b><span>a week, last 12</span></div></div><div class="heat" role="img" aria-label="Workouts over the last 26 weeks">${hm}</div><div class="sub" style="margin-top:6px">Last 26 weeks, Monday at the top. ${c.total} training days in total.</div></section>`;
}

/* ---- more ---- */
function viewMore() {
  const flagged = []; A.ws.forEach(w => w.ex.forEach(e => e.sets.forEach((s, i) => { if (s.x) flagged.push({ w, e, s, i }); })));
  const kind = A.ui.bodyKind; const rows = A.body.filter(r => r.k === kind).sort((a, b) => a.d < b.d ? -1 : 1);
  const unit = kind === 'weight' ? 'kg' : 'cm';
  return `<header class="top"><h1>More</h1></header>
  <section class="card"><h3>Exercise library</h3><div class="sub" style="margin:2px 0 10px">${A.lib.length} exercises with muscles and equipment.</div><button class="btn wide" data-a="openlib">Browse library</button></section>
  <section class="card"><h3>Body measurements</h3><div class="chips" style="margin:8px 0">${['weight', 'waist', 'chest', 'hips', 'neck', 'arms', 'thighs', 'calves'].map(k => `<button class="chip${kind === k ? ' on' : ''}" data-a="bkind" data-k="${k}">${k.charAt(0).toUpperCase() + k.slice(1)}</button>`).join('')}</div>
  ${chart(rows.map(r => ({ x: R.toMs(r.d), y: r.v })), kind)}
  <div class="row" style="margin-top:10px"><input class="in" style="width:110px" inputmode="decimal" id="bval" placeholder="${unit}" aria-label="Value in ${unit}"><button class="btn primary" data-a="bsave">Log ${kind}</button></div>
  <div class="list">${rows.slice(-5).reverse().map(r => `<div class="li"><div class="d">${esc(fdy(r.d))}</div><div class="row"><span class="num">${fmt(r.v)} ${unit}</span><button class="link" data-a="bdel" data-d="${esc(r.d)}" data-k="${esc(r.k)}" data-v="${r.v}">Delete</button></div></div>`).join('')}</div></section>
  ${unavail().length ? `<section class="card"><h3>Not available at this gym</h3><div class="sub" style="margin:2px 0 8px">These are skipped in swaps and new programmes, and swapped out when you start a workout. Switch them back whenever your gym changes.</div><div class="list">${unavail().map(i => `<div class="li"><div class="t">${esc(exName(i))}</div><button class="btn small" data-a="avail" data-id="${esc(i)}">Available again</button></div>`).join('')}</div><button class="btn small danger" data-a="availall">Everything is available</button></section>` : ''}
  <section class="card"><h3>Look</h3><div class="chips" style="margin-top:8px">${[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Auto']].map(([k, l]) => { const cur = { label: 'light', ink: 'dark' }[A.settings.theme] || A.settings.theme || 'dark'; return `<button class="chip${cur === k ? ' on' : ''}" data-a="theme" data-k="${k}">${l}</button>`; }).join('')}</div></section>
  <section class="card"><h3>Rest timer</h3><div class="chips" style="margin-top:8px">${[60, 90, 120, 180, 240].map(s => `<button class="chip${A.settings.rest === s ? ' on' : ''}" data-a="restset" data-s="${s}">${s >= 120 ? s / 60 + ' min' : s + ' s'}</button>`).join('')}</div><div class="sub" style="margin-top:6px">Starts when you tick a set.</div></section>
  <section class="card"><h3>Check your data</h3><div class="sub" style="margin:2px 0 10px">${flagged.length ? `${flagged.length} sets look like typing slips, for example 524 kg or 76 reps. They are left out of personal bests and charts until you fix them.` : 'No suspicious sets left.'}</div>
  ${flagged.map(f => `<div class="card flat" style="margin-bottom:8px"><div class="t" style="font-weight:600">${esc(f.e.name)}</div><div class="sub">${esc(fd(f.w.date))} · set ${f.i + 1} · logged as ${fmt(f.s.r0)} reps at ${fmt(f.s.w0)} kg</div>
  <div class="row" style="margin-top:8px"><input class="in" style="width:84px" inputmode="decimal" aria-label="Corrected weight" data-fx="w" value="${esc(f.s.w)}"><input class="in" style="width:70px" inputmode="numeric" aria-label="Corrected reps" data-fx="r" value="${esc(f.s.r)}"><button class="btn small primary" data-a="fixset" data-w="${esc(f.w.id)}" data-e="${esc(f.e.id)}" data-i="${f.i}">Save fix</button><button class="btn small" data-a="okset" data-w="${esc(f.w.id)}" data-e="${esc(f.e.id)}" data-i="${f.i}">That's right</button></div></div>`).join('')}</section>
  <section class="card"><h3>Your data</h3><div class="sub" style="margin:2px 0 10px">Everything lives on this phone. Back up now and then, especially before changing phone.</div>
  <div class="row" style="flex-direction:column;align-items:stretch"><button class="btn" data-a="backup">Back up everything</button><button class="btn" data-a="restore">Restore from a backup</button><button class="btn" data-a="export">Export history as CSV</button><button class="btn" data-a="importpush">Import Push history (CSV)</button><button class="btn" data-a="importplan">Import a programme (file)</button></div>
  <input type="file" id="filepick" accept=".json,.csv,text/csv,application/json,text/plain" hidden></section>`;
}

/* ---------------- sheets ---------------- */
function openSheet(s) { A.sheet = s; render(); }
function closeSheet() { A.sheet = null; render(); }
function renderSheet() {
  const el = $('#sheet'), s = A.sheet;
  if (!s) { el.classList.remove('open'); $('#pane').innerHTML = ''; return; }
  el.classList.add('open');
  const close = `<button class="icon" data-a="closesheet" aria-label="Close">✕</button>`;
  let h = '';
  if (s.type === 'pick') h = `<div class="ph"><h2>${esc(s.title || 'Choose an exercise')}</h2>${close}</div><input class="in txt" style="margin-bottom:10px" placeholder="Search exercises" aria-label="Search exercises" data-f="q" value="${esc(A.ui.q)}"><div class="chips" style="margin-bottom:10px">${['ALL', ...R.MUSCLES.filter(m => A.lib.some(x => x.main[0] === m))].map(m => `<button class="chip${A.ui.mf === m ? ' on' : ''}" data-a="mf" data-m="${esc(m)}">${m === 'ALL' ? 'All' : mlabel(m)}</button>`).join('')}</div><div id="picklist" class="list">${pickList(s)}</div>${s.ctx !== 'prog' && s.ctx !== 'lib' ? '<button class="btn wide" style="margin-top:12px" data-a="newcustom">Create your own exercise</button>' : ''}`;
  else if (s.type === 'wdetail') {
    const w = A.ws.find(x => x.id === s.id); if (!w) { A.sheet = null; return; }
    h = `<div class="ph"><div><div class="eyebrow">${esc(fd(w.date))}</div><h2>${esc(w.name)}</h2></div>${close}</div><div class="stat"><div class="tile"><b>${wkSets(w)}</b><span>sets</span></div><div class="tile"><b>${fmt(Math.round(wkVol(w)))}</b><span>kg volume</span></div></div>${w.ex.map(e => `<section class="card"><h3>${esc(e.name)}</h3><div class="sub">${esc(R.describeSets(e.sets) || 'No valid sets')}</div></section>`).join('')}${w.src === 'app' ? `<button class="btn danger wide" data-a="wdel" data-id="${esc(w.id)}">Delete this workout</button>` : ''}`;
  }
  else if (s.type === 'summary') h = `<div class="ph"><h2>Workout saved</h2>${close}</div><div class="stat"><div class="tile"><b>${s.sets}</b><span>sets</span></div><div class="tile"><b>${fmt(Math.round(s.vol))}</b><span>kg volume</span></div><div class="tile"><b>${s.mins}</b><span>minutes</span></div></div>${s.pbs.length ? `<section class="card"><h3>${s.pbs.length} new personal best${s.pbs.length > 1 ? 's' : ''}</h3>${s.pbs.map(p => `<div class="li"><div class="t">${esc(p.name)}</div><div class="num">${fmt(p.w)} × ${p.r}</div></div>`).join('')}</section>` : '<div class="sub" style="margin-bottom:12px">No new bests this time. Consistent work still counts.</div>'}<button class="btn primary wide" data-a="closesheet">Done</button>`;
  else if (s.type === 'exmenu') {
    const e = A.active.ex[s.ei];
    h = `<div class="ph"><h2>${esc(e.name)}</h2>${close}</div><div class="row" style="flex-direction:column;align-items:stretch"><button class="btn" data-a="exup" data-ei="${s.ei}">Move up</button><button class="btn" data-a="exdown" data-ei="${s.ei}">Move down</button><button class="btn" data-a="exswap" data-ei="${s.ei}">Swap for another exercise</button><button class="btn" data-a="swaps" data-ei="${s.ei}">Suggest swaps</button><button class="btn" data-a="exprog" data-ei="${s.ei}">View progress</button><button class="btn" data-a="unavail" data-ei="${s.ei}">I don't have this here</button><button class="btn danger" data-a="exrm" data-ei="${s.ei}">Remove from workout</button></div>`;
  }
  else if (s.type === 'swaps') {
    const e = A.active.ex[s.ei]; const alts = swapsFor(e.id).slice(0, 8);
    h = `<div class="ph"><h2>Swap ${esc(e.name)}</h2>${close}</div><div class="sub" style="margin-bottom:8px">Closest first: same muscles, then equipment, then the movement. Skips anything you have marked unavailable.</div><div class="card list">${alts.map(a => `<div class="li"><div><div class="t">${esc(a.name)}</div><div class="d">${esc(a.why)} · ${lastCount(a.id) ? lastCount(a.id) + ' sessions' : 'never tried'}</div></div><div class="row" style="flex-wrap:nowrap"><button class="btn small" data-a="doswap" data-ei="${s.ei}" data-id="${esc(a.id)}" data-plan="0">Today</button><button class="btn small primary" data-a="doswap" data-ei="${s.ei}" data-id="${esc(a.id)}" data-plan="1">Programme</button></div></div>`).join('') || '<div class="empty">No alternatives found.</div>'}</div><div class="sub">Today swaps it for this session only. Programme also changes it in the plan from now on.</div>`;
  }
  else if (s.type === 'pexmenu') {
    const p = A.plans.find(q => q.id === A.ui.plan), e = p.days[s.d].ex[s.e];
    h = `<div class="ph"><h2>${esc(exName(e.id))}</h2>${close}</div><div class="row" style="flex-direction:column;align-items:stretch"><button class="btn" data-a="peup" data-d="${s.d}" data-e="${s.e}">Move up</button><button class="btn" data-a="pedown" data-d="${s.d}" data-e="${s.e}">Move down</button><button class="btn" data-a="peswap" data-d="${s.d}" data-e="${s.e}">Swap for another exercise</button><button class="btn danger" data-a="perm" data-d="${s.d}" data-e="${s.e}">Remove</button></div>`;
  }
  else if (s.type === 'custom') h = `<div class="ph"><h2>New exercise</h2>${close}</div><label class="f" for="cname">Name</label><input class="in txt" id="cname"><label class="f" for="ceq">Equipment</label><select class="in" id="ceq">${R.EQUIP.map(q => `<option>${esc(q)}</option>`).join('')}</select><label class="f" for="cm">Main muscle</label><select class="in" id="cm">${R.MUSCLES.map(m => `<option value="${esc(m)}">${mlabel(m)}</option>`).join('')}</select><label class="f" for="cc">Type</label><select class="in" id="cc"><option value="1">Compound (several joints)</option><option value="0">Isolation (one joint)</option></select><button class="btn primary wide" style="margin-top:16px" data-a="savecustom">Save exercise</button>`;
  else if (s.type === 'info') {
    const x = A.libMap.get(s.id), ss = sessions(s.id);
    h = `<div class="ph"><div><div class="eyebrow">${esc(x.eq)}</div><h2>${esc(x.name)}</h2></div>${close}</div><div class="chips" style="margin-bottom:12px">${x.main.map(m => `<span class="pill acc">${mlabel(m)}</span>`).join('')}${x.syn.map(m => `<span class="pill">${mlabel(m)}</span>`).join('')}<span class="pill">${x.comp ? 'Compound' : 'Isolation'}</span></div>${ss.length ? `<div class="stat"><div class="tile"><b>${ss.length}</b><span>sessions</span></div><div class="tile"><b>${fmt(R.r1(Math.max(...ss.map(q => q.best))))}</b><span>best est. 1RM</span></div></div><button class="btn primary wide" data-a="exprog2" data-id="${esc(x.id)}">View progress</button>` : '<div class="sub">You have not logged this one yet.</div>'}`;
  }
  else if (s.type === 'gen') h = genSheet(s, close);
  else if (s.type === 'confirm') h = `<div class="ph"><h2>${esc(s.title)}</h2>${close}</div><p class="sub">${esc(s.text)}</p><div class="row"><button class="btn danger grow" data-a="${esc(s.yes)}" ${s.attrs || ''}>${esc(s.label)}</button><button class="btn grow" data-a="closesheet">Cancel</button></div>`;
  $('#pane').innerHTML = h;
}
function pickList(s) {
  const q = A.ui.q.trim().toLowerCase();
  let l = A.lib.filter(x => (A.ui.mf === 'ALL' || x.main.includes(A.ui.mf)) && (!q || x.name.toLowerCase().includes(q)) && (s.ctx === 'lib' || !isUnavail(x.id)));
  if (s.onlyDone) l = l.filter(x => lastCount(x.id) > 0);
  l.sort((a, b) => lastCount(b.id) - lastCount(a.id) || a.name.localeCompare(b.name));
  return l.slice(0, 60).map(x => `<div class="li" data-a="pickex" data-id="${esc(x.id)}" style="cursor:pointer"><div><div class="t">${esc(x.name)}</div><div class="d">${x.main.map(mlabel).join(', ')} · ${esc(x.eq)}${lastCount(x.id) ? ' · ' + lastCount(x.id) + ' sessions' : ''}</div></div></div>`).join('') || '<div class="empty">No matches.</div>';
}
function genSheet(s, close) {
  const o = s.o;
  const sel = (id, opts, v) => `<select class="in" id="${id}" data-c="gen" data-k="${id}">${opts.map(([k, l]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const prev = s.result ? s.result.map(d => `<div class="card" style="margin-top:10px"><h3>${esc(d.name)}</h3>${d.ex.map(e => `<div class="li" style="padding:6px 0"><div class="t" style="font-weight:500">${esc(exName(e.id))}</div><div class="num">${e.sets}×${e.reps}</div></div>`).join('')}</div>`).join('') + `<button class="btn primary wide" style="margin-top:12px" data-a="gensave">Save programme</button>` : '';
  return `<div class="ph"><h2>Generate a programme</h2>${close}</div>
  <label class="f" for="days">Days a week</label>${sel('days', [2, 3, 4, 5, 6].map(n => [n, n + ' days']), o.days)}
  <label class="f" for="split">Split</label>${sel('split', [['fullbody', 'Full body'], ['upperlower', 'Upper and lower'], ['ppl', 'Push, pull, legs']], o.split)}
  <label class="f" for="minutes">Session length</label>${sel('minutes', [45, 60, 75, 90].map(n => [n, n + ' minutes']), o.minutes)}
  <label class="f">Equipment you can use</label><div class="chips">${['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Plates', 'EZ Barbell', 'Bodyweight', 'Weighted Bodyweight', 'Kettlebell'].map(q => `<button class="chip${o.equip.includes(q) ? ' on' : ''}" data-a="gentoggle" data-k="equip" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <label class="f">Muscles to bring up (optional)</label><div class="chips">${Object.keys(R.WEEKLY).map(m => `<button class="chip${o.focus.includes(m) ? ' on' : ''}" data-a="gentoggle" data-k="focus" data-v="${esc(m)}">${mlabel(m)}</button>`).join('')}</div>
  <div class="sub" style="margin-top:12px">Built from Push's published training rules: 10 to 20 hard sets a muscle a week, no more than 8 in a day, hardest lifts first, 4 to 6 reps on the heaviest compound and higher reps as exercises get simpler. It is not Push's own generator.</div><button class="btn wide" style="margin-top:14px" data-a="genrun">Preview programme</button>${prev}`;
}

/* ---------------- rest timer / clock ---------------- */
function renderRest() {
  const el = $('#rest'), left = Math.ceil((A.rest.end - Date.now()) / 1000);
  if (left > 0 && A.active) { el.style.display = 'flex'; $('#resttm').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`; }
  else { if (el.style.display !== 'none' && A.rest.end && left <= 0 && A.rest.live) { A.rest.live = false; beep(); } el.style.display = 'none'; }
}
function beep() { try { const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(c.currentTime + 0.2); } catch (e) { /* ignore */ } }
setInterval(() => { renderRest(); const el = $('#elapsed'); if (el && A.active) el.textContent = elapsed(A.active); }, 500);

/* ---------------- actions ---------------- */
function mkEx(id, n, reps) {
  const x = A.libMap.get(id) || { name: id, eq: '' };
  const tgt = R.nextTarget(sessions(id), x.eq, reps);
  return { id, name: x.name, reps, tgt, mode: tgt && tgt.mode, base: tgt && tgt.base, sets: Array.from({ length: n }, () => ({ w: tgt ? tgt.w : '', r: tgt ? tgt.r : reps, i: '', done: false })) };
}
function startActive(name, ex, prog) {
  native('KeepAwake', 'keepAwake'); native('LocalNotifications', 'requestPermissions');
  A.active = { id: 'a' + Date.now(), start: Date.now(), name, day: R.dayIdx(name), prog, ex };
  persistActive(); A.tab = 'train'; render(); window.scrollTo(0, 0);
}
function savePlan(p) { return put('plans', p.id, p); }
function saveSettings() { return put('meta', 'settings', A.settings); }
const getPlan = () => A.plans.find(p => p.id === A.ui.plan);
function monthDoc(m) { return put('log', m, { w: A.mine.filter(w => w.date.slice(0, 7) === m).map(slim) }); }
function exportCsv() {
  const lines = ['date,workout,exercise,set,reps,weight_kg,est_1rm_kg,flag'];
  A.ws.forEach(w => w.ex.forEach(e => e.sets.forEach((s, i) => lines.push([w.date, `"${w.name}"`, `"${e.name}"`, i + 1, s.r, s.w, R.r1(R.e1rm(s.w, s.r)), s.x ? 'check' : ''].join(',')))));
  return lines.join('\n');
}
function doPick(ctx, id) {
  const s = A.sheet;
  if (ctx === 'session') { const x = A.libMap.get(id); A.active.ex.push(mkEx(id, 3, x && x.comp ? 8 : 12)); persistActive(); A.sheet = null; render(); }
  else if (ctx === 'swapex') { const old = A.active.ex[s.ei]; const x = A.libMap.get(id); A.active.ex[s.ei] = mkEx(id, old.sets.length, old.reps || (x.comp ? 8 : 12)); persistActive(); A.sheet = null; render(); }
  else if (ctx === 'plan') { const p = getPlan(), x = A.libMap.get(id); p.days[s.d].ex.push({ id, sets: 3, reps: x.comp ? 8 : 12 }); savePlan(p); A.sheet = null; render(); }
  else if (ctx === 'planswap') { const p = getPlan(); p.days[s.d].ex[s.e].id = id; savePlan(p); A.sheet = null; render(); }
  else if (ctx === 'prog') { A.ui.pe = id; A.sheet = null; render(); }
  else if (ctx === 'lib') { A.sheet = { type: 'info', id }; render(); }
}
const ACT = {
  tab(el) { A.tab = el.dataset.k; A.sheet = null; render(); window.scrollTo(0, 0); },
  reload() { location.reload(); },
  closesheet() { closeSheet(); },
  startday(el) {
    const p = A.plans.find(q => q.id === el.dataset.p), d = p.days[+el.dataset.d];
    const used = new Set(d.ex.map(e => e.id));
    const ex = d.ex.map(e => {
      if (isUnavail(e.id)) { const a = swapsFor(e.id).find(z => !used.has(z.id)); if (a) { used.add(a.id); const n = mkEx(a.id, e.sets, e.reps); n.sub = exName(e.id); return n; } }
      return mkEx(e.id, e.sets, e.reps);
    });
    startActive(d.name, ex, p.id);
  },
  startempty() { startActive('Workout', [], null); openSheet({ type: 'pick', ctx: 'session', title: 'Add your first exercise' }); },
  wdetail(el) { openSheet({ type: 'wdetail', id: el.dataset.id }); },
  wdel(el) { openSheet({ type: 'confirm', title: 'Delete workout?', text: 'This removes it from your history and personal bests.', yes: 'wdel2', label: 'Delete', attrs: `data-id="${esc(el.dataset.id)}"` }); },
  wdel2(el) { const w = A.mine.find(x => x.id === el.dataset.id); if (!w) return closeSheet(); A.mine = A.mine.filter(x => x.id !== w.id); monthDoc(w.date.slice(0, 7)); recompute(); A.sheet = null; render(); },
  toggle(el) {
    const s = A.active.ex[+el.dataset.ei].sets[+el.dataset.si];
    if (!s.done && (s.w === '' || !(+s.r > 0))) { toast('Enter the weight and reps first'); return; }
    s.done = !s.done; if (s.done) { A.rest = { end: Date.now() + A.settings.rest * 1000, live: true }; beep(); scheduleRest(A.settings.rest); } else { A.rest = { end: 0 }; cancelRest(); }
    persistActive(); render();
  },
  addset(el) { const e = A.active.ex[+el.dataset.ei], l = e.sets[e.sets.length - 1]; e.sets.push({ w: l ? l.w : '', r: l ? l.r : '', done: false }); persistActive(); render(); },
  rmset(el) { const e = A.active.ex[+el.dataset.ei]; if (e.sets.length > 1) e.sets.pop(); persistActive(); render(); },
  addex() { openSheet({ type: 'pick', ctx: 'session' }); },
  exmenu(el) { openSheet({ type: 'exmenu', ei: +el.dataset.ei }); },
  exup(el) { const i = +el.dataset.ei, x = A.active.ex; if (i > 0) { [x[i - 1], x[i]] = [x[i], x[i - 1]]; } persistActive(); A.sheet = null; render(); },
  exdown(el) { const i = +el.dataset.ei, x = A.active.ex; if (i < x.length - 1) { [x[i + 1], x[i]] = [x[i], x[i + 1]]; } persistActive(); A.sheet = null; render(); },
  exrm(el) { A.active.ex.splice(+el.dataset.ei, 1); persistActive(); A.sheet = null; render(); },
  exswap(el) { openSheet({ type: 'pick', ctx: 'swapex', ei: +el.dataset.ei, title: 'Swap exercise' }); },
  swaps(el) { openSheet({ type: 'swaps', ei: +el.dataset.ei }); },
  unavail(el) {
    const ei = +el.dataset.ei, e = A.active.ex[ei];
    A.settings.unavail = [...new Set([...unavail(), e.id])]; saveSettings();
    const used = new Set(A.active.ex.map(q => q.id)), alt = swapsFor(e.id).find(a => !used.has(a.id));
    if (alt) { const n = mkEx(alt.id, e.sets.length, e.reps || 10); n.sub = e.name; A.active.ex[ei] = n; persistActive(); toast(`Swapped for ${alt.name}. Undo under More.`); } else toast('Marked unavailable. No close alternative found.');
    A.sheet = null; render();
  },
  avail(el) { A.settings.unavail = unavail().filter(i => i !== el.dataset.id); saveSettings(); render(); },
  availall() { A.settings.unavail = []; saveSettings(); render(); },
  doswap(el) {
    const ei = +el.dataset.ei, old = A.active.ex[ei]; A.active.ex[ei] = mkEx(el.dataset.id, old.sets.length, old.reps || 10); persistActive();
    if (el.dataset.plan === '1') { const p = A.plans.find(q => q.id === A.active.prog); const d = p && p.days.find(x => x.name === A.active.name); const t = d && d.ex.find(x => x.id === old.id); if (t) { t.id = el.dataset.id; savePlan(p); toast('Swapped here and in the programme'); } else toast('Swapped for today. It was not in the programme.'); }
    A.sheet = null; render();
  },
  exprog(el) { A.ui.pe = A.active.ex[+el.dataset.ei].id; A.tab = 'progress'; A.sheet = null; render(); },
  exprog2(el) { A.ui.pe = el.dataset.id; A.tab = 'progress'; A.sheet = null; render(); },
  discard() { openSheet({ type: 'confirm', title: 'Discard this workout?', text: 'Nothing from this session will be saved.', yes: 'discard2', label: 'Discard' }); },
  discard2() { A.active = null; A.rest = { end: 0 }; cancelRest(); native('KeepAwake', 'allowSleep'); Store.lsSet('rb:active', null); put('meta', 'active', { a: null }); A.sheet = null; render(); },
  finish() {
    const a = A.active; const end = new Date();
    const ex = a.ex.map(e => {
      const o = { id: e.id, name: e.name, sets: e.sets.filter(s => s.done && +s.r > 0 && s.w !== '' && !isNaN(+s.w)).map(s => { const q = { r: +s.r, w: +s.w }; if (s.i !== '' && s.i != null && !isNaN(+s.i)) q.i = +s.i; return q; }) };
      if (e.mode) o.mode = e.mode; if (e.base) o.base = e.base; return o;
    }).filter(e => e.sets.length);
    if (!ex.length) { toast('Tick at least one set first'); return; }
    const w = { id: 'a' + localISO(end).replace(/\D/g, ''), date: localDate(end), end: localISO(end), name: a.name, day: a.day, src: 'app', mins: Math.max(1, Math.round((end - a.start) / 60000)), ex };
    A.mine.push(w); monthDoc(w.date.slice(0, 7)); recompute();
    const pbs = []; A.idx.byEx.forEach((ss, id) => ss.forEach(s => { if (s.wid === w.id && s.pb) pbs.push({ name: s.name, w: s.top.w, r: s.top.r }); }));
    const stat = { type: 'summary', sets: wkSets(w), vol: wkVol(w), mins: w.mins, pbs };
    A.active = null; A.rest = { end: 0 }; cancelRest(); native('KeepAwake', 'allowSleep'); Store.lsSet('rb:active', null); put('meta', 'active', { a: null });
    A.sheet = stat; render(); window.scrollTo(0, 0);
  },
  restadj(el) { if (A.rest.end > Date.now()) { A.rest.end += +el.dataset.d * 1000; scheduleRest(Math.max(1, Math.round((A.rest.end - Date.now()) / 1000))); } renderRest(); },
  restskip() { A.rest = { end: 0 }; cancelRest(); renderRest(); },
  theme(el) { A.settings.theme = el.dataset.k; applyTheme(); saveSettings(); render(); },
  restset(el) { A.settings.rest = +el.dataset.s; saveSettings(); render(); },
  /* picker */
  mf(el) { A.ui.mf = el.dataset.m; render(); },
  pickex(el) { doPick(A.sheet.ctx, el.dataset.id); },
  newcustom() { openSheet({ type: 'custom', back: A.sheet }); },
  savecustom() {
    const name = $('#cname').value.trim(); if (!name) return toast('Give it a name');
    const id = R.slug(name); if (A.libMap.has(id)) return toast('You already have an exercise with that name');
    A.custom.push({ id, name, eq: $('#ceq').value, main: [$('#cm').value], syn: [], comp: $('#cc').value === '1', custom: true });
    put('custom', 'lib', { list: A.custom }); rebuildLib(); const back = A.sheet.back; A.sheet = back || null; render(); toast('Saved');
  },
  openlib() { openSheet({ type: 'pick', ctx: 'lib', title: 'Exercise library' }); },
  pickprog() { openSheet({ type: 'pick', ctx: 'prog', title: 'Choose an exercise', onlyDone: true }); },
  metric(el) { A.ui.metric = el.dataset.k; render(); },
  range(el) { A.ui.range = el.dataset.k; render(); },
  /* plans */
  popen(el) { A.ui.plan = el.dataset.p; render(); window.scrollTo(0, 0); },
  pback() { A.ui.plan = null; render(); },
  pcurrent(el) { A.settings.current = el.dataset.p; saveSettings(); render(); },
  pnew() { const p = { id: 'p' + Date.now(), name: 'New programme', days: [{ name: 'Day 1', rest: false, ex: [] }] }; A.plans.push(p); savePlan(p); A.ui.plan = p.id; render(); },
  pdup(el) { const o = A.plans.find(q => q.id === el.dataset.p), p = JSON.parse(JSON.stringify(o)); p.id = 'p' + Date.now(); p.name = o.name + ' copy'; A.plans.push(p); savePlan(p); A.ui.plan = p.id; render(); },
  pdel(el) { openSheet({ type: 'confirm', title: 'Delete programme?', text: 'Your logged workouts are not affected.', yes: 'pdel2', label: 'Delete', attrs: `data-p="${esc(el.dataset.p)}"` }); },
  pdel2(el) { const id = el.dataset.p; A.plans = A.plans.filter(p => p.id !== id); (() => { const all = Store.lsGet('rb:plans') || {}; delete all[id]; Store.lsSet('rb:plans', all); })(); if (A.settings.current === id) { A.settings.current = A.plans[0].id; saveSettings(); } A.ui.plan = null; A.sheet = null; render(); },
  paddday() { const p = getPlan(); p.days.push({ name: 'Day ' + (p.days.filter(d => !d.rest).length + 1), rest: false, ex: [] }); savePlan(p); render(); },
  paddrest() { const p = getPlan(); p.days.push({ name: 'Rest day', rest: true, ex: [] }); savePlan(p); render(); },
  pdelday(el) { const p = getPlan(); if (p.days.length > 1) p.days.splice(+el.dataset.d, 1); savePlan(p); render(); },
  dmove(el) { const p = getPlan(), i = +el.dataset.d, j = i + +el.dataset.dir; if (j < 0 || j >= p.days.length) return; [p.days[i], p.days[j]] = [p.days[j], p.days[i]]; savePlan(p); render(); },
  pstep(el) { const p = getPlan(), e = p.days[+el.dataset.d].ex[+el.dataset.e], k = el.dataset.k; e[k] = Math.max(1, Math.min(k === 'sets' ? 10 : 30, e[k] + +el.dataset.delta)); savePlan(p); render(); },
  paddex(el) { openSheet({ type: 'pick', ctx: 'plan', d: +el.dataset.d }); },
  pexmenu(el) { openSheet({ type: 'pexmenu', d: +el.dataset.d, e: +el.dataset.e }); },
  peup(el) { const p = getPlan(), a = p.days[+el.dataset.d].ex, i = +el.dataset.e; if (i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]]; savePlan(p); A.sheet = null; render(); },
  pedown(el) { const p = getPlan(), a = p.days[+el.dataset.d].ex, i = +el.dataset.e; if (i < a.length - 1) [a[i + 1], a[i]] = [a[i], a[i + 1]]; savePlan(p); A.sheet = null; render(); },
  perm(el) { const p = getPlan(); p.days[+el.dataset.d].ex.splice(+el.dataset.e, 1); savePlan(p); A.sheet = null; render(); },
  peswap(el) { openSheet({ type: 'pick', ctx: 'planswap', d: +el.dataset.d, e: +el.dataset.e, title: 'Swap exercise' }); },
  /* generator */
  gen() { openSheet({ type: 'gen', o: { days: 4, split: 'upperlower', minutes: 60, equip: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Plates', 'EZ Barbell', 'Bodyweight', 'Weighted Bodyweight'], focus: [] }, result: null }); },
  gentoggle(el) { const o = A.sheet.o, k = el.dataset.k, v = el.dataset.v; o[k] = o[k].includes(v) ? o[k].filter(x => x !== v) : [...o[k], v]; A.sheet.result = null; render(); },
  genrun() {
    const o = A.sheet.o; if (!o.equip.length) return toast('Choose at least one kind of equipment');
    const r = R.generate({ days: +o.days, split: o.split, minutes: +o.minutes, equip: o.equip, focus: o.focus, lib: A.lib.filter(x => !isUnavail(x.id)), usage: A.idx.byEx });
    A.sheet.result = r; render();
    const sc = $('#pane'); if (sc) sc.scrollTop = sc.scrollHeight;
  },
  gensave() {
    const o = A.sheet.o, names = { fullbody: 'Full body', upperlower: 'Upper lower', ppl: 'Push pull legs' };
    const p = { id: 'p' + Date.now(), name: `${names[o.split]} ${o.days}-day`, days: A.sheet.result };
    A.plans.push(p); savePlan(p); A.ui.plan = p.id; A.tab = 'plan'; A.sheet = null; render(); toast('Programme saved. Make it current when you are ready.');
  },
  /* body */
  bkind(el) { A.ui.bodyKind = el.dataset.k; render(); },
  bsave() { const v = parseFloat($('#bval').value); if (!(v > 0)) return toast('Enter a number'); A.body.push({ d: A.today, k: A.ui.bodyKind, v }); put('body', 'log', { rows: A.body }); render(); },
  bdel(el) { const i = A.body.findIndex(r => r.d === el.dataset.d && r.k === el.dataset.k && String(r.v) === el.dataset.v); if (i >= 0) A.body.splice(i, 1); put('body', 'log', { rows: A.body }); render(); },
  /* data checks */
  fixset(el) {
    const card = el.closest('.card'), w = +card.querySelector('[data-fx="w"]').value, r = +card.querySelector('[data-fx="r"]').value;
    if (!(r > 0) || isNaN(w)) return toast('Enter the right weight and reps');
    A.fixes[`${el.dataset.w}|${el.dataset.e}|${el.dataset.i}`] = { w, r }; put('meta', 'fixes', { f: A.fixes }); recompute(); render(); toast('Fixed');
  },
  okset(el) { A.fixes[`${el.dataset.w}|${el.dataset.e}|${el.dataset.i}`] = { ok: true }; put('meta', 'fixes', { f: A.fixes }); recompute(); render(); toast('Counted as logged'); },
  async export() { const ok = await saveFile('ovrld-history.csv', exportCsv()); if (ok) toast('Exported'); },
  async backup() {
    const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('rb:')) o[k] = localStorage.getItem(k); }
    const ok = await saveFile('ovrld-backup-' + A.today + '.json', JSON.stringify({ ovrld: 1, data: o })); if (ok) toast('Backup ready');
  },
  restore() { A.pick = 'restore'; $('#filepick').value = ''; $('#filepick').click(); },
  importpush() { A.pick = 'push'; $('#filepick').value = ''; $('#filepick').click(); },
  importplan() { A.pick = 'plan'; $('#filepick').value = ''; $('#filepick').click(); }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.closest('#sheet') && e.target === $('#sheet')) return;
  const f = ACT[el.dataset.a]; if (f) { e.preventDefault(); f(el, e); }
});
$('#sheet').addEventListener('click', e => { if (e.target === $('#sheet')) closeSheet(); });
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f; if (!f) return;
  if (f === 'w' || f === 'r' || f === 'i') { const s = A.active.ex[+t.dataset.ei].sets[+t.dataset.si]; s[f] = t.value; persistActive(); }
  else if (f === 'q') { A.ui.q = t.value; $('#picklist').innerHTML = pickList(A.sheet); }
  else if (f === 'pname') { const p = getPlan(); p.name = t.value; clearTimeout(t._t); t._t = setTimeout(() => savePlan(p), 700); }
  else if (f === 'dname') { const p = getPlan(); p.days[+t.dataset.d].name = t.value; clearTimeout(t._t); t._t = setTimeout(() => savePlan(p), 700); }
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset.c === 'gen') { A.sheet.o[t.dataset.k] = t.value; A.sheet.result = null; render(); } });

document.addEventListener('change', e => {
  const t = e.target; if (t.id !== 'filepick' || !t.files[0]) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      if (A.pick === 'plan') {
        const o = JSON.parse(rd.result); if (!o || !o.ovrldPlan || !Array.isArray(o.days)) throw new Error('not a programme');
        const missing = [];
        o.days.forEach(d => (d.ex || []).forEach(e => { if (!A.libMap.has(e.id)) missing.push(e.id); }));
        if (missing.length) throw new Error('unknown exercises');
        const p = { id: 'p' + Date.now(), name: o.name || 'Imported programme', days: o.days.map(d => ({ name: d.name, rest: !!d.rest, ex: (d.ex || []).map(e => ({ id: e.id, sets: +e.sets, reps: +e.reps })) })) };
        A.plans.push(p); savePlan(p); A.settings.current = p.id; saveSettings(); A.ui.plan = null; A.tab = 'plan'; render(); toast('Programme imported and set as current');
      } else if (A.pick === 'restore') {
        const o = JSON.parse(rd.result); if (!o || !o.ovrld || !o.data) throw new Error('not a backup');
        Object.keys(o.data).forEach(k => { if (k.startsWith('rb:')) localStorage.setItem(k, o.data[k]); });
        toast('Restored'); setTimeout(() => location.reload(), 600);
      } else {
        const rows = R.parseCSV(String(rd.result)); const hdr = (rows[0] || []).join(',');
        if (!/^date,end,workout,exercise,set,reps,weight/.test(hdr)) throw new Error('wrong columns');
        Store.lsSet('rb:pushcsv', String(rd.result)); toast('History imported'); setTimeout(() => location.reload(), 600);
      }
    } catch (err) { toast("That file didn't look right"); }
  };
  rd.readAsText(t.files[0]);
});
/* ---------------- boot ---------------- */
async function boot() {
  try {
    await Store.init();
    const csv = Store.lsGet('rb:pushcsv') || '';
    A.push = csv ? R.buildHistory(csv) : [];
    const [log, plans, meta, body, custom] = await Promise.all(['log', 'plans', 'meta', 'body', 'custom'].map(c => Store.load(c)));
    A.mine = Object.values(log).flatMap(d => d.w || []);
    A.plans = Object.values(plans).filter(p => p && p.days);
    A.settings = Object.assign({ current: 'starter', rest: 90 }, meta.settings || {});
    A.fixes = (meta.fixes && meta.fixes.f) || {};
    A.body = (body.log && body.log.rows) || [];
    A.custom = (custom.lib && custom.lib.list) || [];
    const dbA = meta.active && meta.active.a, lsA = Store.lsGet('rb:active');
    A.active = [dbA, lsA].filter(Boolean).sort((a, b) => (b.saved || 0) - (a.saved || 0))[0] || null;
    rebuildLib();
    if (!A.plans.length) {
      const days = R.generate({ days: 3, split: 'fullbody', minutes: 60, equip: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Plates', 'Bodyweight'], focus: [], lib: A.lib, usage: new Map() });
      const p = { id: 'starter', name: 'Starter full body', days: [...days.slice(0, 1), { name: 'Rest day', rest: true, ex: [] }, ...days.slice(1, 2), { name: 'Rest day', rest: true, ex: [] }, ...days.slice(2)] };
      A.plans = [p]; await put('plans', p.id, p); A.settings.current = p.id; await saveSettings();
    }
    if (!A.plans.some(p => p.id === A.settings.current)) A.settings.current = A.plans[0].id;
    applyTheme(); recompute();
    render();
  } catch (e) { console.error(e); A.error = String(e && e.message || e); render(); }
}
boot();
})();
