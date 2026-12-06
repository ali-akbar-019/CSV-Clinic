// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import App from "./App";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  // Workers run the heavy jobs in the real app. These tests only check the screens, so a silent stand in is enough.
  globalThis.Worker = class {
    onmessage = null;
    onerror = null;
    postMessage() {}
    terminate() {}
  } as unknown as typeof Worker;
});

beforeEach(() => {
  window.location.hash = "#/";
});

describe("app shell", () => {
  it("disables pages that need a dataset until one is open", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const name of ["Workspace", "Data Profile", "Cleaning Studio", "History", "Export"]) {
      expect(within(nav).getByRole("button", { name })).toHaveAttribute("aria-disabled", "true");
    }
    expect(within(nav).getByRole("link", { name: "Home" })).toBeInTheDocument();
  });

  it("opens the demo with real data and a visible demo banner", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Open demo" }));
    expect(await screen.findByRole("heading", { name: "Workspace" })).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByText(/157 rows, 7 columns/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Demo mode" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Export" })).toBeInTheDocument();
  });

  it("shows empty states for History and Export in the demo before any cleaning", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Open demo" }));
    await user.click(screen.getByRole("link", { name: "History" }));
    expect(await screen.findByText("No cleaning operations yet")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Export" }));
    expect(await screen.findByText(/Cleaned data: 157 rows, 7 columns, 0 steps applied/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run validation" })).toBeEnabled();
  });

  it("exits the demo and returns to a locked navigation", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Open demo" }));
    await user.click(await screen.findByRole("button", { name: "Exit demo" }));
    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Demo mode" })).not.toBeInTheDocument();
  });
});
