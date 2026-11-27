/**
 * Minimal port of rapidfuzz's `fuzz.ratio` and `fuzz.token_set_ratio` (v3 semantics:
 * normalized Indel similarity, no default preprocessing). Strings are compared by
 * Unicode code point, like Python.
 */

function lcsLength(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[b.length];
}

function indelDistance(a: string, b: string): number {
  const ca = Array.from(a);
  const cb = Array.from(b);
  return ca.length + cb.length - 2 * lcsLength(ca, cb);
}

function normSim(distance: number, lensum: number): number {
  return lensum ? (1 - distance / lensum) * 100 : 100;
}

const len = (s: string) => Array.from(s).length;

export function ratio(a: string, b: string): number {
  return normSim(indelDistance(a, b), len(a) + len(b));
}

export function tokenSortRatio(a: string, b: string): number {
  const sortJoin = (s: string) => s.split(/\s+/u).filter(Boolean).sort().join(" ");
  return ratio(sortJoin(a), sortJoin(b));
}

export function tokenSetRatio(s1: string, s2: string): number {
  if (!s1 || !s2) return 0;
  const a = new Set(s1.split(/\s+/u).filter(Boolean));
  const b = new Set(s2.split(/\s+/u).filter(Boolean));
  if (a.size === 0 || b.size === 0) return 0;

  const intersect = [...a].filter((t) => b.has(t)).sort();
  const diffAb = [...a].filter((t) => !b.has(t)).sort();
  const diffBa = [...b].filter((t) => !a.has(t)).sort();
  if (intersect.length && (!diffAb.length || !diffBa.length)) return 100;

  const ab = diffAb.join(" ");
  const ba = diffBa.join(" ");
  const sectLen = len(intersect.join(" "));
  const sep = sectLen ? 1 : 0;
  const sectAbLen = sectLen + sep + len(ab);
  const sectBaLen = sectLen + sep + len(ba);

  const result = normSim(indelDistance(ab, ba), sectAbLen + sectBaLen);
  if (!sectLen) return result;
  const sectAb = normSim(sep + len(ab), sectLen + sectAbLen);
  const sectBa = normSim(sep + len(ba), sectLen + sectBaLen);
  return Math.max(result, sectAb, sectBa);
}
