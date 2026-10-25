import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useGeolocation } from "@/lib/useGeolocation";

/** jsdom has no geolocation; attach a controllable fake. */
function installGeolocation() {
  let successCb: PositionCallback | null = null;
  let errorCb: PositionErrorCallback | null = null;
  const fake = {
    getCurrentPosition: vi.fn((success: PositionCallback, error: PositionErrorCallback) => {
      successCb = success;
      errorCb = error;
    }),
  };
  Object.defineProperty(window.navigator, "geolocation", {
    configurable: true,
    value: fake,
  });
  return {
    fake,
    resolveFix: (lat: number, lng: number) => {
      successCb?.({ coords: { latitude: lat, longitude: lng } } as GeolocationPosition);
    },
    rejectFix: () => {
      errorCb?.({ code: 1 } as GeolocationPositionError);
    },
  };
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(window.navigator, "geolocation", { configurable: true, value: undefined });
});

describe("useGeolocation.refresh", () => {
  it("bypasses the cache and returns a fresh fix on demand", async () => {
    const handle = installGeolocation();
    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      const pending = result.current.refresh();
      handle.resolveFix(9.9312, 76.267);
      const fix = await pending;
      expect(fix).toEqual({ lat: "9.9312", lng: "76.2670" });
    });
    // The fresh fix must win the session cache for the next load.
    expect(JSON.parse(sessionStorage.getItem("spicikles_geo") ?? "{}")).toEqual({
      lat: "9.9312",
      lng: "76.2670",
    });
    expect(handle.fake.getCurrentPosition).toHaveBeenCalled();
  });

  it("resolves null when the device denies or fails the fix", async () => {
    const handle = installGeolocation();
    const { result } = renderHook(() => useGeolocation());

    let fix: { lat: string; lng: string } | null | undefined;
    await act(async () => {
      const pending = result.current.refresh();
      handle.rejectFix();
      fix = await pending;
    });
    expect(fix).toBeNull();
    // By contract refresh() is a pure query: the mount-time status is untouched.
    expect(result.current.status).toBe("pending");
  });

  it("auto-fixes on mount when no session cache exists", async () => {
    const handle = installGeolocation();
    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      handle.resolveFix(10.52, 76.94);
    });
    expect(result.current.lat).toBe("10.5200");
    expect(result.current.lng).toBe("76.9400");
    expect(result.current.status).toBe("granted");
  });
});
