import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;
const KEEPA_DOMAIN = "10"; // Amazon India

export const dynamic = "force-dynamic";

function bestImage(imagesCSV: string | undefined, asin: string): string {
  if (imagesCSV) {
    const first = imagesCSV.split(",")[0]?.trim();
    if (first && first.length > 5) {
      return `https://m.media-amazon.com/images/I/${first}._AC_SL300_.jpg`;
    }
  }
  return `https://images-na.ssl-images-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg`;
}

function normalizePrice(raw: number | undefined | null): number | null {
  if (!raw || raw <= 0 || raw === -1) return null;
  return Math.round(raw / 100);
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") || "";
  if (!q.trim()) return NextResponse.json({ products: [] });

  try {
    const url = new URL("https://api.keepa.com/search");
    url.searchParams.set("key", KEEPA_KEY);
    url.searchParams.set("domain", KEEPA_DOMAIN);
    url.searchParams.set("type", "product");
    url.searchParams.set("term", q);

    const res  = await fetch(url.toString(), { next: { revalidate: 0 } });
    const data = await res.json();
    const rawProducts = data.products || [];

    // Fetch product details for first 12 results to get proper imagesCSV
    // Keepa allows bulk ASIN fetch: pass comma-separated ASINs
    const asins = rawProducts.slice(0, 20).map((p: any) => p.asin).join(",");

    let detailMap: Record<string, any> = {};
    if (asins) {
      try {
        const detailUrl = new URL("https://api.keepa.com/product");
        detailUrl.searchParams.set("key", KEEPA_KEY);
        detailUrl.searchParams.set("domain", KEEPA_DOMAIN);
        detailUrl.searchParams.set("asin", asins);
        detailUrl.searchParams.set("stats", "1");
        detailUrl.searchParams.set("history", "0");
        const detailRes  = await fetch(detailUrl.toString(), { next: { revalidate: 0 } });
        const detailData = await detailRes.json();
        for (const p of (detailData.products || [])) {
          detailMap[p.asin] = p;
        }
      } catch (e) {
        console.error("Detail fetch error:", e);
      }
    }

    const products = rawProducts.slice(0, 20).map((p: any) => {
      const detail = detailMap[p.asin] || p;
      const stats    = detail.stats?.current || p.stats?.current || [];
      const buyBox   = normalizePrice(stats[18]);
      const newPrice = normalizePrice(stats[1]);
      const price    = buyBox || newPrice;

      const minArr   = detail.stats?.min || [];
      const maxArr   = detail.stats?.max || [];
      const priceMin = normalizePrice(minArr[1]) || normalizePrice(minArr[18]);
      const priceMax = normalizePrice(maxArr[1]) || normalizePrice(maxArr[18]);
      const bsr      = stats[3]  > 0 ? stats[3]       : null;
      const rating   = stats[16] > 0 ? stats[16] / 10  : null;
      const reviews  = stats[17] > 0 ? stats[17]       : null;

      const catTree  = detail.categoryTree || p.categoryTree || [];
      const category = catTree[catTree.length - 1]?.name || "General";

      // Use actual imagesCSV from detail API for proper image URL
      const image = bestImage(detail.imagesCSV || p.imagesCSV, p.asin);

      return {
        asin: p.asin,
        title: detail.title || p.title || "Unknown Product",
        brand: detail.brand || detail.manufacturer || p.brand || p.manufacturer || "",
        image,
        price,
        priceMin,
        priceMax,
        bsr,
        rating,
        reviews,
        category,
      };
    });

    return NextResponse.json({ products });
  } catch (err) {
    console.error("Search error:", err);
    return NextResponse.json({ products: [], error: "Search failed" }, { status: 500 });
  }
}
