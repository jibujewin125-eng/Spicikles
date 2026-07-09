"use client";
import { useTranslations } from "next-intl";
import { useAuth } from "@/lib/auth";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/emptystate";
import { CreateBidModal } from "@/components/dashboard/CreateBidModal";
import { Plus, Eye, Edit2, Power, Trash2, Users as UsersIcon } from "lucide-react";

export default function TraderBidsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [bids, setBids] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "trader") {
      router.replace("/");
      return;
    }
    fetchBids();
  }, [loading, user, router]);

  const fetchBids = () => {
    fetch("/api/traders/bids/mine", {
      credentials: "include",
    })
      .then(r => r.json())
      .then(d => setBids(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  const activeBids = bids.filter((b: any) => b.active_until && new Date(b.active_until) > new Date());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="flex justify-between items-center mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary live-pulse" />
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
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted/30 border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                  <th className="px-6 py-4 font-semibold">Commodity & Need</th>
                  <th className="px-6 py-4 font-semibold">Bid Price</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold">Expressions</th>
                  <th className="px-6 py-4 font-semibold">Valid Until</th>
                  <th className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bids.map((bid: any) => {
                  const isActive = bid.active_until && new Date(bid.active_until) > new Date();
                  return (
                    <tr key={bid.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-foreground">{bid.commodity || "Spice"}</div>
                        {bid.yield_qty_kg && <div className="text-xs text-muted-foreground mt-0.5">Need: {bid.yield_qty_kg} kg</div>}
                      </td>
                      <td className="px-6 py-4 font-black text-foreground">₹{bid.bid_price_per_kg}/kg</td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                          isActive ? 'bg-primary/10 text-primary' : 'bg-muted/50 text-muted-foreground'
                        }`}>
                          {isActive && <span className="w-1.5 h-1.5 rounded-full bg-primary mr-1.5 live-pulse" />}
                          {isActive ? "Active" : "Expired"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="inline-flex items-center justify-center bg-primary/10 text-primary font-bold px-3 py-1 rounded-lg text-sm">
                          {bid.expression_count || 0} <UsersIcon className="w-3 h-3 ml-1.5 text-primary" />
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {bid.active_until ? new Date(bid.active_until).toLocaleDateString('en-IN') : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button className="p-2 text-muted-foreground hover:text-primary bg-muted/30 hover:bg-primary/10 rounded-lg transition-all" title="View">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button className="p-2 text-muted-foreground hover:text-foreground bg-muted/30 hover:bg-muted/50 rounded-lg transition-all" title="Edit">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {isActive ? (
                            <button className="p-2 text-muted-foreground hover:text-amber-400 bg-muted/30 hover:bg-amber-500/10 rounded-lg transition-all" title="Deactivate">
                              <Power className="w-4 h-4" />
                            </button>
                          ) : (
                            <button className="p-2 text-muted-foreground hover:text-destructive bg-muted/30 hover:bg-destructive/10 rounded-lg transition-all" title="Delete">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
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
      />
    </div>
  );
}
