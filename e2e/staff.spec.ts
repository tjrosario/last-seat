import { expect, test } from "@playwright/test";

const nextYear = new Date().getFullYear() + 1;

test("staff create a show, schedule it, and see a parent's booking in their sales", async ({ page, browser }) => {
  await page.goto("/staff");
  await page.getByRole("button", { name: "Try it as theater staff" }).click();
  await expect(page.getByText("Guest staff", { exact: true })).toBeVisible();

  await page.getByLabel("Title").fill("The Music Man");
  await page.getByLabel("Company").fill("Westfield Drama");
  await page.getByLabel("Venue").fill("Westfield Auditorium");
  await page.getByLabel("Description").fill("Seventy-six trombones.");
  await page.getByRole("button", { name: "Create show" }).click();
  await expect(page.getByRole("heading", { name: "The Music Man" })).toBeVisible();

  await page.getByLabel("New performance of The Music Man").fill(`${nextYear}-03-12T19:00`);
  await page.getByRole("button", { name: "Add performance" }).click();
  const row = page.getByRole("row", { name: new RegExp(`Mar 12 at 7:00 PM`) });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell")).toHaveText(["0", "0", "40", "$0.00"]);

  await page.getByLabel("New performance of The Music Man").fill(`${nextYear}-03-12T19:00`);
  await page.getByRole("button", { name: "Add performance" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "There's already a performance at that time." })).toBeVisible();
  await expect(page.getByLabel("New performance of The Music Man")).toHaveValue(`${nextYear}-03-12T19:00`);

  // Nobody else can see a guest's show.
  await page.getByRole("link", { name: "See its page" }).click();
  await page.waitForURL(/\/shows\/the-music-man-[0-9a-f]{6}$/);
  const showUrl = page.url();
  const context = await browser.newContext();
  expect((await (await context.newPage()).goto(showUrl))?.status()).toBe(404);
  await context.close();

  // The same guest, as a parent, books a seat in it.
  await page.getByRole("button", { name: "Switch to a parent" }).click();
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Choose seats" }).click();
  await page.locator('[data-label="A01"]').click();
  await page.getByRole("button", { name: "Hold these seats" }).click();
  await page.getByRole("button", { name: "Pay $12.00" }).click();
  await expect(page.getByText("Booked. Enjoy the show!")).toBeVisible();

  await page.goto("/staff");
  await page.getByRole("main").getByRole("button", { name: "Switch to theater staff" }).click();
  await expect(page.getByRole("row", { name: /Mar 12 at 7:00 PM/ }).getByRole("cell")).toHaveText(["1", "0", "39", "$12.00"]);
});

test("a parent sees the dashboard pitch, not the forms", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "A parent" }).click();
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();
  await page.goto("/staff");
  await expect(page.getByRole("main").getByRole("button", { name: "Switch to theater staff" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create show" })).toHaveCount(0);
});

test("a dashboard left open after switching to a parent can't create shows, and keeps what was typed", async ({ page, context }) => {
  await page.goto("/staff");
  await page.getByRole("button", { name: "Try it as theater staff" }).click();
  await expect(page.getByText("Guest staff", { exact: true })).toBeVisible();

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Switch to a parent" }).click();
  await expect(other.getByText("Guest parent", { exact: true })).toBeVisible();

  await page.getByLabel("Title").fill("Annie");
  await page.getByLabel("Company").fill("Lincoln Players");
  await page.getByLabel("Venue").fill("Lincoln Gym");
  await page.getByLabel("Description").fill("Tomorrow.");
  await page.getByRole("button", { name: "Create show" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Switch to theater staff to create shows." })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Annie");
  await expect(page.getByLabel("Description")).toHaveValue("Tomorrow.");
});
