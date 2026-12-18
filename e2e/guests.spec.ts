import { expect, test } from "@playwright/test";

test("a visitor can try it as staff, switch to a parent, and sign out", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Theater staff" }).click();
  await expect(page.getByText("Guest staff")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Guest staff")).toBeVisible();

  await page.getByRole("button", { name: "Switch to a parent" }).click();
  await expect(page.getByText("Guest parent")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "A parent" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "A parent" })).toBeVisible();
});

test("the role can't be chosen by posting a made-up one", async ({ page, request }) => {
  await page.goto("/");
  const response = await request.post("/api/auth/sign-in/anonymous", { data: { role: "staff" } });
  expect(response.ok()).toBe(true);
  expect((await response.json()).user.role).toBe("parent");
});
