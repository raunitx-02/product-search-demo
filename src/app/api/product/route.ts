import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;

export const dynamic = "force-dynamic";

// All Amazon marketplace domain IDs supported by Keepa
const MARKETPLACES = [
  { id: "1",  name: "Amazon.com",     flag: "🇺🇸", currency: "USD", symbol: "$",  divisor: 100 },
  { id: "3",  name: "Amazon.co.uk",   flag: "🇬🇧", currency: "GBP", symbol: "£",  divisor: 100 },
  { id: "4",  name: "Amazon.de",      flag: "🇩🇪", currency: "EUR", symbol: "€",  divisor: 100 },
  { id: "5",  name: "Amazon.fr",      flag: "🇫🇷", currency: "EUR", symbol: "€",  divisor: 100 },
  { id: "6",  name: "Amazon.co.jp",   flag: "🇯🇵", currency: "JPY", symbol: "¥",  divisor: 1   },
  { id: "8",  name: "Amazon.it",      flag: "🇮🇹", currency: "EUR", symbol: "€",  divisor: 100 },
  { id: "9",  name: "Amazon.es",      flag: "🇪🇸", currency: "EUR", symbol: "€",  divisor: 100 },
  { id: "10", name: "Amazon.in",      flag: "🇮🇳", currency: "INR", symbol: "₹",  divisor: 100 },
  { id: "7",  name: "Amazon.ca",      flag: "🇨🇦", currency: "CAD", symbol: "CA$",divisor: 100 },
  { id: "11", name: "Amazon.com.mx",  flag: "🇲🇽", currency: "MXN", symbol: "MX$",divisor: 100 },
  { id: "12", name: "Amazon.com.br",  flag: "🇧🇷", currency: "BRL", symbol: "R$", divisor: 100 },
];

function normalizePrice(raw: number | undefined | null, divisor: number): number | null {
  if (!raw || raw <= 0 || raw === -1) return null;
  return Math.round(raw / divisor);
}

function getImage(imagesCSV: string, asin: string): string {
  if (imagesCSV) {
    const first = imagesCSV.split(",")[0];
    if (first && first.length > 5) return `https://m.media-amazon.com/images/I/${first}.jpg`;
  }
  return `https://images.amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`;
}

function estimateMonthlySales(bsr: number): number {
  if (!bsr || bsr <= 0) return 0;
  return Math.max(5, Math.round(2200 / Math.pow(bsr, 0.55)));
}

async function fetchForMarket(asin: string, marketId: string, market: typeof MARKETPLACES[0]) {
  try {
    const url = new URL("https://api.keepa.com/product");
    url.searchParams.set("key", KEEPA_KEY);
    url.searchParams.set("domain", marketId);
    url.searchParams.set("asin", asin);
    url.searchParams.set("stats", "1");
    url.searchParams.set("history", "0");

    const res = await fetch(url.toString(), { next: { revalidate: 0 } });
    if (!res.ok) return null;
    const data = await res.json();
    const p = data.products?.[0];
    if (!p) return null;

    const stats = p.stats?.current || [];
    const buyBox = normalizePrice(stats[18], market.divisor);
    const newPrice = normalizePrice(stats[1], market.divisor);
    const price = buyBox || newPrice;
    if (!price) return null;

    const minArr = p.stats?.min || [];
    const maxArr = p.stats?.max || [];
    const avg30 = p.stats?.avg30 || [];

    const bsr = stats[3] && stats[3] > 0 ? stats[3] : null;
    const rating = stats[16] && stats[16] > 0 ? stats[16] / 10 : null;
    const reviews = stats[17] && stats[17] > 0 ? stats[17] : null;
    const priceMin = normalizePrice(minArr[1], market.divisor);
    const priceMax = normalizePrice(maxArr[1], market.divisor);
    const avg30Price = normalizePrice(avg30[1], market.divisor);
    const monthlySales = bsr ? estimateMonthlySales(bsr) : null;
    const monthlyRevenue = monthlySales && price ? monthlySales * price : null;

    return {
      ...market,
      asin,
      price,
      priceMin,
      priceMax,
      avg30Price,
      bsr,
      rating,
      reviews,
      monthlySales,
      monthlyRevenue,
      available: true,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const asin = req.nextUrl.searchParams.get("asin") || "";
  if (!asin || asin.length < 10) {
    return NextResponse.json({ error: "Invalid ASIN" }, { status: 400 });
  }

  // Fetch all marketplaces in parallel
  const results = await Promise.all(
    MARKETPLACES.map(m => fetchForMarket(asin, m.id, m))
  );

  const marketData = results.filter(Boolean);

  // Also get full product details from India (domain 10)
  let productInfo: any = null;
  try {
    const url = new URL("https://api.keepa.com/product");
    url.searchParams.set("key", KEEPA_KEY);
    url.searchParams.set("domain", "10");
    url.searchParams.set("asin", asin);
    url.searchParams.set("stats", "1");
    url.searchParams.set("history", "0");
    const res = await fetch(url.toString());
    const data = await res.json();
    const p = data.products?.[0];
    if (p) {
      productInfo = {
        title: p.title,
        brand: p.brand || p.manufacturer || "",
        image: getImage(p.imagesCSV || "", asin),
        category: p.categoryTree?.[p.categoryTree.length - 1]?.name || "",
        description: p.description || "",
        features: p.features || [],
        asin,
      };
    }
  } catch {}

  // Alibaba search link
  const alibabaUrl = productInfo?.title
    ? `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(productInfo.title)}`
    : `https://www.alibaba.com/trade/search?SearchText=${asin}`;

  return NextResponse.json({
    productInfo,
    markets: marketData,
    alibabaUrl,
  });
}
