/** 0 以上 2^32 未満の一様乱数を返す関数。 テストでは差し替える */
export type Uint32Source = () => number;

export const cryptoUint32: Uint32Source = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
};

const RANGE = 0x1_0000_0000;

/** [0, n) の整数を偏りなく返す (棄却サンプリングで剰余の偏りを除く) */
export function randomInt(n: number, rng: Uint32Source = cryptoUint32): number {
  if (!Number.isInteger(n) || n <= 0 || n > RANGE) throw new RangeError(`invalid n: ${n}`);
  const limit = RANGE - (RANGE % n);
  for (;;) {
    const x = rng();
    if (x < limit) return x % n;
  }
}

export function pick<T>(items: readonly T[], rng?: Uint32Source): T {
  if (items.length === 0) throw new RangeError("empty list");
  return items[randomInt(items.length, rng)];
}

/** 重み付き抽選。 重みは正の整数、 判定は配列順 */
export function pickWeighted<T extends { weight: number }>(items: readonly T[], rng?: Uint32Source): T {
  const total = items.reduce((sum, it) => sum + it.weight, 0);
  let r = randomInt(total, rng);
  for (const it of items) {
    if (r < it.weight) return it;
    r -= it.weight;
  }
  throw new Error("unreachable");
}
