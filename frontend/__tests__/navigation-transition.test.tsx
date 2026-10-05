import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
}));

const pathnameMock = vi.hoisted(() => ({ value: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock.value,
  useRouter: () => routerMock,
}));

vi.mock("next/link", () => ({
  default: ({ href, onNavigate, children, ...props }: any) => (
    <a
      {...props}
      href={typeof href === "string" ? href : "#"}
      onClick={(event) => {
        event.preventDefault();
        onNavigate?.({ preventDefault: () => undefined });
      }}
    >
      {children}
    </a>
  ),
}));

const lottiePropsMock = vi.hoisted(() => ({ current: null as any }));

vi.mock("lottie-react", () => ({
  Lottie: (props: any) => {
    lottiePropsMock.current = props;
    return <div data-testid="leaf-lottie" data-loop={String(props.loop)} />;
  },
}));

import { NavigationTransitionProvider, useNavigationTransition } from "@/components/navigation/NavigationTransitionProvider";
import { LeafLoader } from "@/components/navigation/LeafLoader";
import { TransitionLink } from "@/components/navigation/TransitionLink";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { getPathnameFromHref, normalizePathname } from "@/components/navigation/navigation-utils";

function StartTransitionButton() {
  const { beginNavigation } = useNavigationTransition();
  return <button onClick={() => beginNavigation("/dashboard")}>Start transition</button>;
}

function PushRouteButton() {
  const router = useNavigationRouter();
  return <button onClick={() => router.push("/dashboard")}>Push route</button>;
}

describe("navigation transition", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pathnameMock.value = "/";
    routerMock.push.mockClear();
    routerMock.replace.mockClear();
    routerMock.back.mockClear();
    routerMock.forward.mockClear();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("filters non-route hrefs and normalizes the default locale", () => {
    expect(getPathnameFromHref("/marketplace?sort=new")).toBe("/marketplace");
    expect(getPathnameFromHref("#details")).toBeNull();
    expect(getPathnameFromHref("mailto:support@spicikles.com")).toBeNull();
    expect(getPathnameFromHref("https://example.com/docs")).toBeNull();
    expect(normalizePathname("/en/dashboard/")).toBe("/dashboard");
    expect(normalizePathname("/en")).toBe("/");
  });

  it("shows one overlay and settles after the destination path mounts", () => {
    const view = render(
      <NavigationTransitionProvider>
        <StartTransitionButton />
      </NavigationTransitionProvider>,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Start transition" }));
    });
    expect(screen.getByRole("status", { name: "Page transition in progress" })).toBeInTheDocument();
    expect(screen.getAllByRole("status", { name: "Page transition in progress" })).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(140);
    });

    pathnameMock.value = "/dashboard";
    view.rerender(
      <NavigationTransitionProvider>
        <StartTransitionButton />
      </NavigationTransitionProvider>,
    );

    act(() => {
      vi.advanceTimersByTime(1200);
    });

    expect(screen.queryByRole("status", { name: "Page transition in progress" })).not.toBeInTheDocument();
  });

  it("starts the leaf on engine-ready even when the OS asks for reduced motion", () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });

    try {
      render(<LeafLoader />);

      expect(screen.getByTestId("leaf-lottie")).toHaveAttribute("data-loop", "true");

      const play = vi.fn();
      lottiePropsMock.current.lottieRef.current = { play };
      lottiePropsMock.current.subscriptions.ready();

      expect(play).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it("does not create duplicate overlays during rapid navigation", () => {
    function RapidTransitionButtons() {
      const { beginNavigation } = useNavigationTransition();
      return (
        <>
          <button onClick={() => beginNavigation("/dashboard")}>First route</button>
          <button onClick={() => beginNavigation("/settings")}>Second route</button>
        </>
      );
    }

    render(
      <NavigationTransitionProvider>
        <RapidTransitionButtons />
      </NavigationTransitionProvider>,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "First route" }));
      fireEvent.click(screen.getByRole("button", { name: "Second route" }));
    });

    expect(screen.getAllByRole("status", { name: "Page transition in progress" })).toHaveLength(1);
    expect(screen.getAllByRole("status", { name: "Page transition in progress" })).toHaveLength(1);
  });

  it("does not start for non-route links", () => {
    render(
      <NavigationTransitionProvider>
        <TransitionLink href="mailto:support@spicikles.com">Email support</TransitionLink>
      </NavigationTransitionProvider>,
    );

    act(() => {
      fireEvent.click(screen.getByRole("link", { name: "Email support" }));
    });

    expect(screen.queryByRole("status", { name: "Page transition in progress" })).not.toBeInTheDocument();
  });

  it("starts from TransitionLink and transition-aware router calls", () => {
    const view = render(
      <NavigationTransitionProvider>
        <TransitionLink href="/settings">Settings</TransitionLink>
        <PushRouteButton />
      </NavigationTransitionProvider>,
    );

    act(() => {
      fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    });
    expect(screen.getByRole("status", { name: "Page transition in progress" })).toBeInTheDocument();

    pathnameMock.value = "/settings";
    view.rerender(
      <NavigationTransitionProvider>
        <TransitionLink href="/settings">Settings</TransitionLink>
        <PushRouteButton />
      </NavigationTransitionProvider>,
    );
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Push route" }));
    });
    expect(routerMock.push).toHaveBeenCalledWith("/dashboard", undefined);
    expect(screen.getByRole("status", { name: "Page transition in progress" })).toBeInTheDocument();
  });
});
