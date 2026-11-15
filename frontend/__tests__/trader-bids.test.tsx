import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/en/bids",
  useParams: () => ({}),
}));

let mockAuth: { user: unknown; loading: boolean };

vi.mock("@/lib/auth", () => ({
  useAuth: () => mockAuth,
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
}));

/**
 * Regression tests for the trader's 404 on every bid action.
 *
 * A bid listing exposes only its PUBLIC reference (F-32): the internal UUID
 * never leaves the server. The trader's bid management page still addressed
 * bids by `bid.id`, so every request it made was for `/bids/undefined`:
 *
 *   GET    /api/chat/conversations/by-bid/undefined -> 404 BID_NOT_FOUND
 *   PATCH  /api/traders/bids/undefined               -> 404 BID_NOT_FOUND
 *   DELETE /api/traders/bids/undefined               -> 404 BID_NOT_FOUND
 *
 * The same missing key broke the per-bid list of farmers who had expressed
 * interest: the expressions were grouped under the internal bid UUID while
 * the listings only carry the public reference, so the two could never meet
 * and the trader never saw who had messaged them.
 */

const BIDS = [
  {
    public_id: "dl8njgy8ac31drxp",
    commodity: "cardamom",
    bid_price_per_kg: 3500,
    active_until: "2099-01-01T00:00:00Z",
    created_at: "2026-11-11T14:34:06Z",
    image_url: null,
  },
];

const EXPRESSIONS = [
  {
    id: "expr-1",
    farmer_id: "farmer-1",
    farmer_name: "JEWIN JIBU",
    trader_bid_id: "8caed848-d0cc-42b4-b61d-b6b05294535d",
    bid_public_id: "dl8njgy8ac31drxp",
    yield_qty_kg: 1,
    status: "pending",
    created_at: "2026-11-13T13:08:38Z",
  },
];

const requests: string[] = [];

function installFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = typeof url === "string" ? url : url.toString();
      requests.push(`${init?.method || "GET"} ${u}`);

      if (u.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "trader-1",
            name: "JEWIN JIBU",
            email: "trader@ispice.in",
            role: "trader",
          }),
          { status: 200 }
        );
      }
      if (u.includes("/api/traders/bids/mine")) {
        return new Response(JSON.stringify(BIDS), { status: 200 });
      }
      if (u.includes("/api/traders/bids/incoming")) {
        return new Response(JSON.stringify(EXPRESSIONS), { status: 200 });
      }
      if (u.includes("/api/chat/conversations/by-bid/")) {
        return new Response(JSON.stringify({ expression_id: "expr-1" }), { status: 200 });
      }
      if (u.includes("/api/notifications/unread-count")) {
        return new Response(JSON.stringify({ count: 0 }), { status: 200 });
      }
      if (u.includes("/api/notifications")) {
        return new Response(
          JSON.stringify({ notifications: [], has_more: false }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    })
  );
}

beforeEach(() => {
  requests.length = 0;
  vi.resetModules();
  mockAuth = {
    user: {
      id: "trader-1",
      name: "JEWIN JIBU",
      email: "trader@ispice.in",
      role: "trader",
    },
    loading: false,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderTraderBids() {
  const { default: TraderBidsPage } = await import(
    "@/app/[locale]/(trader)/bids/page"
  );
  return render(<TraderBidsPage />);
}

describe("trader bid management", () => {
  it("never requests a bid by an undefined id", async () => {
    installFetch();
    await renderTraderBids();

    await waitFor(() => {
      expect(requests.some((r) => r.includes("/api/traders/bids/mine"))).toBe(true);
    });
    // Give the page a moment to fire any per-bid request it makes on load.
    await new Promise((r) => setTimeout(r, 50));

    const undefinedRequests = requests.filter((r) => r.includes("undefined"));
    expect(undefinedRequests).toEqual([]);
  });

  it("shows the farmer who expressed interest on the bid", async () => {
    installFetch();
    await renderTraderBids();

    // The expression is matched to the listing by the public reference, so
    // the farmer's name has to appear on the bid row.
    await waitFor(() => {
      expect(screen.getAllByText("JEWIN JIBU").length).toBeGreaterThan(0);
    });
  });

  it("addresses the bid by its public reference when opening the conversation", async () => {
    installFetch();
    await renderTraderBids();

    await waitFor(() => {
      expect(screen.getAllByText("JEWIN JIBU").length).toBeGreaterThan(0);
    });

    // The per-bid "Message" button looks the conversation up by the bid's
    // reference. It used to ask for `by-bid/undefined` and got a 404.
    const messageButton = screen.getByTitle("Message") as HTMLElement;
    messageButton.click();

    await waitFor(() => {
      expect(
        requests.some((r) =>
          r.includes("/api/chat/conversations/by-bid/dl8njgy8ac31drxp")
        )
      ).toBe(true);
    });
    expect(requests.some((r) => r.includes("by-bid/undefined"))).toBe(false);
  });
});
