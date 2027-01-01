import { pick, pickWeighted, type Uint32Source } from "./random";
import type { OmikujiData, OmikujiResult } from "./types";

export function drawOmikuji(data: OmikujiData, now: Date = new Date(), rng?: Uint32Source): OmikujiResult {
  const fortune = pickWeighted(data.fortunes, rng);
  const poem = pick(
    data.poems.filter((p) => p.fortuneId === fortune.id),
    rng,
  );
  const result: OmikujiResult = {
    version: 1,
    drawnAt: now.toISOString(),
    year: now.getFullYear(),
    fortune,
    poem,
    traditional: data.traditional.map((item) => ({
      id: item.id,
      label: item.label,
      text: pick(item.byFortune[fortune.id], rng),
    })),
    original: data.original.map((item) => ({
      id: item.id,
      label: item.label,
      value: pick(item.options, rng),
    })),
    mission: pick(data.extras.missions, rng),
    title: pick(data.extras.titles, rng),
    animal: pick(data.animals, rng),
  };
  return deepFreeze(result);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
