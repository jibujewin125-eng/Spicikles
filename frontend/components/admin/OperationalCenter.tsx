"use client";

import { useMemo, useState, useCallback } from "react";
import {
  Search,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  ChevronDown,
  Loader2,
  CheckCheck,
} from "lucide-react";
import { sanitize } from "@/lib/sanitize";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DashboardCard } from "./shared/DashboardCard";
import { EmptyState } from "@/components/ui/emptystate";
import { cn } from "@/components/ui/utils";
import { adminApi, type Trader } from "@/lib/admin";

type VerificationFilter = "all" | "pending" | "verified";

interface OperationalCenterProps {
  traders: Trader[];
  loading?: boolean;
  onVerified?: () => void;
  className?: string;
}

export function OperationalCenter({ traders, loading = false, onVerified, className }: OperationalCenterProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<VerificationFilter>("all");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [verifyingIds, setVerifyingIds] = useState<Set<string>>(new Set());
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const zones = useMemo(() => {
    const uniqueZones = [...new Set(traders.map((t) => t.zone).filter(Boolean))] as string[];
    return uniqueZones.sort();
  }, [traders]);

  const pendingCount = useMemo(
    () => traders.filter((t) => !t.verified).length,
    [traders]
  );

  const filteredTraders = useMemo(() => {
    let result = traders;

    if (statusFilter === "pending") {
      result = result.filter((t) => !t.verified);
    } else if (statusFilter === "verified") {
      result = result.filter((t) => t.verified);
    }

    if (zoneFilter !== "all") {
      result = result.filter((t) => t.zone === zoneFilter);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.store_name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
      );
    }

    return result;
  }, [traders, searchQuery, statusFilter, zoneFilter]);

  const handleVerify = useCallback(
    async (traderId: string) => {
      setVerifyingIds((prev) => new Set(prev).add(traderId));
      try {
        await adminApi.verifyTrader(traderId);
        setVerifiedIds((prev) => new Set(prev).add(traderId));
        setTimeout(() => {
          setVerifiedIds((prev) => {
            const next = new Set(prev);
            next.delete(traderId);
            return next;
          });
          onVerified?.();
        }, 1200);
      } catch {
        // Session/request errors are handled silently; polling will resync.
      } finally {
        setVerifyingIds((prev) => {
          const next = new Set(prev);
          next.delete(traderId);
          return next;
        });
      }
    },
    [onVerified]
  );

  const handleBulkVerify = useCallback(async () => {
    const ids = Array.from(selectedIds);
    await Promise.all(ids.map((id) => handleVerify(id)));
    setSelectedIds(new Set());
  }, [selectedIds, handleVerify]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <section id="verifications" className={cn("scroll-mt-24", className)} aria-label="Operational Center">
      <DashboardCard
        title="Pending Verifications"
        description={`${pendingCount} traders awaiting review`}
        action={
          <Badge variant="outline" className="text-[#d97706] border-[#d97706]/30 bg-[#d97706]/10">
            {pendingCount} pending
          </Badge>
        }
      >
        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--text-muted)]" />
            <input
              placeholder="Search by store name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 w-full text-xs rounded-md bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
              aria-label="Search traders by store name"
            />
          </div>

          <div className="flex gap-2">
            {/* Status filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as VerificationFilter)}
                className="h-8 pl-3 pr-7 text-xs rounded-md border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-primary)] appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                aria-label="Filter by verification status"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="verified">Verified</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--text-muted)] pointer-events-none" />
            </div>

            {/* Zone filter */}
            <div className="relative">
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="h-8 pl-3 pr-7 text-xs rounded-md border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-primary)] appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                aria-label="Filter by zone"
              >
                <option value="all">All Zones</option>
                {zones.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--text-muted)] pointer-events-none" />
            </div>

            {/* Bulk verify */}
            {selectedIds.size > 0 && (
              <Button
                size="sm"
                onClick={handleBulkVerify}
                className="h-8 text-xs bg-[#22c55e] hover:bg-[#22c55e]/90 text-white"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Verify ({selectedIds.size})
              </Button>
            )}
          </div>
        </div>

        {/* Traders list */}
        <div className="space-y-2 max-h-96 overflow-y-auto scrollbar-thin" role="list" aria-label="Trader verification queue">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 rounded-lg bg-[var(--bg-elevated)] skeleton-shimmer" />
            ))
          ) : filteredTraders.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-5 h-5 text-[var(--text-muted)]" />}
              title="No traders found"
              description="All traders are verified or no matches for your search criteria."
            />
          ) : (
            filteredTraders.map((trader) => (
              <TraderRow
                key={trader.id}
                trader={trader}
                isVerifying={verifyingIds.has(trader.id)}
                isVerified={verifiedIds.has(trader.id)}
                isSelected={selectedIds.has(trader.id)}
                onVerify={handleVerify}
                onToggleSelect={toggleSelect}
              />
            ))
          )}
        </div>
      </DashboardCard>
    </section>
  );
}

interface TraderRowProps {
  trader: Trader;
  isVerifying: boolean;
  isVerified: boolean;
  isSelected: boolean;
  onVerify: (id: string) => void;
  onToggleSelect: (id: string) => void;
}

function TraderRow({ trader, isVerifying, isVerified, isSelected, onVerify, onToggleSelect }: TraderRowProps) {
  const displayName = sanitize(trader.store_name) || "Unnamed Trader";

  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border transition-all duration-200",
        isSelected
          ? "border-[#22c55e]/30 bg-[#22c55e]/5"
          : "border-[var(--border-color)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]",
        isVerified && "border-[#22c55e]/40 bg-[#22c55e]/10"
      )}
      role="listitem"
    >
      {/* Checkbox */}
      <button
        onClick={() => onToggleSelect(trader.id)}
        className={cn(
          "w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors",
          isSelected
            ? "bg-[#22c55e] border-[#22c55e]"
            : "border-[var(--border-color)] bg-transparent hover:border-[#22c55e]"
        )}
        aria-label={`Select ${displayName}`}
        aria-pressed={isSelected}
      >
        {isSelected && <CheckCircle2 className="w-3 h-3 text-white" />}
      </button>

      {/* Store info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-primary)] truncate">
            {displayName}
          </span>
          {trader.verified ? (
            <Badge className="text-[10px] bg-[#22c55e]/10 text-[#22c55e] border-[#22c55e]/20 shrink-0">
              Verified
            </Badge>
          ) : (
            <Badge className="text-[10px] bg-[#d97706]/10 text-[#d97706] border-[#d97706]/20 shrink-0">
              Pending
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-3 mt-0.5 text-xs text-[var(--text-muted)]">
          {trader.zone && (
            <span className="flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {sanitize(trader.zone)}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {new Date(trader.created_at).toLocaleDateString("en-IN")}
          </span>
        </div>
      </div>

      {/* Action */}
      {!trader.verified && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onVerify(trader.id)}
          disabled={isVerifying || isVerified}
          className={cn(
            "h-7 text-xs shrink-0",
            isVerified
              ? "text-[#22c55e] bg-[#22c55e]/10"
              : "text-[#22c55e] hover:bg-[#22c55e]/10"
          )}
          aria-label={`Verify ${displayName}`}
        >
          {isVerifying ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isVerified ? (
            <CheckCircle2 className="w-3.5 h-3.5 success-check" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          {isVerified ? "Done" : "Verify"}
        </Button>
      )}
    </div>
  );
}
