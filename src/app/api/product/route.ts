import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;

export const dynamic = "force-dynamic";

const MARKETPLACES = [
  { id: "1",  name: "Amazon.com",    flag: "🇺🇸", currency: "USD", symbol: "$",   divisor: 100, domain: "amazon.com"    },
  { id: "3",  name: "Amazon.co.uk",  flag: "🇬🇧", currency: "GBP", symbol: "£",   divisor: 100, domain: "amazon.co.uk"  },
  { id: "4",  name: "Amazon.de",     flag: "🇩🇪", currency: "EUR", symbol: "€",   divisor: 100, domain: "amazon.de"     },
  { id: "5",  name: "Amazon.fr",     flag: "🇫🇷", currency: "EUR", symbol: "€",   divisor: 100, domain: "amazon.fr"     },
  { id: "6",  name: "Amazon.co.jp",  flag: "🇯🇵", currency: "JPY", symbol: "¥",   divisor: 1,   domain: "amazon.co.jp"  },
  { id: "8",  name: "Amazon.it",     flag: "🇮🇹", currency: "EUR", symbol: "€",   divisor: 100, domain: "amazon.it"     },
  { id: "9",  name: "Amazon.es",     flag: "🇪🇸", currency: "EUR", symbol: "€",   divisor: 100, domain: "amazon.es"     },
  { id: "10", name: "Amazon.in",     flag: "🇮🇳", currency: "INR", symbol: "₹",   divisor: 100, domain: "amazon.in"     },
  { id: "7",  name: "Amazon.ca",     flag: "🇨🇦", currency: "CAD", symbol: "CA$", divisor: 100, domain: "amazon.ca"     },
  { id: "11", name: "Amazon.com.mx", flag: "🇲🇽", currency: "MXN", symbol: "MX$", divisor: 100, domain: "amazon.com.mx" },
  { id: "12", name: "Amazon.com.br", flag: "🇧🇷", currency: "BRL", symbol: "R$",  divisor: 100, domain: "amazon.com.br" },
];

// ── Image helpers ──────────────────────────────────────────────────────────────
function bestImage(imagesCSV: string | undefined, asin: string): string {
  // Use actual image hash from Keepa if available
  if (imagesCSV) {
    const first = imagesCSV.split(",")[0]?.trim();
    if (first && first.length > 5) {
      return `https://m.media-amazon.com/images/I/${first}._AC_SL300_.jpg`;
    }
  }
  // Fallback: standard Amazon product image URL
  return `https://images-na.ssl-images-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg`;
}

// ── Price helper ──────────────────────────────────────────────────────────────
function np(raw: number | undefined | null, divisor: number = 100): number | null {
  if (!raw || raw <= 0 || raw === -1) return null;
  return Math.round(raw / divisor);
}

function estimateMonthlySales(bsr: number): number {
  return Math.max(5, Math.round(2200 / Math.pow(bsr, 0.55)));
}

// ── Smart search term builder ──────────────────────────────────────────────────
// Strategy: ignore brand entirely, extract product category + key spec numbers.
// "StuffHoods 65W Fast Charger Adapter Type C" → "65W fast charger USB-C"
// "OnePlus Nord Buds 3r TWS Earbuds 12.4mm" → "TWS earbuds wireless"
const CATEGORY_KEYWORDS = [
  "charger","charging","adapter","cable","earbuds","earphone","headphone",
  "headset","speaker","keyboard","mouse","laptop","stand","monitor","webcam",
  "microphone","mic","camera","watch","phone","tablet","case","cover","screen",
  "protector","SSD","HDD","RAM","hub","dock","router","powerbank","power bank",
  "fan","light","lamp","bulb","printer","scanner","projector","drone","tripod",
  "lens","filter","bag","backpack","mat","pad","brush","pen","notebook",
  "bluetooth","wireless","gaming","mechanical","ergonomic","portable","solar",
];

function buildSearchTerm(title: string, brand: string): string {
  // Remove brand from title (case-insensitive)
  let cleaned = title;
  if (brand && brand.length > 2) {
    cleaned = title.replace(new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  }
  cleaned = cleaned.replace(/[^a-zA-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

  const words = cleaned.split(" ").filter(w => w.length > 1);

  // Extract spec-like tokens: 65W, 12V, 10000mAh, 1TB, etc.
  const specs = words
    .filter(w => /^\d+\.?\d*[a-zA-Z]+$/.test(w) && w.length <= 8)
    .slice(0, 2);

  // Find category keywords present in the title
  const foundCategories = CATEGORY_KEYWORDS
    .filter(kw => cleaned.toLowerCase().includes(kw.toLowerCase()))
    .slice(0, 3);

  // Build term: specs + category (e.g. "65W fast charger")
  const parts = [...new Set([...specs, ...foundCategories])];
  const term = parts.slice(0, 4).join(" ").trim();

  // Fallback: take first 3 non-brand words from title
  if (!term || term.length < 4) {
    return words.filter(w => w.toLowerCase() !== brand.toLowerCase()).slice(0, 3).join(" ");
  }
  return term;
}

// ── Fetch one marketplace ─────────────────────────────────────────────────────
async function searchMarket(term: string, market: typeof MARKETPLACES[0]) {
  try {
    const url = new URL("https://api.keepa.com/search");
    url.searchParams.set("key", KEEPA_KEY);
    url.searchParams.set("domain", market.id);
    url.searchParams.set("type", "product");
    url.searchParams.set("term", term);

    const res = await fetch(url.toString(), { next: { revalidate: 0 } });
    if (!res.ok) return null;
    const data = await res.json();

    for (const p of (data.products || []).slice(0, 8)) {
      const stats    = p.stats?.current || [];
      const price    = np(stats[18] || stats[1], market.divisor);
      if (!price) continue;

      const minArr   = p.stats?.min   || [];
      const maxArr   = p.stats?.max   || [];
      const avg30    = p.stats?.avg30 || [];
      const bsr      = stats[3]  > 0 ? stats[3]       : null;
      const rating   = stats[16] > 0 ? stats[16] / 10  : null;
      const reviews  = stats[17] > 0 ? stats[17]       : null;
      const priceMin = np(minArr[1] || minArr[18], market.divisor);
      const priceMax = np(maxArr[1] || maxArr[18], market.divisor);
      const avg30Pr  = np(avg30[1]  || avg30[18], market.divisor);
      const monthlySales   = bsr ? estimateMonthlySales(bsr) : null;
      const monthlyRevenue = monthlySales && price ? monthlySales * price : null;

      return {
        ...market,
        asin: p.asin,
        matchedTitle: (p.title || "").slice(0, 100),
        image: bestImage(p.imagesCSV, p.asin),
        productUrl: `https://www.${market.domain}/dp/${p.asin}`,
        price, priceMin, priceMax, avg30Price: avg30Pr,
        bsr, rating, reviews, monthlySales, monthlyRevenue,
      };
    }
    return null;
  } catch { return null; }
}

// ── Main handler ──────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const asin  = req.nextUrl.searchParams.get("asin")  || "";
  const title = req.nextUrl.searchParams.get("title") || "";

  // Step 1: Get base product from Amazon India using ASIN
  let productInfo: any = null;
  let brand = "";
  let baseTitle = title;

  if (asin) {
    try {
      const url = new URL("https://api.keepa.com/product");
      url.searchParams.set("key", KEEPA_KEY);
      url.searchParams.set("domain", "10");
      url.searchParams.set("asin", asin);
      url.searchParams.set("stats", "1");
      url.searchParams.set("history", "0");

      const res  = await fetch(url.toString());
      const data = await res.json();
      const p    = data.products?.[0];

      if (p) {
        baseTitle = p.title || title;
        brand     = p.brand || p.manufacturer || "";
        const stats = p.stats?.current || [];
        const price = np(stats[18] || stats[1], 100);
        const bsr   = stats[3]  > 0 ? stats[3]      : null;
        const rating  = stats[16] > 0 ? stats[16]/10 : null;
        const reviews = stats[17] > 0 ? stats[17]    : null;

        productInfo = {
          title: p.title,
          brand,
          // Use actual imagesCSV from product API — much more reliable than ASIN guess
          image: bestImage(p.imagesCSV, asin),
          category: p.categoryTree?.[p.categoryTree.length - 1]?.name || "",
          asin,
          price,
          bsr,
          rating,
          reviews,
          monthlySales: bsr ? estimateMonthlySales(bsr) : null,
        };
      }
    } catch (e) {
      console.error("Base fetch:", e);
    }
  }

  if (!baseTitle) {
    return NextResponse.json({ error: "No title found" }, { status: 400 });
  }

  // Step 2: Build smart generic search term (ignores brand, focuses on specs + category)
  const searchTerm = buildSearchTerm(baseTitle, brand);
  console.log(`Title: "${baseTitle.slice(0, 80)}" | Brand: "${brand}" | Search: "${searchTerm}"`);

  // Step 3: All markets in parallel
  const results = await Promise.all(
    MARKETPLACES.map(async (market) => {
      // Amazon.in — use the direct ASIN data we already fetched
      if (market.id === "10" && productInfo?.price) {
        return {
          ...market,
          asin,
          matchedTitle: productInfo.title?.slice(0, 100) || "",
          image: productInfo.image,
          productUrl: `https://www.amazon.in/dp/${asin}`,
          price: productInfo.price,
          priceMin: null, priceMax: null, avg30Price: null,
          bsr: productInfo.bsr,
          rating: productInfo.rating,
          reviews: productInfo.reviews,
          monthlySales: productInfo.monthlySales,
          monthlyRevenue: productInfo.monthlySales && productInfo.price
            ? productInfo.monthlySales * productInfo.price : null,
        };
      }
      // All other markets: search by smart generic term
      return searchMarket(searchTerm, market);
    })
  );

  const markets = results.filter(Boolean);
  const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(searchTerm)}`;

  return NextResponse.json({ productInfo, markets, alibabaUrl, searchTerm });
}
