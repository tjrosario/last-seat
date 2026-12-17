import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("200 buyers fill the house and no seat is sold twice", async ({ page }) => {
  await page.getByRole("button", { name: "Send 200 buyers" }).click();
  await expect(page.getByRole("status")).toContainText("40 seats sold", { timeout: 40_000 });
  await expect(page.getByRole("img", { name: "0 free, 0 held while paying, 40 sold, 0 sold more than once" })).toBeVisible();
});

test("the usual bug sells seats twice", async ({ page }) => {
  await page.getByRole("button", { name: "Try it with the usual bug" }).click();
  await expect(page.getByRole("status")).toContainText("sold more than once", { timeout: 40_000 });
});

test("a rush that fails says so and can be tried again", async ({ page }) => {
  await page.route("**/api/rush*", (route) => route.fulfill({ status: 500 }));
  await page.getByRole("button", { name: "Send 200 buyers" }).click();
  await expect(page.getByRole("status")).toContainText("stopped early");
  await expect(page.getByRole("button", { name: "Send 200 buyers" })).toBeEnabled();
});

test("the API refuses an unknown mode", async ({ request }) => {
  expect((await request.post("/api/rush?mode=nope")).status()).toBe(400);
});
