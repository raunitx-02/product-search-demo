"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

const SUGGESTIONS = [
  "65w charger", "wireless earbuds", "laptop stand", "protein powder",
  "mechanical keyboard", "webcam", "desk lamp", "phone case", "yoga mat", "water bottle"
];

interface Product {
  asin: string;
  title: string;
  brand: string;
  image: string;
  price: number | null;
  priceMin: number | null;
  priceMax: number | null;
  bsr: number | null;
  rating: number | null;
  reviews: number | null;
  category: string;
}

function SearchIcon() {
  return (
    <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill={filled ? "#f59e0b" : "none"} stroke="#f59e0b" strokeWidth={2}>
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/>
    </svg>
  );
}

function ProductSkeleton() {
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="skeleton" style={{ height: 200, borderRadius: "16px 16px 0 0" }} />
      <div style={{ padding: 16 }}>
        <div className="skeleton" style={{ height: 14, width: "80%", marginBottom: 8 }} />
        <div className="skeleton" style={{ height: 12, width: "50%", marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 20, width: "40%" }} />
      </div>
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <div style={{ display: "flex", gap: 2 }}>
      {[1,2,3,4,5].map(i => <StarIcon key={i} filled={i <= Math.round(rating)} />)}
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestRef = useRef<HTMLDivElement>(null);

  // Debounce query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Live suggestions from query
  useEffect(() => {
    if (debouncedQuery.length < 2) { setSuggestions([]); return; }
    const filtered = SUGGESTIONS.filter(s => s.includes(debouncedQuery.toLowerCase()));
    const extra = debouncedQuery ? [debouncedQuery] : [];
    setSuggestions([...new Set([...extra, ...filtered])].slice(0, 6));
    setShowSuggestions(true);
  }, [debouncedQuery]);

  // Click outside closes suggestions
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!suggestRef.current?.contains(e.target as Node) && !inputRef.current?.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const doSearch = useCallback(async (term: string) => {
    if (!term.trim()) return;
    setQuery(term);
    setShowSuggestions(false);
    setLoading(true);
    setSearched(true);
    setProducts([]);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
      const data = await res.json();
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSearch(query);
  };

  const fmt = (n: number | null) => n ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "N/A";
  const fmtUSD = (n: number | null) => n ? `$${(n / 100).toFixed(0)}` : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <header style={{ borderBottom: "1px solid var(--border)", padding: "18px 40px", display: "flex", alignItems: "center", gap: 16, backdropFilter: "blur(12px)", background: "rgba(5,5,16,0.8)", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginRight: "auto" }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(135deg,#6366f1,#8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>🔍</div>
          <span style={{ fontWeight: 900, fontSize: 18, letterSpacing: "-0.02em" }}>Universal Product Search</span>
          <span className="badge" style={{ background: "rgba(99,102,241,0.15)", color: "#6366f1", marginLeft: 4 }}>DEMO</span>
        </div>
        <span style={{ fontSize: 13, color: "var(--text3)" }}>Powered by Keepa × Amazon Intelligence</span>
      </header>

      <main style={{ flex: 1, maxWidth: 1200, margin: "0 auto", width: "100%", padding: "60px 24px 80px" }}>
        {/* Hero Search */}
        <div style={{ textAlign: "center", marginBottom: searched ? 48 : 80 }} className="fade-up">
          {!searched && (
            <>
              <div className="badge" style={{ background: "rgba(99,102,241,0.12)", color: "#818cf8", marginBottom: 20 }}>
                🌍 Cross-Marketplace Product Intelligence
              </div>
              <h1 style={{ fontSize: "clamp(32px, 5vw, 60px)", fontWeight: 900, letterSpacing: "-0.04em", marginBottom: 16, lineHeight: 1.1 }}>
                Search Any Product,<br />
                <span style={{ background: "linear-gradient(135deg,#6366f1,#a78bfa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                  Compare Every Market.
                </span>
              </h1>
              <p style={{ fontSize: 18, color: "var(--text2)", marginBottom: 48, maxWidth: 540, margin: "0 auto 48px" }}>
                Search any product and instantly see prices, analytics, and BSR across all Amazon marketplaces worldwide.
              </p>
            </>
          )}

          {/* Search Bar */}
          <div style={{ position: "relative", maxWidth: 680, margin: "0 auto" }}>
            <form onSubmit={handleSubmit}>
              <div className="glow-border" style={{ borderRadius: 18, padding: 3 }}>
                <div style={{ display: "flex", alignItems: "center", background: "var(--bg2)", borderRadius: 15, overflow: "hidden" }}>
                  <div style={{ padding: "0 18px", color: "var(--text3)" }}><SearchIcon /></div>
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={e => { setQuery(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => query.length >= 2 && setShowSuggestions(true)}
                    placeholder="Search any product... e.g. 65w charger, wireless earbuds"
                    style={{ flex: 1, background: "transparent", border: "none", outline: "none", fontSize: 16, color: "var(--text)", padding: "18px 0", fontFamily: "Inter, sans-serif" }}
                    autoComplete="off"
                  />
                  <button type="submit" className="btn btn-primary" style={{ margin: 6, borderRadius: 11, padding: "12px 24px", fontSize: 15 }}>
                    Search
                  </button>
                </div>
              </div>
            </form>

            {/* Autocomplete Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div ref={suggestRef} style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, right: 0, background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden", zIndex: 200, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
                {suggestions.map((s, i) => (
                  <button key={i} onClick={() => doSearch(s)}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "13px 18px", background: "transparent", border: "none", color: "var(--text)", fontSize: 14, cursor: "pointer", textAlign: "left", transition: "background 0.15s", borderBottom: i < suggestions.length - 1 ? "1px solid var(--border)" : "none" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--bg3)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                  >
                    <span style={{ color: "var(--text3)" }}><SearchIcon /></span>
                    <span>{s}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Popular Searches */}
          {!searched && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 28 }}>
              {["65w charger","wireless earbuds","laptop stand","yoga mat","protein powder"].map(s => (
                <button key={s} onClick={() => doSearch(s)} className="btn btn-ghost" style={{ fontSize: 13, padding: "8px 16px", borderRadius: 50 }}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        {loading && (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28, color: "var(--text2)" }}>
              <div style={{ width: 18, height: 18, border: "2px solid var(--accent)", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
              Searching across Amazon databases...
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 20 }}>
              {[...Array(8)].map((_, i) => <ProductSkeleton key={i} />)}
            </div>
          </div>
        )}

        {!loading && searched && products.length === 0 && (
          <div style={{ textAlign: "center", padding: "80px 0", color: "var(--text3)" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🔎</div>
            <p style={{ fontSize: 18, fontWeight: 600, color: "var(--text2)", marginBottom: 8 }}>No products found</p>
            <p>Try a different search term</p>
          </div>
        )}

        {!loading && products.length > 0 && (
          <div className="fade-up">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
              <div>
                <h2 style={{ fontSize: 22, fontWeight: 800 }}>Results for "{query}"</h2>
                <p style={{ color: "var(--text2)", fontSize: 14, marginTop: 4 }}>{products.length} products found — click any product to see full cross-marketplace analysis</p>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 20 }}>
              {products.map((p, i) => (
                <div key={p.asin} className="card fade-up" style={{ cursor: "pointer", overflow: "hidden", animationDelay: `${i * 0.04}s` }}
                  onClick={() => router.push(`/product/${p.asin}?title=${encodeURIComponent(p.title)}`)}>
                  {/* Image */}
                  <div style={{ height: 180, background: "white", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
                    {p.image ? (
                      <img src={p.image} alt={p.title} style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
                    ) : (
                      <div style={{ color: "#ccc", fontSize: 40 }}>📦</div>
                    )}
                  </div>

                  {/* Info */}
                  <div style={{ padding: 14 }}>
                    <p style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.04em" }}>{p.brand || "Unknown Brand"}</p>
                    <p style={{ fontSize: 13, color: "var(--text)", fontWeight: 600, lineHeight: 1.4, marginBottom: 10, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.title}</p>

                    {/* Price Range */}
                    <div style={{ marginBottom: 10 }}>
                      {p.price ? (
                        <div style={{ fontSize: 16, fontWeight: 900, color: "var(--text)" }}>
                          {fmt(p.price)}
                        </div>
                      ) : (
                        <div style={{ fontSize: 13, color: "var(--text3)" }}>Price N/A</div>
                      )}
                      {p.priceMin && p.priceMax && p.priceMin !== p.priceMax && (
                        <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 2 }}>
                          Range: {fmt(p.priceMin)} – {fmt(p.priceMax)}
                        </div>
                      )}
                    </div>

                    {/* Rating */}
                    {p.rating && (
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                        <Stars rating={p.rating} />
                        <span style={{ fontSize: 11, color: "var(--text2)" }}>{p.rating.toFixed(1)}</span>
                        {p.reviews && <span style={{ fontSize: 11, color: "var(--text3)" }}>({p.reviews.toLocaleString()})</span>}
                      </div>
                    )}

                    {p.bsr && (
                      <div style={{ fontSize: 11, color: "var(--text3)" }}>
                        BSR #{p.bsr.toLocaleString()}
                      </div>
                    )}

                    <div style={{ marginTop: 12, padding: "8px 0 0", borderTop: "1px solid var(--border)", fontSize: 12, color: "var(--accent)", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                      View Cross-Market Analysis →
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer style={{ borderTop: "1px solid var(--border)", padding: "24px 40px", textAlign: "center", color: "var(--text3)", fontSize: 13 }}>
        Universal Product Search Demo · Powered by Keepa API · Built with RetailStacker Intelligence
      </footer>
    </div>
  );
}
