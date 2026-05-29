import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;
const KEEPA_DOMAIN = "10"; // Amazon India

export const dynamic = "force-dynamic";

function getImage(imagesCSV: string, asin: string): string {
  if (imagesCSV) {
    const first = imagesCSV.split(",")[0];
    if (first && first.length > 5) return `https://m.media-amazon.com/images/I/${first}.jpg`;
  }
  return `https://images.amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`;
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

    const res = await fetch(url.toString(), { next: { revalidate: 0 } });
    const data = await res.json();

    const rawProducts = data.products || [];

    const products = rawProducts.slice(0, 24).map((p: any) => {
      const stats = p.stats?.current || [];
      const buyBox = normalizePrice(stats[18]);
      const newPrice = normalizePrice(stats[1]);
      const price = buyBox || newPrice;

      const minArr = p.stats?.min || [];
      const maxArr = p.stats?.max || [];
      const priceMin = normalizePrice(minArr[1]) || normalizePrice(minArr[18]);
      const priceMax = normalizePrice(maxArr[1]) || normalizePrice(maxArr[18]);

      const bsr = stats[3] && stats[3] > 0 ? stats[3] : null;
      const rating = stats[16] && stats[16] > 0 ? stats[16] / 10 : null;
      const reviews = stats[17] && stats[17] > 0 ? stats[17] : null;

      const catTree = p.categoryTree || [];
      const category = catTree[catTree.length - 1]?.name || "General";

      return {
        asin: p.asin,
        title: p.title || "Unknown Product",
        brand: p.brand || p.manufacturer || "",
        image: getImage(p.imagesCSV || "", p.asin),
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
