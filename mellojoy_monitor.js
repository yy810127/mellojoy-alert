const PRODUCTS_JSON_URL = "https://www.mellojoyjapan.com/products.json?limit=250";
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const TARGET_KEYWORDS = (process.env.TARGET_KEYWORDS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// 20秒ごとにチェックを続ける設定
const INTERVAL_MS = 20 * 1000; // 20秒
const MAX_DURATION_MS = 10 * 60 * 1000; // 最大10分間（起動のズレ対策）

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendDiscord(message) {
  if (!WEBHOOK_URL) {
    throw new Error("WEBHOOK_URL が設定されていません。GitHub Secrets を確認してください。");
  }
  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: message }),
  });
  if (!res.ok) {
    throw new Error(`Discord 送信失敗: ${res.status}`);
  }
}

async function checkStockOnce() {
  const res = await fetch(PRODUCTS_JSON_URL, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!res.ok) {
    throw new Error(`商品データ取得失敗: ${res.status}`);
  }

  const data = await res.json();
  const products = data.products || [];
  const inStock = [];

  for (const product of products) {
    const title = product.title || "";
    if (
      TARGET_KEYWORDS.length > 0 &&
      !TARGET_KEYWORDS.some((kw) => title.includes(kw))
    ) {
      continue;
    }

    const availableVariants = (product.variants || []).filter((v) => v.available);
    if (availableVariants.length > 0) {
      const url = `https://www.mellojoyjapan.com/products/${product.handle}`;
      const variantNames = availableVariants.map((v) => v.title).join(" / ");
      inStock.push(`・**${title}** (${variantNames})\n  ${url}`);
    }
  }

  if (inStock.length > 0) {
    const text = `🎉 **Mellojoy 在庫あり (${inStock.length}件)**\n\n` + inStock.join("\n\n");
    await sendDiscord(text.slice(0, 1900));
    console.log(`${inStock.length}件の在庫を Discord に通知しました。`);
    return true;
  }

  console.log("現在、対象商品の在庫はありません。");
  return false;
}

async function main() {
  const startTime = Date.now();
  let count = 0;

  while (Date.now() - startTime < MAX_DURATION_MS) {
    count++;
    console.log(`[${count}回目] 在庫チェック開始: ${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}`);

    try {
      const found = await checkStockOnce();
      if (found) {
        console.log("在庫を見つけて通知したため、監視を終了します。");
        return;
      }
    } catch (err) {
      console.error("チェック中にエラー:", err.message);
    }

    // 残り時間があれば20秒待機
    if (Date.now() - startTime + INTERVAL_MS < MAX_DURATION_MS) {
      await sleep(INTERVAL_MS);
    } else {
      break;
    }
  }

  console.log("監視時間終了。対象商品の在庫は見つかりませんでした。");
}

main().catch((err) => {
  console.error("監視エラー:", err);
  process.exit(1);
});
