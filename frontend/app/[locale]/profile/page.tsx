'use client';
import { useAuth } from "@/lib/auth";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { StoreInfo } from "@/components/profile/StoreInfo";
import { TransactionHistory } from "@/components/profile/TransactionHistory";
import { ExpressionHistory } from "@/components/profile/ExpressionHistory";
import { VerifiedTraders } from "@/components/profile/VerifiedTraders";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  tier: string;
  tokens_remaining: number;
  created_at: string;
  store?: {
    store_name: string;
    verified: boolean;
    address?: string | null;
    zone?: string | null;
    contact_phone?: string | null;
  } | null;
}

interface Transaction {
  id: string;
  commodity: string;
  qty_kg?: number;
  price_per_kg: number;
  total_revenue?: number;
  bid_price_per_kg?: number;
  trader_name?: string;
  sale_date?: string;
  active_until?: string;
  expression_count?: number;
  created_at: string;
}

interface Expression {
  id: string;
  trader_name?: string;
  store_name?: string;
  farmer_name?: string;
  farmer_email?: string;
  commodity: string;
  bid_price_per_kg: number;
  yield_qty_kg: number;
  status: string;
  created_at: string;
}

interface Trader {
  id: string;
  user_id: string;
  store_name: string;
  verified: boolean;
  zone: string | null;
  created_at: string;
}

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expressions, setExpressions] = useState<Expression[]>([]);
  const [verifiedTraders, setVerifiedTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      try {
        setLoading(true);
        const promises: Promise<any>[] = [
          api.get<UserProfile>("/users/profile"),
          api.get<Transaction[]>("/users/transactions"),
          api.get<Expression[]>("/users/expressions"),
        ];

        if (user.role === "admin") {
          promises.push(api.get<Trader[]>("/admin/traders?verified=true"));
        }

        const results = await Promise.all(promises);
        setProfile(results[0]);
        setTransactions(results[1]);
        setExpressions(results[2]);
        if (user.role === "admin") {
          setVerifiedTraders(results[3]);
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load profile");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-20 pb-8">
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-muted/30 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-20 pb-8">
        <div className="text-center py-12">
          <p className="text-muted-foreground">{error || "Profile not found"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-20 pb-8">
      <div className="space-y-6 stagger-in">
        <ProfileHeader
          name={profile.name}
          email={profile.email}
          role={profile.role}
          tier={profile.tier}
          created_at={profile.created_at}
        />

        {profile.role === "trader" && profile.store && (
          <StoreInfo
            store_name={profile.store.store_name}
            verified={profile.store.verified}
            address={profile.store.address}
            zone={profile.store.zone}
            contact_phone={profile.store.contact_phone}
          />
        )}

        <TransactionHistory transactions={transactions} role={profile.role} />

        {profile.role !== "admin" && (
          <ExpressionHistory expressions={expressions} role={profile.role} />
        )}

        {profile.role === "admin" && (
          <VerifiedTraders traders={verifiedTraders} />
        )}
      </div>
    </div>
  );
}
