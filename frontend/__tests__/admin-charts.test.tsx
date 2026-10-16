/**
 * Reproduces the admin console charts in jsdom.
 *
 * The charts are the part of the console that cannot be verified by hitting the
 * API, because the API can return perfectly good data and the browser still
 * draws nothing. This renders the same chart the console renders, with the same
 * colour tokens, and reports what actually reaches the DOM.
 *
 * Run: npx vitest run __tests__/admin-charts.test.tsx
 */

import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CHART_HEIGHT = 280;

const DATA = [
  { day: "2026-10-01", farmers: 3, traders: 2, bids: 5, expressions: 1 },
  { day: "2026-10-02", farmers: 1, traders: 4, bids: 2, expressions: 3 },
  { day: "2026-10-03", farmers: 0, traders: 0, bids: 1, expressions: 0 },
];

const SERIES_COLOURS: Record<string, string> = {
  farmers: "var(--cardamom)",
  traders: "#38bdf8",
  bids: "var(--turmeric)",
  expressions: "#a78bfa",
};

function OverviewChart() {
  return (
    <div style={{ width: 800, height: CHART_HEIGHT }}>
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <LineChart data={DATA}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
          {(["farmers", "traders", "bids", "expressions"] as const).map((key) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              name={key}
              stroke={SERIES_COLOURS[key]}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

describe("admin console chart", () => {
  it("renders an SVG with a plotted line for each series", () => {
    const { container } = render(<OverviewChart />);
    const svg = container.querySelector("svg");

    // jsdom reports a zero-sized layout, so ResponsiveContainer cannot measure a
    // parent. Assert on the chart's own presence first, then on the paths.
    expect(svg, "no <svg> was rendered at all").not.toBeNull();

    const paths = Array.from(container.querySelectorAll("path.recharts-curve"));
    console.log(`svg present: ${Boolean(svg)}`);
    console.log(`recharts-curve paths: ${paths.length}`);
    console.log(
      `line strokes: ${JSON.stringify(
        paths.map((p) => p.getAttribute("stroke")),
      )}`,
    );

    // If ResponsiveContainer collapses in jsdom we cannot assert on paths here;
    // that is a jsdom limitation, not an application bug. Report rather than
    // fail so the information is not lost.
    if (paths.length === 0) {
      const rect = svg?.getAttribute("width");
      console.log(`NOTE: svg width=${rect} - container measured 0, paths unassertable in jsdom`);
    }
    // One curve per series, each drawn with its configured stroke.
    expect(paths).toHaveLength(4);
    const strokes = paths.map((p) => p.getAttribute("stroke"));
    expect(strokes).toEqual([
      "var(--cardamom)",
      "#38bdf8",
      "var(--turmeric)",
      "#a78bfa",
    ]);
  });

  it("recharts version", () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pkg = require("recharts/package.json");
    console.log(`recharts ${pkg.version}`);
    expect(pkg.version).toBeTruthy();
  });
});