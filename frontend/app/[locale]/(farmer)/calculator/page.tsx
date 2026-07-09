"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { Calculator, MapPin, Target, TrendingUp, AlertCircle, RefreshCw, Star, DollarSign } from "lucide-react";
import { useLocale } from "next-intl";
import Link from "next/link";
import { useGeolocation } from "@/lib/useGeolocation";

export default function CalculatorPage() {
  const { useToken, tokens, user, loading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const geo = useGeolocation();

  const [result, setResult] = useState<any>(null);
  const [calculating, setCalculating] = useState(false);
  const [commodity, setCommodity] = useState("cardamom");
  const [quantity, setQuantity] = useState("");
  const [location, setLocation] = useState("");
  const [sellWindow, setSellWindow] = useState("today");
  const [calcError, setCalcError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") {
      router.replace("/");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "farmer") return null;

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalcError("");

    if (!quantity || parseInt(quantity) <= 0 || isNaN(parseInt(quantity))) {
      setCalcError("Please enter a valid quantity (kg)");
      return;
    }
    if (!location.trim()) {
      setCalcError("Please enter your location");
      return;
    }

    if (!useToken()) return;
    setCalculating(true);
    const body = {
      commodity,
      yield_qty_kg: parseFloat(quantity),
      latitude: parseFloat(geo.lat),
      longitude: parseFloat(geo.lng),
      sell_window: sellWindow,
    };
    try {
      const res = await fetch("/api/profit/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        setResult(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setCalcError(err.detail?.detail || err.detail || "Calculation failed");
      }
    } catch { setCalcError("Network error"); }
    setCalculating(false);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="text-center mb-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/30">
          <Calculator className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-3xl font-extrabold text-foreground mb-2">Profit Optimizer</h1>
        <p className="text-muted-foreground max-w-xl mx-auto text-sm">Calculate your exact net profit factoring in live bids, transportation costs, and predictive price trends.</p>
      </div>

      <div className="flex items-center justify-center gap-2 mb-6">
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 text-amber-400 text-sm font-semibold border border-amber-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          {tokens} tokens remaining
        </span>
      </div>

      <div className="bg-card rounded-3xl border border-border shadow-xl overflow-hidden mb-8">
        <form onSubmit={handleCalculate} className="p-6 md:p-8 grid md:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">Commodity</label>
              <select value={commodity} onChange={e => setCommodity(e.target.value)} className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:outline-none text-foreground">
                <option value="cardamom">Cardamom</option>
                <option value="black_pepper">Black Pepper</option>
                <option value="nutmeg">Nutmeg</option>
                <option value="turmeric">Turmeric</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">Quantity (kg)</label>
              <input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} min="1" placeholder="e.g. 100" className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:outline-none text-foreground" />
            </div>
          </div>
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2 flex items-center">
                <MapPin className="w-4 h-4 mr-1 text-muted-foreground" /> Location
              </label>
              <div className="flex gap-2">
                <input type="text" value={location} onChange={e => setLocation(e.target.value)} placeholder="Your location" className="flex-1 px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:outline-none text-foreground" />
                <button type="button" className="px-4 py-3 bg-muted/50 text-muted-foreground rounded-xl hover:text-foreground transition-colors"><Target className="w-5 h-5" /></button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-2">Sell Window</label>
              <select value={sellWindow} onChange={e => setSellWindow(e.target.value)} className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:outline-none text-foreground">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>
          </div>
          <div className="md:col-span-2 pt-4 border-t border-border">
            {calcError && (
              <div className="mb-4 bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {calcError}
              </div>
            )}
            <button
              type="submit"
              disabled={calculating}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 transition-all flex items-center justify-center disabled:opacity-70 text-base"
            >
              {calculating ? (
                <><RefreshCw className="w-5 h-5 mr-2 animate-spin" /> Calculating...</>
              ) : (
                <><Star className="w-5 h-5 mr-2" /> Calculate Best Price</>
              )}
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="space-y-6 animate-in">
          <div className={`bg-card rounded-2xl p-6 border ${result.recommendation === 'HOLD' ? 'border-blue-500/30' : 'border-green-500/30'}`}>
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 ${result.recommendation === 'HOLD' ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400'}`}>
                  {result.recommendation === 'HOLD' ? <AlertCircle className="w-7 h-7" /> : <TrendingUp className="w-7 h-7" />}
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1">Recommendation</div>
                  <h2 className={`text-3xl font-black mb-1 ${result.recommendation === 'HOLD' ? 'text-blue-400' : 'text-green-400'}`}>{result.recommendation}</h2>
                  <p className="text-muted-foreground text-sm">{result.reason}</p>
                </div>
              </div>
              <div className="bg-muted/30 rounded-xl p-4 text-center md:text-right min-w-[200px]">
                <div className="text-xs text-muted-foreground font-semibold mb-1">Projected Net Next Week</div>
                <div className="text-2xl font-black text-foreground gradient-text">{result.netProfitLater}</div>
                <div className="text-xs text-green-400 font-bold mt-1">vs {result.netProfitNow} now</div>
              </div>
            </div>
          </div>

          <h3 className="font-bold text-foreground mb-4 px-2 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-primary" /> Top Bids (Factoring Transport)
          </h3>
          <div className="space-y-4">
            {result.topTraders.map((t: any, i: number) => (
              <div key={`${t.name}-${i}`} className="bg-card rounded-2xl p-5 border border-border flex flex-col md:flex-row justify-between items-center">
                <div className="flex items-center w-full md:w-auto mb-4 md:mb-0">
                  <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-extrabold mr-4 text-sm shadow-sm">
                    #{i+1}
                  </div>
                  <div>
                    <h4 className="font-bold text-foreground">{t.name}</h4>
                    <div className="text-xs text-muted-foreground flex items-center"><MapPin className="w-3 h-3 mr-1" /> {t.dist}</div>
                  </div>
                </div>
                <div className="flex gap-6 w-full md:w-auto overflow-x-auto scrollbar-hide">
                  <div className="text-center">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">Bid</div>
                    <div className="font-bold text-foreground">{t.bid}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">Transport</div>
                    <div className="font-bold text-red-400">-{t.transport}</div>
                  </div>
                  <div className="text-center bg-primary/10 px-4 rounded-lg">
                    <div className="text-[10px] uppercase font-bold text-primary pt-1">Net Yield</div>
                    <div className="font-black text-primary pb-1">{t.net}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
