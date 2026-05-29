"use client";
import { useEffect, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";

interface MarketData {
  id: string; name: string; flag: string; currency: string; symbol: string;
  price: number; priceMin: number | null; priceMax: number | null;
  avg30Price: number | null; bsr: number | null; rating: number | null;
  reviews: number | null; monthlySales: number | null; monthlyRevenue: number | null;
  matchedTitle?: string; productUrl?: string; asin?: string;
}

interface ProductInfo {
  title: string; brand: string; image: string;
  category: string; asin: string; features: string[];
}

interface Data {
  productInfo: ProductInfo | null;
  markets: MarketData[];
  alibabaUrl: string;
  searchTerm?: string;
}

function ArrowLeft() {
  return <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="m15 18-6-6 6-6"/></svg>;
}
function ExternalLink() {
  return <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15,3 21,3 21,9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>;
}

function StatBox({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{ background: "var(--bg3)", borderRadius: 12, padding: "16px 20px", minWidth: 120 }}>
      <div style={{ fontSize: 11, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: color || "var(--text)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function MarketSkeleton() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
      {[...Array(6)].map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 160, borderRadius: 14 }} />
      ))}
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <div style={{ display: "flex", gap: 2 }}>
      {[1,2,3,4,5].map(i => (
        <svg key={i} width="11" height="11" viewBox="0 0 24 24" fill={i <= Math.round(rating) ? "#f59e0b" : "none"} stroke="#f59e0b" strokeWidth={2}>
          <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/>
        </svg>
      ))}
    </div>
  );
}

export default function ProductPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const asin = params.asin as string;
  const titleFromQuery = searchParams.get("title") || "";

  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!asin) return;
    setLoading(true);
    const titleParam = titleFromQuery ? `&title=${encodeURIComponent(titleFromQuery)}` : "";
    fetch(`/api/product?asin=${asin}${titleParam}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [asin]);

  const info = data?.productInfo;
  const markets = data?.markets || [];
  const title = info?.title || titleFromQuery;
  const cheapest = markets.length ? markets.reduce((a, b) => a.price < b.price ? a : b) : null;
  const mostExpensive = markets.length ? markets.reduce((a, b) => a.price > b.price ? a : b) : null;
  const avgPrice = markets.length ? Math.round(markets.reduce((s, m) => s + m.price, 0) / markets.length) : null;
  const totalReviews = markets.reduce((s, m) => s + (m.reviews || 0), 0);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <header style={{ borderBottom: "1px solid var(--border)", padding: "16px 40px", display: "flex", alignItems: "center", gap: 16, background: "rgba(5,5,16,0.9)", backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 100 }}>
        <button onClick={() => router.back()} className="btn btn-ghost" style={{ padding: "8px 14px" }}>
          <ArrowLeft /> Back
        </button>
        <div style={{ width: 1, height: 24, background: "var(--border)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg,#6366f1,#8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>🔍</div>
          <span style={{ fontWeight: 800, fontSize: 15 }}>Universal Product Search</span>
        </div>
        <div style={{ marginLeft: "auto", fontSize: 12, color: "var(--text3)", fontFamily: "monospace" }}>ASIN: {asin}</div>
      </header>

      <main style={{ maxWidth: 1200, margin: "0 auto", width: "100%", padding: "40px 24px 80px" }}>
        {/* Product Hero */}
        <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 32, marginBottom: 48, alignItems: "start" }} className="fade-up">
          {/* Image */}
          <div style={{ background: "white", borderRadius: 16, padding: 20, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 220 }}>
            {info?.image ? (
              <img src={info.image} alt={title} style={{ maxWidth: "100%", maxHeight: 180, objectFit: "contain" }} />
            ) : (
              <div className="skeleton" style={{ width: 160, height: 160 }} />
            )}
          </div>

          {/* Details */}
          <div>
            {info?.brand && (
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>{info.brand}</div>
            )}
            <h1 style={{ fontSize: "clamp(18px, 2.5vw, 26px)", fontWeight: 900, lineHeight: 1.3, marginBottom: 16 }}>
              {loading && !title ? <span className="skeleton" style={{ display: "block", height: 28, width: "70%" }} /> : title}
            </h1>

            {/* Summary Stats */}
            {!loading && markets.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
                <StatBox label="Cheapest" value={cheapest ? `${cheapest.symbol}${cheapest.price.toLocaleString()}` : "N/A"} sub={cheapest?.name} color="var(--success)" />
                <StatBox label="Most Expensive" value={mostExpensive ? `${mostExpensive.symbol}${mostExpensive.price.toLocaleString()}` : "N/A"} sub={mostExpensive?.name} color="var(--danger)" />
                <StatBox label="Avg Price (USD est.)" value={avgPrice ? `~${avgPrice}` : "N/A"} sub={`Across ${markets.length} markets`} />
                <StatBox label="Global Reviews" value={totalReviews > 0 ? totalReviews.toLocaleString() : "N/A"} sub="Combined" />
              </div>
            )}

            {/* Alibaba Button */}
            {data?.alibabaUrl && (
              <a href={data.alibabaUrl} target="_blank" rel="noopener noreferrer"
                className="btn btn-ghost"
                style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none", fontSize: 14, padding: "10px 20px" }}>
                <span style={{ fontSize: 16 }}>🏭</span> Search on Alibaba <ExternalLink />
              </a>
            )}
          </div>
        </div>

        {/* Section Title */}
        <div style={{ marginBottom: 24 }} className="fade-up-2">
          <h2 style={{ fontSize: 22, fontWeight: 900, marginBottom: 6 }}>
            🌍 Cross-Marketplace Analysis
          </h2>
          <p style={{ color: "var(--text2)", fontSize: 14 }}>
            Live price & analytics data for this product across all Amazon marketplaces worldwide
          </p>
        </div>

        {/* Market Cards Grid */}
        {loading ? <MarketSkeleton /> : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }} className="fade-up-3">
            {markets.length === 0 && (
              <div style={{ gridColumn: "1/-1", textAlign: "center", padding: "60px 0", color: "var(--text3)" }}>
                <div style={{ fontSize: 40, marginBottom: 16 }}>🌐</div>
                <p style={{ fontSize: 16, color: "var(--text2)", fontWeight: 600 }}>This product isn't listed on any Amazon marketplace yet</p>
              </div>
            )}
            {markets.map((m, i) => {
              const isCheapest = cheapest?.id === m.id;
              const isExpensive = mostExpensive?.id === m.id && markets.length > 1;
              return (
                <div key={m.id} className="card" style={{
                  padding: 20,
                  border: isCheapest ? "1px solid rgba(16,185,129,0.4)" : isExpensive ? "1px solid rgba(239,68,68,0.3)" : "1px solid var(--border)",
                  position: "relative",
                  animationDelay: `${i * 0.05}s`,
                }}>
                  {isCheapest && (
                    <div style={{ position: "absolute", top: -1, right: 16, background: "var(--success)", color: "white", fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: "0 0 8px 8px", textTransform: "uppercase" }}>
                      Cheapest
                    </div>
                  )}
                  {isExpensive && (
                    <div style={{ position: "absolute", top: -1, right: 16, background: "var(--danger)", color: "white", fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: "0 0 8px 8px", textTransform: "uppercase" }}>
                      Highest
                    </div>
                  )}

                  {/* Marketplace Header */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <span style={{ fontSize: 24 }}>{m.flag}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: "var(--text3)" }}>{m.currency}</div>
                    </div>
                    <a href={m.productUrl || `https://www.amazon.com/dp/${m.asin}`}
                      target="_blank" rel="noopener noreferrer"
                      style={{ flexShrink: 0, color: "var(--accent)", fontSize: 12, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
                      View <ExternalLink />
                    </a>
                  </div>
                  {/* Matched product title */}
                  {m.matchedTitle && (
                    <div style={{ fontSize: 11, color: "var(--text3)", marginBottom: 14, lineHeight: 1.4,
                      display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {m.matchedTitle}
                    </div>
                  )}

                  {/* Price */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 28, fontWeight: 900, color: isCheapest ? "var(--success)" : isExpensive ? "var(--danger)" : "var(--text)" }}>
                      {m.symbol}{m.price.toLocaleString()}
                    </div>
                    {m.priceMin && m.priceMax && (
                      <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 4 }}>
                        Range: {m.symbol}{m.priceMin.toLocaleString()} – {m.symbol}{m.priceMax.toLocaleString()}
                      </div>
                    )}
                    {m.avg30Price && (
                      <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>
                        30-day avg: {m.symbol}{m.avg30Price.toLocaleString()}
                      </div>
                    )}
                  </div>

                  {/* Stats Grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div style={{ background: "var(--bg3)", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 10, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>BSR</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text)" }}>{m.bsr ? `#${m.bsr.toLocaleString()}` : "N/A"}</div>
                    </div>
                    <div style={{ background: "var(--bg3)", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 10, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Est. Monthly Sales</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "var(--accent)" }}>{m.monthlySales ? `~${m.monthlySales}` : "N/A"}</div>
                    </div>
                    <div style={{ background: "var(--bg3)", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 10, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Reviews</div>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>{m.reviews ? m.reviews.toLocaleString() : "N/A"}</div>
                    </div>
                    <div style={{ background: "var(--bg3)", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 10, color: "var(--text3)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Rating</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                        {m.rating ? (
                          <>
                            <Stars rating={m.rating} />
                            <span style={{ fontSize: 13, fontWeight: 700 }}>{m.rating.toFixed(1)}</span>
                          </>
                        ) : <span style={{ fontSize: 16, fontWeight: 800, color: "var(--text3)" }}>N/A</span>}
                      </div>
                    </div>
                  </div>

                  {/* Monthly Revenue */}
                  {m.monthlyRevenue && (
                    <div style={{ marginTop: 12, padding: "10px 14px", background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.2)", borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: "var(--text2)", fontWeight: 600 }}>Est. Monthly Revenue</span>
                      <span style={{ fontWeight: 900, color: "var(--accent)", fontSize: 15 }}>{m.symbol}{m.monthlyRevenue.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Alibaba Section */}
        {!loading && data?.alibabaUrl && (
          <div style={{ marginTop: 48, background: "linear-gradient(135deg, rgba(255,108,11,0.08), rgba(255,140,0,0.04))", border: "1px solid rgba(255,108,11,0.2)", borderRadius: 20, padding: 32 }} className="fade-up">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 28 }}>🏭</span>
                  <h3 style={{ fontSize: 20, fontWeight: 900 }}>Source from Alibaba</h3>
                </div>
                <p style={{ color: "var(--text2)", fontSize: 14, maxWidth: 500 }}>
                  Find wholesale suppliers and manufacturers for this product on Alibaba. Compare manufacturer prices to calculate your profit margin.
                </p>
              </div>
              <a href={data.alibabaUrl} target="_blank" rel="noopener noreferrer"
                className="btn btn-primary" style={{ textDecoration: "none", fontSize: 15, padding: "13px 28px" }}>
                Search Alibaba Suppliers <ExternalLink />
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
