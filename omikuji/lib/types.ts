export type FortuneId =
  | "daikichi"
  | "chukichi"
  | "shokichi"
  | "kichi"
  | "suekichi"
  | "kyo"
  | "daikyo";

export type Fortune = {
  id: FortuneId;
  name: string;
  weight: number;
  color: string;
  reading: string;
};

export type Poem = {
  id: string;
  fortuneId: FortuneId;
  lines: [string, string, string, string, string];
  message: string;
};

export type TraditionalItem = {
  id: string;
  label: string;
  byFortune: Record<FortuneId, string[]>;
};

export type OriginalItem = { id: string; label: string; options: string[] };

export type GuardianAnimal = {
  id: string;
  name: string;
  meaning: string;
  message: string;
  image: string;
};

export type Extras = { missions: string[]; titles: string[] };

export type OmikujiData = {
  fortunes: Fortune[];
  poems: Poem[];
  traditional: TraditionalItem[];
  original: OriginalItem[];
  animals: GuardianAnimal[];
  extras: Extras;
};

/** 抽選結果。 生成後は不変。 保存・共有・表示はすべてこの値から作る */
export type OmikujiResult = {
  version: 1;
  drawnAt: string;
  year: number;
  fortune: Fortune;
  poem: Poem;
  traditional: { id: string; label: string; text: string }[];
  original: { id: string; label: string; value: string }[];
  mission: string;
  title: string;
  animal: GuardianAnimal;
};
