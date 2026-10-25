import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/api", () => ({
  api: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  isOfflineError: vi.fn(() => false),
}));

import { api } from "@/lib/api";
import { CityLocationInput, EMPTY_LOCATION } from "@/components/map/CityLocationInput";

const GEO_RESULT = {
  display_name: "Kottayam, Kottayam district, Kerala, India",
  lat: "9.59",
  lon: "76.52",
  city: "Kottayam",
  state: "Kerala",
  country: "India",
};

const PATCH_RESPONSE = {
  id: "t-1",
  location_method: "city",
  city: "Kottayam",
  state: "Kerala",
  country: "India",
  landmark_note: "Near station",
  approximate: true,
  location_updated_at: "2026-10-23T09:00:00+00:00",
};

beforeEach(() => {
  vi.mocked(api.get).mockReset();
  vi.mocked(api.get).mockResolvedValue({ results: [GEO_RESULT] });
  vi.mocked(api.patch).mockReset();
  vi.mocked(api.patch).mockResolvedValue(PATCH_RESPONSE);
  vi.mocked(api.delete).mockReset();
  vi.mocked(api.delete).mockResolvedValue({ cleared: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CityLocationInput — trader city-level location", () => {
  it("shows the privacy framing and the note cap before anything is typed", () => {
    render(<CityLocationInput location={null} onSaved={vi.fn()} onRemoved={vi.fn()} />);
    expect(screen.getByText(/never your exact address/i)).toBeTruthy();
    expect(screen.getByLabelText(/city/i)).toBeTruthy();
    expect(screen.getByText("0/120")).toBeTruthy();
  });

  it("searches city names through the platform proxy after the debounce", async () => {
    render(<CityLocationInput location={null} onSaved={vi.fn()} onRemoved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/city$/i), { target: { value: "Kottayam" } });

    await waitFor(
      () => {
        expect(api.get).toHaveBeenCalledWith(
          expect.stringContaining("q=Kottayam")
        );
      },
      { timeout: 1500 }
    );

    await waitFor(() => {
      expect(screen.getByText(GEO_RESULT.display_name)).toBeTruthy();
    });
  });

  it("selects a suggestion and submits ONLY the name (never coordinates)", async () => {
    const onSaved = vi.fn();
    render(<CityLocationInput location={null} onSaved={onSaved} onRemoved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/city$/i), { target: { value: "Kottayam" } });

    fireEvent.click(await screen.findByText(GEO_RESULT.display_name, {}, { timeout: 2500 }));
    fireEvent.click(screen.getByRole("button", { name: /save location/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/traders/location/city", {
        city_query: GEO_RESULT.display_name,
        landmark_note: null,
      });
    });
    // The backend contract, mirrored client-side: no coordinates in the body.
    const body = vi.mocked(api.patch).mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain("lat");
    expect(Object.keys(body)).not.toContain("lng");
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ method: "city", city: "Kottayam", has_location: true })
    );
  });

  it("submits the landmark note trimmed and capped", async () => {
    const onSaved = vi.fn();
    render(<CityLocationInput location={null} onSaved={onSaved} onRemoved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/city$/i), { target: { value: "Kottayam" } });
    fireEvent.click(await screen.findByText(GEO_RESULT.display_name, {}, { timeout: 2500 }));

    const note = screen.getByLabelText(/landmark note/i);
    fireEvent.change(note, { target: { value: " 4 km from the station " } });

    fireEvent.click(screen.getByRole("button", { name: /save location/i }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/traders/location/city", {
        city_query: GEO_RESULT.display_name,
        landmark_note: "4 km from the station",
      });
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it("removes a saved location and reports the state upward", async () => {
    const onRemoved = vi.fn();
    render(
      <CityLocationInput
        location={{ ...EMPTY_LOCATION, city: "Kottayam", state: "Kerala", has_location: true }}
        onSaved={vi.fn()}
        onRemoved={onRemoved}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith("/traders/location");
    });
    expect(onRemoved).toHaveBeenCalled();
  });

  it("surfaces the backend error message in an alert", async () => {
    vi.mocked(api.patch).mockRejectedValue(
      new Error("We could not find a city with that name. Try the nearest larger town.")
    );
    render(<CityLocationInput location={null} onSaved={vi.fn()} onRemoved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/city$/i), { target: { value: "Kottayam" } });
    fireEvent.click(await screen.findByText(GEO_RESULT.display_name, {}, { timeout: 2500 }));
    fireEvent.click(screen.getByRole("button", { name: /save location/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("could not find a city");
    });
  });
});
