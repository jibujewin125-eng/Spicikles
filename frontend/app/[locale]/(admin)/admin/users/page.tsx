"use client";

/**
 * Account directory.
 *
 * Filters, sort and page live in the URL, so a view is a link and the browser's
 * back button walks back through an investigation. Search is debounced and runs
 * on the server against name and email — the browser never receives the full
 * account table in order to filter it.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, UserRound } from "lucide-react";

import { adminApi, type AdminRole, type AdminUser, type UserRole } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatusPill,
  formatDate,
  formatRelative,
} from "@/components/admin/primitives";

const ROLE_OPTIONS = [
  { value: "farmer", label: "Farmers" },
  { value: "trader", label: "Traders" },
  { value: "admin", label: "Administrators" },
];

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
];

const ADMIN_ROLE_OPTIONS = [
  { value: "super_admin", label: "Super administrator" },
  { value: "admin", label: "Administrator" },
  { value: "verification_officer", label: "Verification officer" },
  { value: "marketplace_ops", label: "Marketplace operator" },
  { value: "support_officer", label: "Support officer" },
  { value: "analyst", label: "Analyst" },
];

const PAGE_SIZE = 25;

export default function AdminUsersPage() {
  const router = useRouter();
  const query = useQueryState();

  const search = query.get("search");
  const role = query.get("role") as UserRole | "";
  const status = query.get("status") as "" | "active" | "suspended" | "deactivated";
  const adminRole = query.get("admin_role");
  const registeredFrom = query.get("registered_from");
  const registeredTo = query.get("registered_to");
  const sort = query.get("sort", "created_at");
  const order = query.get("order", "desc") as "asc" | "desc";
  const page = query.getNumber("page", 1);

  const users = useAdminResource(
    (signal) =>
      adminApi.listUsers({
        search: search || undefined,
        role: role || undefined,
        status: status || undefined,
        admin_role: (adminRole as AdminRole) || undefined,
        registered_from: registeredFrom || undefined,
        registered_to: registeredTo || undefined,
        sort: sort as "created_at" | "email" | "role" | "name",
        order,
        page,
        page_size: PAGE_SIZE,
      }),
    [search, role, status, adminRole, registeredFrom, registeredTo, sort, order, page],
  );

  const columns: Column<AdminUser>[] = [
    {
      key: "name",
      header: "Account",
      sortable: true,
      render: (user) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">
            {user.name || user.email.split("@")[0]}
            {user.admin_role_label && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {user.admin_role_label}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">{user.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Type",
      sortable: true,
      render: (user) => (
        <span className="text-sm capitalize">{user.role}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (user) => {
        if (user.suspended) {
          return (
            <StatusPill
              status="suspended"
              label={
                user.suspension_expires_at
                  ? `Suspended until ${formatDate(user.suspension_expires_at)}`
                  : "Suspended"
              }
            />
          );
        }
        if (!user.is_active) return <StatusPill status="deactivated" label="Deactivated" />;
        return <StatusPill status="active" label="Active" />;
      },
    },
    {
      key: "trader",
      header: "Trader profile",
      secondary: true,
      render: (user) =>
        user.trader ? (
          <div className="min-w-0">
            <div className="truncate text-sm">{user.trader.store_name || "—"}</div>
            <StatusPill
              status={user.trader.verified ? "verified" : user.trader.verification_status}
              label={
                user.trader.verified
                  ? "Verified"
                  : user.trader.verification_status.replace(/_/g, " ")
              }
              className="mt-1"
            />
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "two_factor_enabled",
      header: "2FA",
      secondary: true,
      render: (user) => (
        <span className="text-xs text-muted-foreground">
          {user.two_factor_enabled ? "On" : "Off"}
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Registered",
      sortable: true,
      secondary: true,
      render: (user) => (
        <span className="text-xs text-muted-foreground" title={formatDate(user.created_at)}>
          {formatRelative(user.created_at)}
        </span>
      ),
    },
  ];

  const activeFilterCount = [
    search,
    role,
    status,
    adminRole,
    registeredFrom || registeredTo,
  ].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Accounts"
        description="Every farmer, trader and administrator on the platform."
        onRefresh={users.refetch}
        refreshing={users.refreshing}
      />

      <DataTable<AdminUser>
        columns={columns}
        rows={users.data?.items}
        rowKey={(user) => user.id}
        loading={users.loading}
        refreshing={users.refreshing}
        error={users.error}
        onRetry={users.refetch}
        sort={sort}
        order={order}
        onSortChange={(key, nextOrder) =>
          query.patch({ sort: key, order: nextOrder, page: null })
        }
        onRowClick={(user) => router.push(`/admin/users/${user.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No accounts match these filters" : "No accounts yet"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try widening the search or clearing a filter."
            : "Registered accounts appear here."
        }
        caption="Platform accounts"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() =>
              query.clear(["search", "role", "status", "admin_role", "registered_from", "registered_to"])
            }
          >
            <SearchFilter
              value={search}
              onChange={(next) => query.patch({ search: next, page: null })}
              placeholder="Search name or email…"
              className="w-full sm:w-72"
            />
            <SelectFilter
              label="Account type"
              value={role}
              options={ROLE_OPTIONS}
              allLabel="All types"
              onChange={(next) => query.patch({ role: next, page: null })}
              className="w-full sm:w-40"
            />
            <SelectFilter
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              allLabel="Any status"
              onChange={(next) => query.patch({ status: next, page: null })}
              className="w-full sm:w-40"
            />
            <SelectFilter
              label="Administrative role"
              value={adminRole}
              options={ADMIN_ROLE_OPTIONS}
              allLabel="Any admin role"
              onChange={(next) => query.patch({ admin_role: next, page: null })}
              className="w-full sm:w-52"
            />
          </FilterBar>
        }
        pagination={
          users.data
            ? {
                page: users.data.page,
                pageSize: users.data.page_size,
                total: users.data.total,
                totalPages: users.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />

      {users.data && users.data.total === 0 && activeFilterCount === 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <UserRound className="h-4 w-4" aria-hidden />
          Accounts are created through the public registration flow.
        </div>
      )}

      {users.error?.status === 403 && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs">
          <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden />
          Your administrative role does not include reading accounts.
        </div>
      )}
    </>
  );
}
