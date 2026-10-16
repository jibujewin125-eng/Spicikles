import { describe, it, expect, vi, beforeEach } from "vitest";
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

let mockAuth: { user: unknown; loading: boolean };

vi.mock("@/lib/auth", () => ({
  useAuth: () => mockAuth,
}));

import { BottomNav } from "@/components/layout/BottomNav";

const user = (role: string) => ({
  role,
  email: "test@test.com",
  name: "Test",
  id: "1",
  created_at: "2026-01-01",
});

beforeEach(() => {
  mockAuth = { user: user("farmer"), loading: false };
});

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

  it("gives farmer the Profit Analyser center button", () => {
    render(<BottomNav locale="en" />);
    expect(screen.getByText("Profit Analyser")).toBeTruthy();
    expect(screen.getByText("Profit Analyser").closest("a")?.getAttribute("href")).toContain("/en/calculator");
  });

  it("links have correct locale prefix", () => {
    render(<BottomNav locale="en" />);
    const homeLink = screen.getByText("Home").closest("a");
    expect(homeLink?.getAttribute("href")).toContain("/en/");
  });

  it("gives trader the New Bid center button, not the Profit Analyser", () => {
    mockAuth = { user: user("trader"), loading: false };
    render(<BottomNav locale="en" />);

    expect(screen.getByText("New Bid")).toBeTruthy();
    expect(screen.queryByText("Profit Analyser")).toBeNull();
    expect(screen.getByText("New Bid").closest("a")?.getAttribute("href")).toContain("/en/bids");
  });

  it("matches role case-insensitively", () => {
    mockAuth = { user: user(" Trader "), loading: false };
    render(<BottomNav locale="en" />);
    expect(screen.getByText("New Bid")).toBeTruthy();
    expect(screen.queryByText("Profit Analyser")).toBeNull();
  });

  it("does not fall back to the farmer center button while loading", () => {
    mockAuth = { user: null, loading: true };
    render(<BottomNav locale="en" />);
    expect(screen.queryByText("Profit Analyser")).toBeNull();
    expect(screen.queryByText("New Bid")).toBeNull();
  });

  it("does not fall back to the farmer center button for an unknown role", () => {
    mockAuth = { user: user("admin"), loading: false };
    render(<BottomNav locale="en" />);
    expect(screen.queryByText("Profit Analyser")).toBeNull();
    expect(screen.queryByText("New Bid")).toBeNull();
  });
});
