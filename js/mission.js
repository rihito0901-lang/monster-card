// ミッション・デイリー・プロフィール
import { S, save } from "./store.js?v=1798010111";
import { RIVALS, CARDS } from "./cat.js?v=1798010111";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const st = () => (S.stat ??= { open: 0, battle: 0, win: 0, pvpwin: 0, pvp: 0 });
const kinds = () => Object.keys(S.owned).length;
const rivalsBeaten = () => RIVALS.filter(r => S.wins[r.name]).length;
export const TOTAL_KINDS = CARDS.filter(c => c.kind !== "E").length;

// 称号
export const TITLES = {
  t0: "かけだし トレーナー", t1: "パック ハンター", t2: "パック マスター", t3: "コレクター", t4: "大コレクター",
  t5: "勝負師", t6: "ジムバッジ コンプリート", t7: "チャンピオン", t8: "対戦好き", t9: "友達と ライバル", t10: "毎日 がんばる",
};
// ずっと 続く ミッション。v: 今の 数、goal: 目標、gift: パック数、title: もらえる 称号
export const MISSIONS = [
  { id: "o10", name: "パックを 10パック 開ける", v: () => st().open, goal: 10, gift: 3 },
  { id: "o50", name: "パックを 50パック 開ける", v: () => st().open, goal: 50, gift: 5, title: "t1" },
  { id: "o150", name: "パックを 150パック 開ける", v: () => st().open, goal: 150, gift: 10 },
  { id: "o400", name: "パックを 400パック 開ける", v: () => st().open, goal: 400, gift: 20, title: "t2" },
  { id: "k50", name: "カードを 50種類 集める", v: kinds, goal: 50, gift: 3 },
  { id: "k150", name: "カードを 150種類 集める", v: kinds, goal: 150, gift: 5, title: "t3" },
  { id: "k300", name: "カードを 300種類 集める", v: kinds, goal: 300, gift: 10 },
  { id: "k600", name: "カードを 600種類 集める", v: kinds, goal: 600, gift: 20, title: "t4" },
  { id: "b5", name: "対戦を 5回 する", v: () => st().battle, goal: 5, gift: 3 },
  { id: "b30", name: "対戦を 30回 する", v: () => st().battle, goal: 30, gift: 8, title: "t8" },
  { id: "w1", name: "CPUに はじめて 勝つ", v: () => st().win, goal: 1, gift: 3 },
  { id: "w10", name: "CPUに 10回 勝つ", v: () => st().win, goal: 10, gift: 5, title: "t5" },
  { id: "r6", name: "ちがう 相手 6人に 勝つ", v: rivalsBeaten, goal: 6, gift: 8 },
  { id: "r12", name: "ちがう 相手 12人に 勝つ", v: rivalsBeaten, goal: 12, gift: 12, title: "t6" },
  { id: "ch", name: "チャンピオンに 勝つ", v: () => (S.wins[RIVALS.find(r => r.champion)?.name] ? 1 : 0), goal: 1, gift: 20, title: "t7" },
  { id: "p1", name: "友達と 対戦する", v: () => st().pvp, goal: 1, gift: 3 },
  { id: "p5", name: "友達に 5回 勝つ", v: () => st().pvpwin, goal: 5, gift: 8, title: "t9" },
  { id: "l7", name: "7日 ログインする", v: () => S.daily?.total ?? 0, goal: 7, gift: 10, title: "t10" },
];
// 毎日の ミッション(日が 変わると リセット)
export const DAILY = [
  { id: "d_open", name: "パックを 3パック 開ける", k: "open", goal: 3, gift: 1 },
  { id: "d_battle", name: "対戦を 1回 する", k: "battle", goal: 1, gift: 1 },
  { id: "d_win", name: "対戦で 1回 勝つ", k: "win", goal: 1, gift: 2 },
];
export const LOGIN = [3, 3, 3, 3, 3, 3, 10];   // 7日で 1周

function dayState() {
  const t = today();
  S.daily ??= { day: "", streak: 0, total: 0, got: false };
  if (S.dm?.day !== t) S.dm = { day: t, open: 0, battle: 0, win: 0, claimed: {} };
  return S.dm;
}
export function mission(kind, n = 1) {
  st()[kind] = (st()[kind] ?? 0) + n;
  const d = dayState();
  if (kind === "pvpwin") d.win += n; else if (kind === "pvp") d.battle += n; else if (d[kind] !== undefined) d[kind] += n;
  save();
}
export const mState = m => { const v = Math.min(m.goal, m.v()); return { v, done: v >= m.goal, claimed: !!S.mclaimed?.[m.id] }; };
export const dState = m => { const d = dayState(); const v = Math.min(m.goal, d[m.k] ?? 0); return { v, done: v >= m.goal, claimed: !!d.claimed[m.id] }; };
export function claimable() { return MISSIONS.filter(m => { const s = mState(m); return s.done && !s.claimed; }).length + DAILY.filter(m => { const s = dState(m); return s.done && !s.claimed; }).length; }
export function claim(id) {
  const m = MISSIONS.find(x => x.id === id);
  if (m) { const s = mState(m); if (!s.done || s.claimed) return 0; (S.mclaimed ??= {})[id] = true; S.tickets += m.gift; if (m.title) (S.titles ??= {})[m.title] = true; save(); return m.gift; }
  const d = DAILY.find(x => x.id === id);
  if (d) { const s = dState(d); if (!s.done || s.claimed) return 0; dayState().claimed[id] = true; S.tickets += d.gift; save(); return d.gift; }
  return 0;
}
// ログインボーナス(1日 1回)。もらえた ときは { n, day } を 返す
export function dailyLogin() {
  dayState();
  const t = today(), dl = S.daily;
  if (dl.day === t) return null;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yest = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
  dl.streak = dl.day === yest ? dl.streak % 7 + 1 : 1;
  dl.day = t; dl.total = (dl.total ?? 0) + 1;
  const n = LOGIN[dl.streak - 1]; S.tickets += n; save();
  return { n, day: dl.streak };
}
export const myTitles = () => ["t0", ...Object.keys(S.titles ?? {})];
export const profile = () => ({ name: S.nick || "トレーナー", icon: S.icon ?? null, title: TITLES[S.title] ? S.title : "t0" });
