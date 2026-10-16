/**
 * Regression test for the Button/Slot crash.
 *
 * Every `asChild` button in the admin console - ten of them - rendered nothing
 * at all, because the component passed the loading spinner as a second child to
 * Radix's Slot. When `loading` was undefined the expression produced `undefined`,
 * which React still counts as a child, so Slot threw
 *
 *   "Slot failed to slot onto its children. Expected a single React element
 *    child or `Slottable`"
 *
 * The whole /admin page crashed at render, which presented as "the graphs do
 * not work": the chart was never reached.
 */

import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

describe("Button asChild", () => {
  it("renders a single slotted child", () => {
    const { container } = render(
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/attention">All queues</Link>
      </Button>,
    );

    const anchor = container.querySelector("a");
    expect(anchor, "the slotted link did not render").not.toBeNull();
    expect(anchor?.getAttribute("href")).toBe("/admin/attention");
  });

  it("renders when `loading` is explicitly false", () => {
    const { container } = render(
      <Button asChild loading={false}>
        <Link href="/admin/users">Accounts</Link>
      </Button>,
    );
    expect(container.querySelector("a")).not.toBeNull();
  });

  it("still renders the spinner and content for a plain button", () => {
    const { container } = render(
      <Button loading>
        Save
      </Button>,
    );
    const button = container.querySelector("button");
    expect(button).not.toBeNull();
    expect(button?.getAttribute("data-loading")).toBe("true");
    // The spinner is an svg inside the button.
    expect(button?.querySelector("svg")).not.toBeNull();
    expect(button?.textContent).toContain("Save");
  });

  it("does not render a spinner for an asChild button", () => {
    // A slotted Link has no disabled state, so there is nothing for a spinner
    // to describe; adding one would also break Slot's single-child rule.
    const { container } = render(
      <Button asChild loading>
        <Link href="/admin">Console</Link>
      </Button>,
    );
    expect(container.querySelector("a")).not.toBeNull();
    expect(container.querySelector("button")).toBeNull();
  });
});