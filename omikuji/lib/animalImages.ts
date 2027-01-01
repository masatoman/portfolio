// 守護動物の画像。 静的 import でハッシュ付き URL にする (同一オリジンで Canvas に描ける)
import bear from "@/assets/animals/bear.webp";
import capybara from "@/assets/animals/capybara.webp";
import cat from "@/assets/animals/cat.webp";
import deer from "@/assets/animals/deer.webp";
import dog from "@/assets/animals/dog.webp";
import duck from "@/assets/animals/duck.webp";
import elephant from "@/assets/animals/elephant.webp";
import fox from "@/assets/animals/fox.webp";
import giraffe from "@/assets/animals/giraffe.webp";
import hedgehog from "@/assets/animals/hedgehog.webp";
import koala from "@/assets/animals/koala.webp";
import otter from "@/assets/animals/otter.webp";
import owl from "@/assets/animals/owl.webp";
import panda from "@/assets/animals/panda.webp";
import penguin from "@/assets/animals/penguin.webp";
import rabbit from "@/assets/animals/rabbit.webp";
import red_panda from "@/assets/animals/red-panda.webp";
import seal from "@/assets/animals/seal.webp";
import sheep from "@/assets/animals/sheep.webp";
import squirrel from "@/assets/animals/squirrel.webp";

export const animalImages: Record<string, string> = {
  "bear": bear.src,
  "capybara": capybara.src,
  "cat": cat.src,
  "deer": deer.src,
  "dog": dog.src,
  "duck": duck.src,
  "elephant": elephant.src,
  "fox": fox.src,
  "giraffe": giraffe.src,
  "hedgehog": hedgehog.src,
  "koala": koala.src,
  "otter": otter.src,
  "owl": owl.src,
  "panda": panda.src,
  "penguin": penguin.src,
  "rabbit": rabbit.src,
  "red-panda": red_panda.src,
  "seal": seal.src,
  "sheep": sheep.src,
  "squirrel": squirrel.src,
};
