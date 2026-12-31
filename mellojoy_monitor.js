const PRODUCTS_JSON_URL = "https://www.mellojoyjapan.com/products.json?limit=250";
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const TARGET_KEYWORDS = (process.env.TARGET_KEYWORDS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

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

async function main() {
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
  } else {
    console.log("現在、対象商品の在庫はありません。");
  }
}

main().catch((err) => {
  console.error("監視エラー:", err);
  process.exit(1);
});
