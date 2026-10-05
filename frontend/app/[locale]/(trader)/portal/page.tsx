"use client";
import { useEffect } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useAuth } from "@/lib/auth";
import { TraderDashboard } from "@/components/dashboard/TraderDashboard";

export default function PortalPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "trader") {
      router.replace("/");
      return;
    }
  }, [loading, user, router]);

  if (loading || !user || user.role !== "trader") return null;

  return <TraderDashboard />;
}
