// 保存データ: このブラウザ(localStorage)+ サインインしている ときは アカウントにも(db)
//   持っている カード・デッキ・パックの 引ける数・勝った 相手
const KEY = "mcard_web_v1";
const H2 = 2 * 60 * 60 * 1000;      // 2時間ごとに 5パック
export const FREE_EVERY = H2, FREE_N = 5, FIRST_N = 50;

const fresh = () => ({ v: 1, t: Date.now(), tickets: FIRST_N, last: Date.now(), owned: {}, decks: [], wins: {}, opened: 0, first: true, medals: 0, starter: false, got: {} });
export let S = fresh();
let db = null, uid = null, timer = 0, status = "local";
const listeners = new Set();
export const onSave = f => listeners.add(f);
export const saveStatus = () => status;

function readLocal() {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}
function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }
const valid = d => d && typeof d === "object" && d.v === 1 && d.owned && Array.isArray(d.decks);

export function loadLocal() {
  const d = readLocal();
  if (valid(d)) S = { ...fresh(), ...d, first: false };
  return S;
}
// アカウントの 保存(使えない ときは このブラウザだけ)
export async function connectCloud(onChange) {
  try {
    const cl = window.claude; if (!cl?.use) return;
    const [d, u] = await Promise.all([cl.use("db"), cl.use("user")]);
    if (!d || !u) return;
    const id = await u.id(); if (!id) return;
    db = d; uid = id;
    const ref = db.doc(`data/users/${uid}/save`);
    const snap = await Promise.race([ref.get(), new Promise((_, rj) => setTimeout(() => rj(new Error("timeout")), 10000))]);
    if (snap.exists) {
      const remote = JSON.parse(snap.data().json ?? "null");
      if (valid(remote) && (remote.t ?? 0) > (S.t ?? 0)) { S = { ...fresh(), ...remote, first: false }; writeLocal(); onChange?.(); }
      else if (!snap.metadata?.fromCache) push();
    } else if (!snap.metadata?.fromCache) push();
    status = "cloud";
    onChange?.();
  } catch (e) { console.warn("cloud", e); status = "local"; }
}
async function push() {
  if (!db || !uid) return;
  try { await db.doc(`data/users/${uid}/save`).set({ json: JSON.stringify(S), t: S.t }); status = "cloud"; }
  catch (e) { status = "local"; }
}
export function save() {
  S.t = Date.now(); S.first = false;
  writeLocal();
  clearTimeout(timer); timer = setTimeout(push, 1500);
  for (const f of listeners) f();
}

// ── 無料パック ──
export function freeState(now = Date.now()) {
  const next = S.last + H2;
  return { ready: now >= next, wait: Math.max(0, next - now) };
}
export function claimFree() {
  const f = freeState(); if (!f.ready) return false;
  S.tickets += FREE_N; S.last = Date.now(); save(); return true;
}
// ── カード ──
export const ownedN = id => S.owned[id] ?? 0;
export function addCards(cards) {
  const news = [];
  for (const c of cards) { if (!S.owned[c.id]) news.push(c.id); S.owned[c.id] = (S.owned[c.id] ?? 0) + 1; }
  return news;
}
export const ownedMap = () => new Map(Object.entries(S.owned));
