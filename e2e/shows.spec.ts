import { expect, test } from "@playwright/test";

test("a visitor finds a show from the home page and sees its upcoming performances", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See what's on" }).click();
  await expect(page.getByRole("heading", { name: "What's on" })).toBeVisible();
  for (const title of ["The Lantern Keeper", "Spring Fling Revue", "A Midsummer Night's Dream"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  await page.getByRole("link", { name: /The Lantern Keeper/ }).click();
  await expect(page.getByRole("heading", { name: "The Lantern Keeper" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose seats" }).first()).toBeVisible();
  await expect(page.getByText(/\d+ of 40 seats left|Sold out/).first()).toBeVisible();
});

test("switching role on a show page stays on that page", async ({ page }) => {
  await page.goto("/shows/the-lantern-keeper");
  await page.getByRole("button", { name: "Theater staff" }).click();
  await expect(page.getByText("Guest staff", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/shows\/the-lantern-keeper$/);
});

test("an unknown show is a 404", async ({ page }) => {
  const response = await page.goto("/shows/no-such-show");
  expect(response?.status()).toBe(404);
});
