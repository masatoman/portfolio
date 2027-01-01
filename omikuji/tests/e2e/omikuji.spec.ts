import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import fortunes from "../../data/fortunes.json";
import poems from "../../data/poems.json";

/** 次の抽選で運勢が fortuneId になるよう、 最初の乱数 1 つだけ固定する */
async function forceFortune(page: Page, fortuneId: string) {
  let start = 0;
  for (const f of fortunes) {
    if (f.id === fortuneId) break;
    start += f.weight;
  }
  await page.addInitScript((value) => {
    const orig = crypto.getRandomValues.bind(crypto);
    let used = false;
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(arr: T): T => {
      if (!used && arr instanceof Uint32Array && arr.length === 1) {
        used = true;
        arr[0] = value;
        return arr;
      }
      return orig(arr as never) as T;
    }) as typeof crypto.getRandomValues;
  }, start);
}

async function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function draw(page: Page) {
  await page.getByTestId("draw").click();
  await expect(page.getByTestId("result")).toBeVisible({ timeout: 5000 });
}

test.describe("トップ", () => {
  for (const width of [320, 390, 430, 1280, 1920]) {
    test(`幅 ${width}px で横スクロールなし・年号は現在年`, async ({ page }) => {
      const errors = await collectErrors(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "おみくじ" })).toBeVisible();
      await expect(page.getByTestId("year")).toHaveText(String(new Date().getFullYear()));
      const box = page.getByAltText("木のおみくじ箱");
      await expect(box).toBeVisible();
      expect(await box.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const btn = await page.getByTestId("draw").boundingBox();
      expect(btn!.height).toBeGreaterThanOrEqual(44);
      if (width >= 1024) expect((await page.locator(".top").boundingBox())!.width).toBeLessThanOrEqual(540);
      expect(errors).toEqual([]);
    });
  }

  test("年号は端末の時計に従う", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2031-03-03T10:00:00+09:00"));
    await page.goto("/");
    await expect(page.getByTestId("year")).toHaveText("2031");
  });

  test("初期表示後に Webフォントへ切り替わる", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/fonts-ready/, { timeout: 5000 });
  });
});

test.describe("抽選と結果", () => {
  test("タップで全項目がそろい、 守護動物がカード最下部", async ({ page }) => {
    const errors = await collectErrors(page);
    await page.goto("/");
    await draw(page);
    await expect(page.locator(".poem-line")).toHaveCount(5);
    await expect(page.getByTestId("traditional").locator("li")).toHaveCount(15);
    await expect(page.getByTestId("original").locator("li")).toHaveCount(10); // 8 項目 + ミッション + 称号
    const guardian = page.getByTestId("guardian");
    await expect(guardian).toBeVisible();
    // カード内で守護動物より下に別の項目がない
    expect(await guardian.evaluate((el) => el.nextElementSibling === null)).toBe(true);
    const img = guardian.locator("img");
    await expect(img).toHaveClass(/loaded/);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });

  for (const f of fortunes) {
    test(`運勢「${f.name}」の表示と五句の対応`, async ({ page }) => {
      await forceFortune(page, f.id);
      await page.goto("/");
      await draw(page);
      const result = page.getByTestId("result");
      await expect(result).toHaveAttribute("data-fortune", f.id);
      await expect(page.locator("#fortune-heading")).toHaveText(f.name);
      const lines = await page.locator(".poem-line").allTextContents();
      expect(poems.some((p) => p.fortuneId === f.id && p.lines.join() === lines.join())).toBe(true);
      const bg = await page.locator(".card").evaluate((el) => getComputedStyle(el).backgroundColor);
      const hex = f.color.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
      expect(bg).toBe(`rgb(${hex.join(", ")})`);
    });
  }

  test("抽選演出中は運勢を一切表示せず、 結果画面で初めて発表する", async ({ page }) => {
    await forceFortune(page, "daikichi");
    await page.goto("/");
    const names = fortunes.map((f) => f.name);
    const visibleFortune = () =>
      page.evaluate((ns) => {
        const text = document.body.innerText;
        return ns.filter((n) => text.includes(n));
      }, names);
    expect(await visibleFortune()).toEqual([]);
    await page.getByTestId("draw").click();
    // 演出中 (約 1.3 秒) に何度か確認する
    for (const wait of [100, 400, 800, 1100]) {
      await page.waitForTimeout(wait === 100 ? 100 : 300);
      if (await page.getByTestId("result").count()) break;
      expect(await visibleFortune(), `${wait}ms`).toEqual([]);
      await expect(page.locator(".stick")).toBeVisible();
    }
    await expect(page.getByTestId("result")).toBeVisible();
    await expect(page.locator("#fortune-heading")).toHaveText("大吉");
  });

  test("結果画面では運勢が最初に見え、 保存・共有はその下", async ({ page }) => {
    await page.goto("/");
    await draw(page);
    const heading = page.locator("#fortune-heading");
    await expect(heading).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const h = (await heading.boundingBox())!;
    for (const id of ["save-bottom", "share-bottom"]) {
      const b = (await page.getByTestId(id).boundingBox())!;
      expect(b.y).toBeGreaterThan(h.y + h.height);
      await expect(page.getByTestId(id)).not.toBeInViewport();
    }
    await expect(page.locator(".card")).toHaveCount(1);
    expect(
      await page.evaluate(() => {
        const card = document.querySelector(".card")!;
        return [...document.querySelectorAll("[data-testid=result] button")].some(
          (b) => b.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
        );
      }),
    ).toBe(false);
  });

  test("連打しても抽選は 1 回だけ", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = crypto.getRandomValues.bind(crypto);
      (window as unknown as { __calls: number }).__calls = 0;
      crypto.getRandomValues = ((arr: Uint32Array) => {
        (window as unknown as { __calls: number }).__calls++;
        return orig(arr);
      }) as typeof crypto.getRandomValues;
    });
    await page.goto("/");
    const btn = page.getByTestId("draw");
    await btn.evaluate((el: HTMLButtonElement) => {
      for (let i = 0; i < 5; i++) el.click();
    });
    await expect(page.getByTestId("result")).toBeVisible();
    const calls = await page.evaluate(() => (window as unknown as { __calls: number }).__calls);
    // 1 回の抽選 = 運勢 1 + 五句 1 + 伝統 15 + オリジナル 8 + ミッション・称号・動物 3 = 28 (棄却で稀に増える)
    expect(calls).toBeGreaterThanOrEqual(28);
    expect(calls).toBeLessThan(40);
  });

  test("連続 20 回引き直してもエラーなし", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await collectErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    for (let i = 0; i < 20; i++) {
      await draw(page);
      await page.getByTestId("again").click();
      await expect(page.getByTestId("draw")).toBeEnabled();
    }
    expect(errors).toEqual([]);
  });

  test("動き軽減の設定では演出なしで即時に結果", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const t0 = Date.now();
    await page.getByTestId("draw").click();
    await expect(page.getByTestId("result")).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(800);
    await expect(page.locator(".fx-layer")).toHaveCount(0);
  });

  test("キーボードだけで引ける", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("draw").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("result")).toBeVisible();
    await expect(page.locator("#fortune-heading")).toBeFocused();
  });
});

test.describe("振って引く", () => {
  async function dispatchMotion(page: Page, values: number[]) {
    await page.evaluate(async (vals) => {
      for (const v of vals) {
        const ev = new Event("devicemotion") as Event & Record<string, unknown>;
        Object.defineProperty(ev, "acceleration", { value: { x: v, y: 0, z: 0 } });
        Object.defineProperty(ev, "accelerationIncludingGravity", { value: { x: v, y: 0, z: 9.8 } });
        window.dispatchEvent(ev);
        await new Promise((r) => setTimeout(r, 16));
      }
    }, values);
  }
  const shake = [...Array(6).fill(18), ...Array(18).fill(0.3)];

  test("許可不要の端末: 3 回振ると抽選", async ({ page }) => {
    await page.addInitScript(() => {
      delete (DeviceMotionEvent as unknown as { requestPermission?: unknown }).requestPermission;
    });
    await page.goto("/");
    await expect(page.locator("[data-phase=armed]")).toBeVisible();
    await dispatchMotion(page, shake);
    await expect(page.locator(".hint")).toHaveText("あと2回ふってね");
    await dispatchMotion(page, [...shake, ...shake]);
    await expect(page.getByTestId("result")).toBeVisible();
  });

  test("歩く程度の揺れでは引かない", async ({ page }) => {
    await page.addInitScript(() => {
      delete (DeviceMotionEvent as unknown as { requestPermission?: unknown }).requestPermission;
    });
    await page.goto("/");
    const walk = Array.from({ length: 180 }, (_, i) => 3.5 + 1.5 * Math.sin(i / 5));
    await dispatchMotion(page, walk);
    await expect(page.getByTestId("result")).toHaveCount(0);
    await expect(page.locator("[data-phase=armed]")).toBeVisible();
  });

  test("iOS 型の許可: 許可すると振って引ける", async ({ page }) => {
    await page.addInitScript(() => {
      (DeviceMotionEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = () =>
        Promise.resolve("granted");
    });
    await page.goto("/");
    await expect(page.locator("[data-phase=idle]")).toBeVisible();
    await page.getByTestId("enable-shake").click();
    await expect(page.locator("[data-phase=armed]")).toBeVisible();
    await dispatchMotion(page, [...shake, ...shake, ...shake]);
    await expect(page.getByTestId("result")).toBeVisible();
  });

  test("許可を拒否してもタップで引ける", async ({ page }) => {
    await page.addInitScript(() => {
      (DeviceMotionEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = () =>
        Promise.resolve("denied");
    });
    await page.goto("/");
    await page.getByTestId("enable-shake").click();
    await expect(page.locator(".hint-sub")).toContainText("タップで引けます");
    await expect(page.getByTestId("enable-shake")).toHaveCount(0);
    await dispatchMotion(page, [...shake, ...shake, ...shake]);
    await expect(page.getByTestId("result")).toHaveCount(0);
    await draw(page);
  });

  test("センサー非対応ではタップのみ", async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as unknown as { DeviceMotionEvent?: unknown }).DeviceMotionEvent;
    });
    await page.goto("/");
    await expect(page.locator(".hint")).toHaveText("ボタンをタップして引いてね");
    await draw(page);
  });

  test("画面が非表示になると途中の回数を捨てる", async ({ page }) => {
    await page.addInitScript(() => {
      delete (DeviceMotionEvent as unknown as { requestPermission?: unknown }).requestPermission;
    });
    await page.goto("/");
    await dispatchMotion(page, [...shake, ...shake]);
    await expect(page.locator("[data-phase=shaking]")).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("[data-phase=armed]")).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await dispatchMotion(page, shake); // 1 回だけでは引かない
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});

test.describe("保存と共有", () => {
  test("縦長 PNG (幅 780px) を保存できる", async ({ page }) => {
    await page.goto("/");
    await draw(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-bottom").click()]);
    expect(download.suggestedFilename()).toMatch(/^omikuji-\d{4}-[a-z]+\.png$/);
    const buf = readFileSync((await download.path())!);
    expect(buf.subarray(1, 4).toString()).toBe("PNG");
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    expect(width).toBe(780);
    expect(height).toBeGreaterThan(3000);
    await expect(page.locator(".status").first()).toHaveText("画像を保存しました");
  });

  test("保存画像はスクロール位置に依存しない (同じ結果なら同じ画像)", async ({ page }) => {
    await page.goto("/");
    await draw(page);
    const save = async (testId: string) => {
      const [d] = await Promise.all([page.waitForEvent("download"), page.getByTestId(testId).click()]);
      return readFileSync((await d.path())!);
    };
    const a = await save("save-bottom");
    // 画面の一番上にスクロールした状態で (ボタンを画面内に寄せずに) もう一度保存
    await page.evaluate(() => window.scrollTo(0, 0));
    const [d2] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("save-bottom").evaluate((el: HTMLButtonElement) => el.click()),
    ]);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const b = readFileSync((await d2.path())!);
    expect(Buffer.compare(a, b)).toBe(0);
  });

  test("スマホの保存は共有シートに画像だけを渡す (写真アプリに保存できるように)", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
      Object.defineProperty(navigator, "share", {
        value: (data: ShareData) => {
          w.__shared.push({ keys: Object.keys(data), files: data.files?.map((f) => f.type) });
          return Promise.resolve();
        },
        configurable: true,
      });
    });
    let downloaded = false;
    page.on("download", () => (downloaded = true));
    await page.goto("/");
    await draw(page);
    await expect(page.locator(".save-hint")).toContainText("画像を保存");
    await page.getByTestId("save-bottom").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length))
      .toBe(1);
    const [shared] = (await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)) as {
      keys: string[];
      files: string[];
    }[];
    expect(shared.keys).toEqual(["files"]);
    expect(shared.files).toEqual(["image/png"]);
    expect(downloaded).toBe(false);
  });

  test("PC (マウス操作) の保存はふつうのダウンロード", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: false, isMobile: false });
    const page = await context.newPage();
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
      Object.defineProperty(navigator, "share", {
        value: (data: ShareData) => {
          w.__shared.push({ keys: Object.keys(data), files: data.files?.map((f) => f.type) });
          return Promise.resolve();
        },
        configurable: true,
      });
    });
    await page.goto("/");
    await draw(page);
    await expect(page.locator(".save-hint")).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-bottom").click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(0);
    await context.close();
  });

  test("ネイティブ共有: 画像と短い文と URL を渡す", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
      Object.defineProperty(navigator, "share", {
        value: (data: ShareData) => {
          w.__shared.push({
            text: data.text,
            url: data.url,
            files: data.files?.map((f) => ({ name: f.name, type: f.type, size: f.size })),
          });
          return Promise.resolve();
        },
        configurable: true,
      });
    });
    await page.goto("/");
    await draw(page);
    await page.getByTestId("share-bottom").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length))
      .toBe(1);
    const [shared] = (await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)) as {
      text: string;
      url: string;
      files: { name: string; type: string; size: number }[];
    }[];
    const fortune = await page.locator("#fortune-heading").textContent();
    expect(shared.text).toContain(fortune!);
    expect(shared.url).toContain("http://localhost:4321");
    expect(shared.files[0].type).toBe("image/png");
    expect(shared.files[0].size).toBeGreaterThan(10_000);
  });

  test("共有非対応ではダウンロード + リンクコピー", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });
    });
    await page.goto("/");
    await draw(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("share-bottom").click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    await expect(page.locator(".status").first()).toContainText("リンクをコピーしました");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("http://localhost:4321");
  });

  test("共有権限が切れたら、 準備完了後にもう一度押すよう案内", async ({ page }) => {
    await page.addInitScript(() => {
      let first = true;
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
      Object.defineProperty(navigator, "share", {
        value: () => {
          if (first) {
            first = false;
            return Promise.reject(new DOMException("activation", "NotAllowedError"));
          }
          return Promise.resolve();
        },
        configurable: true,
      });
    });
    await page.goto("/");
    await draw(page);
    await page.getByTestId("share-bottom").click();
    await expect(page.locator(".status").first()).toContainText("もう一度「共有」を押してください");
    await page.getByTestId("share-bottom").click();
    await expect(page.locator(".status").first()).toHaveText("");
  });
});

test.describe("失敗時", () => {
  test("守護動物の画像が取れなくても結果と保存は止まらない", async ({ page }) => {
    await page.route(/\/_next\/static\/media\/(?!omikuji-box).*\.webp$/, (r) => r.abort());
    await page.goto("/");
    await draw(page);
    await expect(page.getByTestId("guardian").locator(".guardian-name")).not.toBeEmpty();
    await expect(page.getByTestId("guardian").locator("img")).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-bottom").click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
  });

  test("フォントが取れなくてもフォールバックで表示・保存できる", async ({ page }) => {
    const errors = await collectErrors(page);
    await page.route(/\.woff2$/, (r) => r.abort());
    await page.goto("/");
    await draw(page);
    await expect(page.locator("html")).not.toHaveClass(/fonts-ready/);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save-bottom").click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    expect(errors.filter((e) => !/woff2|Failed to load resource/.test(e))).toEqual([]);
  });

  test("データ取得前にオフラインなら案内し、 復帰後は引ける", async ({ page, context }) => {
    // 先読みを止めて、 抽選時に初めてデータを取りに行く状況を作る
    await page.addInitScript(() => {
      (window as unknown as { requestIdleCallback: unknown }).requestIdleCallback = () => 0;
    });
    await page.goto("/");
    await context.setOffline(true);
    await page.getByTestId("draw").click();
    await expect(page.locator(".hint-sub")).toContainText("読み込めませんでした");
    await context.setOffline(false);
    await draw(page);
  });

  test("先読み後はオフラインでも引ける", async ({ page, context }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    await context.setOffline(true);
    await draw(page);
  });
});
