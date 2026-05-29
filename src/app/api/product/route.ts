import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;

export const dynamic = "force-dynamic";

// All marketplaces Keepa supports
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

function np(raw: number | undefined | null, divisor: number): number | null {
  if (!raw || raw <= 0 || raw === -1) return null;
  return Math.round(raw / divisor);
}

function asinImage(asin: string) {
  return `https://m.media-amazon.com/images/P/${asin}.01._SL300_.jpg`;
}

function estimateMonthlySales(bsr: number): number {
  if (!bsr || bsr <= 0) return 0;
  return Math.max(5, Math.round(2200 / Math.pow(bsr, 0.55)));
}

/**
 * Build a generic search term that works across all Amazon marketplaces.
 * Strategy:
 * - Skip well-known India-only brands (OnePlus, Realme, Boat, etc.) — use generic category instead
 * - Take only 3-4 meaningful words (no model numbers, no descriptions)
 */
const INDIA_BRANDS = new Set(["oneplus","realme","boat","noise","iqoo","poco","micromax","lava","intex","karbonn","vu","lloyd","godrej","bajaj","havells","polycab"]);

function buildGenericTerm(title: string, brand: string): { specific: string; generic: string } {
  const stopWords = new Set(["the","a","an","and","or","for","with","in","of","to","by","on","at","is","up","new","pack","set","piece","pcs","count","black","white","grey","gray","blue","red","green","silver","gold","ash","color","colour","compatible","compatible","inch","cm","mm","watt","w","v","ah","mah","gb","tb","mb","type"]);

  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w.toLowerCase()) && !/^\d+$/.test(w));

  // Specific: first 4 meaningful words (including brand if global)
  const specific = words.slice(0, 4).join(" ");

  // Generic: remove India-specific brand, keep category keywords
  const brandLower = (brand || "").toLowerCase().split(/\s/)[0];
  const isIndiaBrand = INDIA_BRANDS.has(brandLower);

  const genericWords = words
    .filter(w => isIndiaBrand ? !INDIA_BRANDS.has(w.toLowerCase()) : true)
    .slice(0, 3);

  const generic = genericWords.join(" ") || specific;

  return { specific, generic };
}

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

    const products = data.products || [];

    // Find first product with a price
    for (const p of products.slice(0, 8)) {
      const stats = p.stats?.current || [];
      const buyBox = np(stats[18], market.divisor);
      const newPr  = np(stats[1],  market.divisor);
      const price  = buyBox || newPr;
      if (!price || price <= 0) continue;

      const minArr  = p.stats?.min  || [];
      const maxArr  = p.stats?.max  || [];
      const avg30   = p.stats?.avg30 || [];

      const bsr           = stats[3]  > 0  ? stats[3]       : null;
      const rating        = stats[16] > 0  ? stats[16] / 10  : null;
      const reviews       = stats[17] > 0  ? stats[17]       : null;
      const priceMin      = np(minArr[1] || minArr[18], market.divisor);
      const priceMax      = np(maxArr[1] || maxArr[18], market.divisor);
      const avg30Price    = np(avg30[1]  || avg30[18], market.divisor);
      const monthlySales  = bsr ? estimateMonthlySales(bsr) : null;
      const monthlyRevenue = monthlySales && price ? monthlySales * price : null;

      return {
        ...market,
        asin: p.asin,
        matchedTitle: p.title || "",
        image: asinImage(p.asin),
        productUrl: `https://www.${market.domain}/dp/${p.asin}`,
        price, priceMin, priceMax, avg30Price,
        bsr, rating, reviews, monthlySales, monthlyRevenue,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const asin  = req.nextUrl.searchParams.get("asin")  || "";
  const title = req.nextUrl.searchParams.get("title") || "";

  // ── Step 1: Get base product from Amazon India ──────────────────────────────
  let productInfo: any = null;
  let baseTitle = title;
  let brand = "";

  if (asin) {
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
        baseTitle = p.title || title;
        brand = p.brand || p.manufacturer || "";
        const stats = p.stats?.current || [];
        const price = np(stats[18] || stats[1], 100);
        const bsr   = stats[3]  > 0 ? stats[3]      : null;
        const rating = stats[16] > 0 ? stats[16]/10  : null;
        const reviews = stats[17] > 0 ? stats[17]   : null;

        productInfo = {
          title: p.title,
          brand,
          image: asinImage(asin),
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
      console.error("Base product fetch:", e);
    }
  }

  if (!baseTitle) return NextResponse.json({ error: "No title found" }, { status: 400 });

  // ── Step 2: Build search terms ──────────────────────────────────────────────
  const { specific, generic } = buildGenericTerm(baseTitle, brand);
  console.log(`Specific: "${specific}" | Generic: "${generic}"`);

  // ── Step 3: Search all markets in parallel — try specific first, then generic ─
  const results = await Promise.all(
    MARKETPLACES.map(async (market) => {
      // Amazon.in — we already have the data from ASIN lookup
      if (market.id === "10" && productInfo?.price) {
        return {
          ...market,
          asin,
          matchedTitle: productInfo.title,
          image: asinImage(asin),
          productUrl: `https://www.amazon.in/dp/${asin}`,
          price: productInfo.price,
          priceMin: null,
          priceMax: null,
          avg30Price: null,
          bsr: productInfo.bsr,
          rating: productInfo.rating,
          reviews: productInfo.reviews,
          monthlySales: productInfo.monthlySales,
          monthlyRevenue: productInfo.monthlySales && productInfo.price
            ? productInfo.monthlySales * productInfo.price : null,
        };
      }

      // Other markets: try specific term first, fallback to generic
      let result = await searchMarket(specific, market);
      if (!result && generic !== specific) {
        result = await searchMarket(generic, market);
      }
      return result;
    })
  );

  const markets = results.filter(Boolean);
  const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(generic)}`;

  return NextResponse.json({ productInfo, markets, alibabaUrl, searchTerm: generic });
}
