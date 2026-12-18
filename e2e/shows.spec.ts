import { expect, test } from "@playwright/test";

test("a visitor finds a show from the home page and sees its upcoming performances", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See what's on" }).click();
  await expect(page.getByRole("heading", { name: "What's on" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(3);

  await page.getByRole("link", { name: /The Lantern Keeper/ }).click();
  await expect(page.getByRole("heading", { name: "The Lantern Keeper" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose seats" }).first()).toBeVisible();
  await expect(page.getByText(/\d+ of 40 seats left|Sold out/).first()).toBeVisible();
});

test("an unknown show is a 404", async ({ page }) => {
  const response = await page.goto("/shows/no-such-show");
  expect(response?.status()).toBe(404);
});
