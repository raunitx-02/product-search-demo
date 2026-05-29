import { NextRequest, NextResponse } from "next/server";

const KEEPA_KEY = process.env.KEEPA_API_KEY!;

export const dynamic = "force-dynamic";

const MARKETPLACES = [
  { id: "1",  name: "Amazon.com",    flag: "🇺🇸", currency: "USD", symbol: "$",   divisor: 100 },
  { id: "3",  name: "Amazon.co.uk",  flag: "🇬🇧", currency: "GBP", symbol: "£",   divisor: 100 },
  { id: "4",  name: "Amazon.de",     flag: "🇩🇪", currency: "EUR", symbol: "€",   divisor: 100 },
  { id: "5",  name: "Amazon.fr",     flag: "🇫🇷", currency: "EUR", symbol: "€",   divisor: 100 },
  { id: "6",  name: "Amazon.co.jp",  flag: "🇯🇵", currency: "JPY", symbol: "¥",   divisor: 1   },
  { id: "8",  name: "Amazon.it",     flag: "🇮🇹", currency: "EUR", symbol: "€",   divisor: 100 },
  { id: "9",  name: "Amazon.es",     flag: "🇪🇸", currency: "EUR", symbol: "€",   divisor: 100 },
  { id: "10", name: "Amazon.in",     flag: "🇮🇳", currency: "INR", symbol: "₹",   divisor: 100 },
  { id: "7",  name: "Amazon.ca",     flag: "🇨🇦", currency: "CAD", symbol: "CA$", divisor: 100 },
  { id: "11", name: "Amazon.com.mx", flag: "🇲🇽", currency: "MXN", symbol: "MX$", divisor: 100 },
  { id: "12", name: "Amazon.com.br", flag: "🇧🇷", currency: "BRL", symbol: "R$",  divisor: 100 },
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

// Extract top 3 keywords from title to create a clean search term
function extractSearchTerm(title: string, maxWords: number = 5): string {
  const stopWords = new Set(["the","a","an","and","or","for","with","in","of","to","by","on","at","is","are","from","pack","set","piece","pcs","count","new","product"]);
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w.toLowerCase()))
    .slice(0, maxWords);
  return words.join(" ");
}

// Search for a product by keyword on a given marketplace and return the best result
async function searchOnMarketplace(searchTerm: string, market: typeof MARKETPLACES[0]) {
  try {
    const url = new URL("https://api.keepa.com/search");
    url.searchParams.set("key", KEEPA_KEY);
    url.searchParams.set("domain", market.id);
    url.searchParams.set("type", "product");
    url.searchParams.set("term", searchTerm);

    const res = await fetch(url.toString(), { next: { revalidate: 0 } });
    if (!res.ok) return null;
    const data = await res.json();

    const products = data.products || [];
    if (products.length === 0) return null;

    // Find first product with a valid price
    for (const p of products.slice(0, 5)) {
      const stats = p.stats?.current || [];
      const buyBox  = normalizePrice(stats[18], market.divisor);
      const newPr   = normalizePrice(stats[1],  market.divisor);
      const price   = buyBox || newPr;
      if (!price) continue;

      const minArr  = p.stats?.min  || [];
      const maxArr  = p.stats?.max  || [];
      const avg30   = p.stats?.avg30 || [];

      const bsr     = stats[3] && stats[3] > 0  ? stats[3]      : null;
      const rating  = stats[16] && stats[16] > 0 ? stats[16] / 10 : null;
      const reviews = stats[17] && stats[17] > 0 ? stats[17]    : null;

      const priceMin  = normalizePrice(minArr[1] || minArr[18], market.divisor);
      const priceMax  = normalizePrice(maxArr[1] || maxArr[18], market.divisor);
      const avg30Price = normalizePrice(avg30[1]  || avg30[18], market.divisor);
      const monthlySales    = bsr ? estimateMonthlySales(bsr) : null;
      const monthlyRevenue  = monthlySales && price ? monthlySales * price : null;

      // Build the correct Amazon domain URL
      const domainMap: Record<string, string> = {
        "1": "amazon.com", "3": "amazon.co.uk", "4": "amazon.de",
        "5": "amazon.fr",  "6": "amazon.co.jp", "7": "amazon.ca",
        "8": "amazon.it",  "9": "amazon.es",    "10": "amazon.in",
        "11": "amazon.com.mx", "12": "amazon.com.br",
      };
      const domain = domainMap[market.id] || "amazon.com";

      return {
        ...market,
        asin: p.asin,
        title: p.title,
        image: getImage(p.imagesCSV || "", p.asin),
        productUrl: `https://www.${domain}/dp/${p.asin}`,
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
    }
    return null;
  } catch (err) {
    console.error(`Marketplace ${market.name} error:`, err);
    return null;
  }
}

export async function GET(req: NextRequest) {
  const asin  = req.nextUrl.searchParams.get("asin")  || "";
  const title = req.nextUrl.searchParams.get("title") || "";

  if (!asin && !title) {
    return NextResponse.json({ error: "Provide ASIN or title" }, { status: 400 });
  }

  // Step 1: Get base product info from Amazon India using the ASIN
  let productInfo: any = null;
  let searchTerm = title;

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
        productInfo = {
          title: p.title,
          brand: p.brand || p.manufacturer || "",
          image: getImage(p.imagesCSV || "", asin),
          category: p.categoryTree?.[p.categoryTree.length - 1]?.name || "",
          asin,
        };
        // Use a short clean search term from the title for cross-market search
        if (!searchTerm && p.title) {
          searchTerm = extractSearchTerm(p.title, 5);
        }
      }
    } catch (e) {
      console.error("Base product fetch error:", e);
    }
  }

  if (!searchTerm) {
    return NextResponse.json({ error: "Could not determine search term" }, { status: 400 });
  }

  // Step 2: Search all marketplaces in parallel using the clean search term
  console.log(`Searching all markets for: "${searchTerm}"`);
  const results = await Promise.all(
    MARKETPLACES.map(m => searchOnMarketplace(searchTerm, m))
  );

  const markets = results.filter(Boolean);

  // Build Alibaba URL
  const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(searchTerm)}`;

  return NextResponse.json({ productInfo, markets, alibabaUrl, searchTerm });
}
