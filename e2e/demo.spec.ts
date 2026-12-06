import { expect, test } from "@playwright/test";

// Walks through the whole demo with the real app: no mocks, no network.
test("explore the demo from import to export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo" }).click();
  await expect(page.getByRole("heading", { name: "Workspace" })).toBeVisible();
  await expect(page.getByText("157 rows, 7 columns")).toBeVisible();

  await page.getByRole("link", { name: "Data Profile" }).click();
  await expect(page.getByRole("heading", { name: "Data Profile" })).toBeVisible();
  await expect(page.getByText("Duplicate rows").first()).toBeVisible();

  await page.getByRole("link", { name: "Cleaning Studio" }).click();
  await expect(page.getByRole("button", { name: /Duplicate rows/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Duplicate rows/ }).click();
  await expect(page.getByText(/7 rows will be removed/).first()).toBeVisible();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.getByRole("button", { name: "Apply and remove" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Applied" })).toBeVisible();

  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText("Remove duplicate rows").first()).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Redo" }).click();

  await page.getByRole("link", { name: "Export" }).click();
  await page.getByRole("button", { name: "Run validation" }).click();
  await expect(page.getByText("Original compared with cleaned")).toBeVisible({ timeout: 60_000 });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export selected files" }).click();
  expect((await download).suggestedFilename()).toMatch(/_cleaned\.csv$/);

  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Reset demo" }).last().click();
  await expect(page.getByText("Demo reset")).toBeVisible();
});
