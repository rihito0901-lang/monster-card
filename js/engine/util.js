// 対戦エンジンの 小道具(マイクラに 依存しない)
export const TYPES = ["grass", "fire", "water", "thunder", "mind", "fight", "dark", "steel", "dragon", "none"];
export const TYPE_JP = { grass: "草", fire: "炎", water: "水", thunder: "雷", mind: "念", fight: "闘", dark: "闇", steel: "鋼", dragon: "竜", none: "無色", any: "全タイプ" };
export const STATUS_JP = { poison: "どく", burn: "やけど", sleep: "ねむり", paralysis: "マヒ", confusion: "こんらん" };
export const KIND_JP = { M: "モンスター", I: "グッズ", S: "サポート", T: "どうぐ", D: "スタジアム", E: "基本エネルギー", X: "特殊エネルギー" };

// 乱数(シード つき … テストで 同じ 対戦を 再現 できる)
export function makeRng(seed = Date.now() % 2147483647) {
  let s = (seed >>> 0) || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  f.int = n => Math.floor(f() * n);
  f.pick = a => a[Math.floor(f() * a.length)];
  f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}

export const isMon = c => c?.kind === "M";
export const isBasicMon = c => c?.kind === "M" && c.stage === "たね";
export const isEvo = c => c?.kind === "M" && c.stage !== "たね";
export const isBasicEnergy = c => c?.kind === "E";
export const isEnergy = c => c?.kind === "E" || c?.kind === "X";
export const isTrainer = c => ["I", "S", "T", "D"].includes(c?.kind);
export const isRule = c => !!(c?.ex || c?.mega);      // ルールを 持つ モンスター(ex・覚星ex)
export const baseName = n => (n ?? "").replace(/ex$/, "");
export const prizeValue = c => c.mega ? 3 : c.ex ? 2 : 1;
