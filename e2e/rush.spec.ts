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
  // A run can get lucky and sell nothing twice, so allow another try.
  await expect(async () => {
    await page.getByRole("button", { name: "Try it with the usual bug" }).click();
    await expect(page.getByRole("status")).toContainText(/more than once|got lucky/, { timeout: 20_000 });
    await expect(page.getByRole("status")).toContainText("more than once", { timeout: 100 });
  }).toPass({ timeout: 55_000 });
});

test("a keyboard user keeps their place, and a second press doesn't start another rush", async ({ page }) => {
  let started = 0;
  page.on("request", (request) => void (request.url().includes("/api/rush") && started++));
  const button = page.getByRole("button", { name: "Send 200 buyers" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Selling");
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  // Gives a second request time to show up before counting.
  await page.waitForTimeout(500);
  expect(started).toBe(1);
});

test("a rush that fails says so and can be tried again", async ({ page }) => {
  await page.route("**/api/rush*", (route) => route.fulfill({ status: 500 }));
  await page.getByRole("button", { name: "Send 200 buyers" }).click();
  await expect(page.getByRole("status")).toContainText("stopped early");
  await expect(page.getByRole("button", { name: "Send 200 buyers" })).toBeEnabled();
});

test("a visitor turned away while it's busy is told so and can try again", async ({ page }) => {
  await page.route("**/api/rush*", (route) => route.fulfill({ status: 429 }));
  await page.getByRole("button", { name: "Send 200 buyers" }).click();
  await expect(page.getByRole("status")).toContainText("busy with other visitors");
  await expect(page.getByRole("button", { name: "Send 200 buyers" })).toBeEnabled();
});

test("the theme toggle switches to dark and remembers it", async ({ page }) => {
  const toggle = page.getByRole("button", { name: "Dark theme" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
});

test("the API refuses an unknown mode", async ({ request }) => {
  expect((await request.post("/api/rush?mode=nope")).status()).toBe(400);
});
