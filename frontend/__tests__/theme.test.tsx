import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@/components/ThemeProvider";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

function TestChild() {
  return <div data-testid="child">Test Child</div>;
}

describe("ThemeProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("light", "dark");
  });

  it("renders children", () => {
    render(
      <ThemeProvider>
        <TestChild />
      </ThemeProvider>
    );
    expect(screen.getByTestId("child")).toBeTruthy();
  });

  it("defaults to light theme", () => {
    render(
      <ThemeProvider>
        <TestChild />
      </ThemeProvider>
    );
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("reads saved theme from localStorage", () => {
    localStorage.setItem("spicikles_theme", "dark");
    render(
      <ThemeProvider>
        <TestChild />
      </ThemeProvider>
    );
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
