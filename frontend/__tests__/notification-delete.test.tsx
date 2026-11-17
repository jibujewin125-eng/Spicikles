import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { NotificationItem } from "@/components/notification/NotificationItem";
import { NotificationDropdown } from "@/components/notification/NotificationDropdown";
import type { Notification } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  useNotifications: vi.fn(),
}));

vi.mock("@/lib/NotificationContext", () => ({
  useNotifications: () => mocks.useNotifications(),
}));

vi.mock("@/components/navigation/useNavigationRouter", () => ({
  useNavigationRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

function notification(): Notification {
  return {
    id: "notification-1",
    type: "new_message",
    title: "New Message",
    body: "A farmer sent you a message",
    metadata: { expression_id: "expr-1" },
    is_read: false,
    created_at: new Date().toISOString(),
  };
}

function mockContext(overrides: Record<string, any> = {}) {
  mocks.useNotifications.mockReturnValue({
    notifications: [notification()],
    unreadCount: 1,
    loading: false,
    hasMore: false,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    deleteNotification: vi.fn(),
    clearAll: vi.fn(),
    fetchOlder: vi.fn(),
    refreshNotifications: vi.fn(),
    ...overrides,
  });
}

describe("notification deletion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockContext();
  });

  it("deletes one notification without opening it", async () => {
    const onDelete = vi.fn();

    render(
      <NotificationItem
        notification={notification()}
        onMarkRead={vi.fn()}
        onClick={vi.fn()}
        onDelete={onDelete}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete notification" }));
    expect(onDelete).toHaveBeenCalledWith("notification-1");
  });

  it("offers Clear all when there is something to clear", async () => {
    const clearAll = vi.fn();
    mockContext({ clearAll });

    render(<NotificationDropdown open onClose={vi.fn()} locale="en" />);
    await userEvent.click(screen.getByRole("button", { name: /clear all/i }));

    expect(clearAll).toHaveBeenCalled();
  });

  it("does not offer Clear all on an empty list", () => {
    mockContext({ notifications: [], unreadCount: 0 });

    render(<NotificationDropdown open onClose={vi.fn()} locale="en" />);
    expect(screen.queryByRole("button", { name: /clear all/i })).toBeNull();
  });
});
