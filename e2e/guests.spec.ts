import { expect, test } from "@playwright/test";

test("a visitor can try it as staff, switch to a parent, and sign out", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Theater staff" }).click();
  await expect(page.getByText("Guest staff", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Guest staff", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Switch to a parent" }).click();
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "A parent" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "A parent" })).toBeVisible();
});

test("a guest can't make themselves staff through the auth API", async ({ page, baseURL }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "A parent" }).click();
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();

  const response = await page.request.post("/api/auth/update-user", { data: { role: "staff" }, headers: { origin: baseURL! } });
  expect(response.status()).toBe(400);
  await page.reload();
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();
});
