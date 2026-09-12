import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/dashboard",
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("lucide-react", () => ({
  Home: (p: any) => <span data-testid="icon-home" />,
  ShoppingBag: (p: any) => <span data-testid="icon-market" />,
  Plus: (p: any) => <span data-testid="icon-plus" />,
  BarChart3: (p: any) => <span data-testid="icon-chart" />,
  User: (p: any) => <span data-testid="icon-user" />,
  MapPin: (p: any) => <span data-testid="icon-map" />,
  ListOrdered: (p: any) => <span data-testid="icon-list" />,
  Calendar: (p: any) => <span data-testid="icon-calendar" />,
  Calculator: (p: any) => <span data-testid="icon-calc" />,
  MessageSquare: (p: any) => <span data-testid="icon-messages" />,
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { role: "farmer", email: "test@test.com", name: "Test", id: "1", created_at: "2026-01-01" },
    loading: false,
  }),
}));

import { BottomNav } from "@/components/layout/BottomNav";

describe("BottomNav", () => {
  it("renders navigation items", () => {
    render(<BottomNav locale="en" />);
    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.getByText("Market")).toBeTruthy();
    expect(screen.getByText("Calendar")).toBeTruthy();
    expect(screen.getByText("Profile")).toBeTruthy();
  });

  it("shows 5 tabs for farmer", () => {
    render(<BottomNav locale="en" />);
    const links = screen.getAllByRole("link");
    expect(links.length).toBe(5);
  });

  it("has center button (Analyse)", () => {
    render(<BottomNav locale="en" />);
    expect(screen.getByText("Analyse")).toBeTruthy();
  });

  it("links have correct locale prefix", () => {
    render(<BottomNav locale="en" />);
    const homeLink = screen.getByText("Home").closest("a");
    expect(homeLink?.getAttribute("href")).toContain("/en/");
  });
});
