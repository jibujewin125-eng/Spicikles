"use client";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { useCallback, useEffect, useState } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/emptystate";
import { CreateBidModal } from "@/components/dashboard/CreateBidModal";
import { CloseDealButton } from "@/components/dashboard/CloseDealButton";
import { StatusPill } from "@/components/ui/StatusPill";
import { checkBidConversation } from "@/lib/chat";
import { safeDateFormat } from "@/lib/utils";
import { Plus, Eye, Edit2, Power, Trash2, Users as UsersIcon, MessageCircle, MessageSquare } from "lucide-react";
import { toast } from "sonner";

interface Expression {
  id: string;
  farmer_name?: string;
  farmer_id?: string;
  trader_bid_id?: string;
  /** The listing's PUBLIC reference — the only bid id a listing exposes. */
  bid_public_id?: string;
  status?: string;
  yield_qty_kg?: number;
}

interface Bid {
  /**
   * A listing exposes only its public reference (F-32): the internal UUID
   * never leaves the server. Every request below therefore addresses the bid
   * by `public_id` — addressing it by `id` produced `/bids/undefined` and a
   * 404 on every action.
   */
  public_id: string;
  commodity?: string;
  bid_price_per_kg?: number;
  yield_qty_kg?: number;
  active_until?: string;
  created_at?: string;
  image_url?: string;
  expression_count?: number;
  /** When the deal behind this bid was closed. A closed bid is off the marketplace. */
  closed_at?: string | null;
}

export default function TraderBidsPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();
  const locale = useLocale();
  const [bids, setBids] = useState<Bid[]>([]);
  const [expressionsByBid, setExpressionsByBid] = useState<Record<string, Expression[]>>({});
  const [showCreate, setShowCreate] = useState(false);

  // Declared before the effect that calls them: the old ordering left the
  // effect closing over these consts before their declaration, which the
  // hooks linter flags as a time-of-death hazard.
  const fetchBids = useCallback(() => {
    fetch("/api/traders/bids/mine", {
      credentials: "include",
    })
      .then(r => r.json())
      .then(d => setBids(Array.isArray(d) ? d : []))
      .catch((err) => console.error("[TraderBidsPage] Failed to load bids:", err));
  }, []);

  const fetchExpressions = useCallback(() => {
    fetch("/api/traders/bids/incoming", { credentials: "include" })
      .then(r => r.json())
      .then((list: any) => {
        const arr = Array.isArray(list) ? list : list?.value || [];
        const grouped: Record<string, Expression[]> = {};
        for (const e of arr) {
          // Expressions carry the bid's PUBLIC reference, because a listing
          // response exposes only that. Grouping on the internal UUID could
          // never match a listing, so the per-bid list stayed empty and the
          // trader never saw who had expressed interest.
          const bidKey = e.bid_public_id;
          if (!bidKey) continue;
          if (!grouped[bidKey]) grouped[bidKey] = [];
          grouped[bidKey].push(e);
        }
        setExpressionsByBid(grouped);
      })
      .catch((err) => console.error("[TraderBidsPage] Failed to load expressions:", err));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "trader") {
      router.replace("/");
      return;
    }
    fetchBids();
    fetchExpressions();
  }, [loading, user, router, fetchBids, fetchExpressions]);

  const openBidConversation = async (bidId: string) => {
    try {
      const res = await checkBidConversation(bidId);
      if (res.expression_id) {
        router.push(`/${locale}/messages/inbox/${res.expression_id}`);
      } else {
        // No farmer has expressed interest in this bid yet, so there is no
        // conversation to open. Say so instead of dropping the trader into an
        // inbox that looks empty and unexplained.
        toast.info("No conversation yet — a farmer has to express interest in this bid first.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Couldn't open the conversation");
    }
  };

  const handleDeactivate = async (bidId: string) => {
    try {
      const res = await fetch(`/api/traders/bids/${bidId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ active_until: new Date().toISOString() }),
      });
      if (res.ok) {
        fetchBids();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.detail?.detail || data.detail || "Failed to deactivate bid");
      }
    } catch {
      toast.error("Network error. Please try again.");
    }
  };

  const handleDelete = async (bidId: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/traders/bids/${bidId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setBids(prev => prev.filter(b => b.public_id !== bidId));
        setExpressionsByBid(prev => {
          const next = { ...prev };
          delete next[bidId];
          return next;
        });
        setDeletingBid(null);
        toast.success("Bid deleted");
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.detail?.detail || data.detail || "Failed to delete bid");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const [viewingBid, setViewingBid] = useState<Bid | null>(null);
  const [editingBid, setEditingBid] = useState<Bid | null>(null);
  const [deletingBid, setDeletingBid] = useState<Bid | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editPrice, setEditPrice] = useState("");
  const [editCommodity, setEditCommodity] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const activeBids = bids.filter((b: Bid) => b.active_until && new Date(b.active_until) > new Date());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Bids</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">Bid Management</h1>
          <p className="text-muted-foreground mt-1 text-sm">Create and manage your buying bids</p>
        </div>
        <Button size="lg" onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4 mr-1.5" /> New Bid
        </Button>
      </div>

      {bids.length > 0 ? (
        <Card className="overflow-hidden border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead>
                <tr className="bg-muted/30 border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                  <th className="px-3 sm:px-6 py-3 sm:py-4 font-semibold whitespace-nowrap">Commodity</th>
                  <th className="px-3 sm:px-6 py-3 sm:py-4 font-semibold whitespace-nowrap">Bid Price</th>
                  <th className="px-3 sm:px-6 py-3 sm:py-4 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-3 sm:px-6 py-3 sm:py-4 font-semibold whitespace-nowrap">Expressions</th>
                  <th className="hidden sm:table-cell px-3 sm:px-6 py-3 sm:py-4 font-semibold whitespace-nowrap">Valid Until</th>
                  <th className="px-3 sm:px-6 py-3 sm:py-4 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bids.map((bid: Bid) => {
                  const isActive = bid.active_until && new Date(bid.active_until) > new Date();
                  const isClosed = Boolean(bid.closed_at);
                  const expressions = expressionsByBid[bid.public_id] || [];
                  return (
                    <tr key={bid.public_id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-3 sm:px-6 py-3 sm:py-4">
                        <div className="font-semibold text-foreground truncate max-w-[140px]">{bid.commodity ? bid.commodity.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "Spice"}</div>
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 font-bold text-foreground whitespace-nowrap">₹{bid.bid_price_per_kg}/kg</td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <StatusPill
                          dot={!!isActive && !isClosed}
                          className={isClosed ? 'bg-primary/10 text-primary' : isActive ? 'bg-primary/10 text-primary' : 'bg-muted/50 text-muted-foreground'}
                        >
                          {isClosed ? "Closed" : isActive ? "Active" : "Expired"}
                        </StatusPill>
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4">
                        <div className="inline-flex items-center justify-center bg-primary/10 text-primary font-bold px-3 py-1 rounded-lg text-sm whitespace-nowrap">
                          {expressions.length || bid.expression_count || 0} <UsersIcon className="w-3 h-3 ml-1.5 text-primary" />
                        </div>
                        {expressions.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {expressions.map((e: Expression) => (
                              <div
                                key={e.id}
                                className="w-full flex items-center justify-between gap-2 text-left px-2.5 py-1.5 rounded-lg bg-muted/30 hover:bg-primary/10 border border-border hover:border-primary/40 transition-all"
                              >
                                <button
                                  onClick={() => router.push(`/${locale}/messages/inbox/${e.id}`)}
                                  className="text-xs font-medium text-foreground truncate text-left hover:text-primary transition-colors"
                                  title={`Open the conversation with ${e.farmer_name || "this farmer"}`}
                                >
                                  {e.farmer_name || "Farmer"}
                                </button>
                                <div className="flex items-center gap-2 shrink-0">
                                  {e.status && e.status !== "pending" && (
                                    <span className="text-[10px] font-bold capitalize text-muted-foreground">
                                      {e.status}
                                    </span>
                                  )}
                                  <button
                                    onClick={() => router.push(`/${locale}/messages/inbox/${e.id}`)}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:text-brand-700 transition-colors"
                                  >
                                    <MessageSquare className="w-3 h-3" /> Reply
                                  </button>
                                  {!isClosed && e.status !== "transacted" && e.status !== "declined" && (
                                    <CloseDealButton
                                      bidPublicId={bid.public_id}
                                      expressionId={e.id}
                                      farmerName={e.farmer_name || "this farmer"}
                                      onClosed={() => {
                                        fetchBids();
                                        fetchExpressions();
                                      }}
                                    />
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="hidden sm:table-cell px-3 sm:px-6 py-3 sm:py-4 text-sm text-muted-foreground whitespace-nowrap">
                        {safeDateFormat(bid.active_until, 'en-IN')}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => setViewingBid(bid)}
                            className="p-2 text-muted-foreground hover:text-primary bg-muted/30 hover:bg-primary/10 rounded-lg transition-all"
                            title="View"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openBidConversation(bid.public_id)}
                            className="p-2 text-muted-foreground hover:text-amber-500 bg-muted/30 hover:bg-amber-500/10 rounded-lg transition-all"
                            title="Message"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { setEditingBid(bid); setEditPrice(String(bid.bid_price_per_kg || "")); setEditCommodity(bid.commodity || ""); }}
                            disabled={isClosed}
                            className="p-2 text-muted-foreground hover:text-foreground bg-muted/30 hover:bg-muted/50 rounded-lg transition-all disabled:opacity-40 disabled:hover:bg-muted/30 disabled:hover:text-muted-foreground"
                            title={isClosed ? "A closed deal cannot be edited" : "Edit"}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {isActive && !isClosed && (
                            <button
                              onClick={() => handleDeactivate(bid.public_id)}
                              className="p-2 text-muted-foreground hover:text-amber-400 bg-muted/30 hover:bg-amber-500/10 rounded-lg transition-all"
                              title="Deactivate"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setDeletingBid(bid)}
                            className="p-2 text-muted-foreground hover:text-destructive bg-muted/30 hover:bg-destructive/10 rounded-lg transition-all"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="p-12 border-border bg-card">
          <EmptyState
            title="No bids yet"
            description="Create your first buying bid to start connecting with farmers"
            action={<Button size="lg" onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-1.5" /> Create Your First Bid</Button>}
          />
        </Card>
      )}
      <CreateBidModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={(bid) => setBids(prev => [bid, ...prev])}
        onWarning={(message) => toast.warning(message)}
      />

      {viewingBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setViewingBid(null)}>
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground">Bid Details</h2>
              <button onClick={() => setViewingBid(null)} className="text-muted-foreground hover:text-foreground text-xl leading-none">&times;</button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Commodity</span><span className="font-semibold text-foreground capitalize">{(viewingBid.commodity || "").replace(/_/g, " ")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Price</span><span className="font-semibold text-foreground">₹{viewingBid.bid_price_per_kg}/kg</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className="font-semibold text-foreground">{viewingBid.closed_at ? "Closed" : viewingBid.active_until && new Date(viewingBid.active_until) > new Date() ? "Active" : "Expired"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Valid Until</span><span className="font-semibold text-foreground">{safeDateFormat(viewingBid.active_until, "en-IN")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Expressions</span><span className="font-semibold text-foreground">{viewingBid.expression_count || 0}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Created</span><span className="font-semibold text-foreground">{safeDateFormat(viewingBid.created_at, "en-IN")}</span></div>
            </div>
          </div>
        </div>
      )}

      {editingBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setEditingBid(null)}>
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground">Edit Bid</h2>
              <button onClick={() => setEditingBid(null)} className="text-muted-foreground hover:text-foreground text-xl leading-none">&times;</button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              setEditSaving(true);
              try {
                const res = await fetch(`/api/traders/bids/${editingBid.public_id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
                  body: JSON.stringify({
                    commodity: editCommodity || undefined,
                    bid_price_per_kg: parseFloat(editPrice) || undefined,
                  }),
                });
                if (res.ok) { fetchBids(); setEditingBid(null); }
                else { const data = await res.json().catch(() => ({})); toast.error(data.detail?.detail || data.detail || "Failed to update bid"); }
              } catch { toast.error("Network error. Please try again."); } finally { setEditSaving(false); }
            }} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5">Commodity</label>
                <select value={editCommodity} onChange={e => setEditCommodity(e.target.value)} className="w-full px-3 py-2.5 bg-muted/30 border border-border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-primary/30 focus:outline-none">
                  <option value="cardamom">Cardamom</option>
                  <option value="black_pepper">Black Pepper</option>
                  <option value="nutmeg">Nutmeg</option>
                  <option value="turmeric">Turmeric</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5">Price (₹/kg)</label>
                <input type="number" step="0.01" min="1" value={editPrice} onChange={e => setEditPrice(e.target.value)} className="w-full px-3 py-2.5 bg-muted/30 border border-border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-primary/30 focus:outline-none" />
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setEditingBid(null)}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={editSaving}>Save</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingBid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDeletingBid(null)}>
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground">Delete Bid?</h2>
              <button onClick={() => setDeletingBid(null)} className="text-muted-foreground hover:text-foreground text-xl leading-none">&times;</button>
            </div>
            <p className="text-sm text-muted-foreground mb-2">
              This will permanently delete your <span className="font-semibold text-foreground capitalize">{(deletingBid.commodity || "spice").replace(/_/g, " ")}</span> bid.
            </p>
            <p className="text-sm text-muted-foreground mb-6">
              Any expressions and chat history attached to it will also be removed. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setDeletingBid(null)}>Cancel</Button>
              <Button type="button" variant="destructive" className="flex-1" loading={deleting} onClick={() => handleDelete(deletingBid.public_id)}>Delete</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
