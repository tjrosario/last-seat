import { expect, type Page, test } from "@playwright/test";

/** Opens the first performance of the first show that still has free seats. */
async function openPerformance(page: Page) {
  await page.goto("/shows/the-lantern-keeper");
  await page.getByRole("link", { name: "Choose seats" }).first().click();
  await expect(page.getByRole("heading", { name: "The Lantern Keeper" })).toBeVisible();
}

const freeSeats = (page: Page) => page.getByRole("button", { name: /^Row [A-Z], seat \d+, free$/ });
/** The labels of the first free seats, so later steps point at those seats rather than whichever is free now. */
const pickable = async (page: Page, count: number) =>
  (await Promise.all(Array.from({ length: count }, (_, i) => freeSeats(page).nth(i).getAttribute("data-label")))).map((l) => l!);
const seatAt = (page: Page, label: string) => page.locator(`[data-label="${label}"]`);

test("a parent picks two seats, holds them, pays, and finds them in My tickets", async ({ page }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  await expect(page.getByText("Guest parent")).toBeVisible();

  const labels = (await pickable(page, 2)).sort();
  for (const label of labels) await seatAt(page, label).click();
  await expect(page.getByText(`2 seats: ${labels.join(", ")}`)).toBeVisible();
  await expect(page.getByText("$24.00 total")).toBeVisible();
  await page.getByRole("button", { name: "Hold these seats" }).click();

  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^[45]:\d{2}$/);
  await page.getByRole("button", { name: "Pay $24.00" }).click();

  await expect(page.getByText("Booked. Enjoy the show!")).toBeVisible();
  for (const label of labels) await expect(page.getByText(label, { exact: true })).toBeVisible();

  await page.goBack();
  await page.goBack();
  await page.reload();
  for (const label of labels) {
    await expect(seatAt(page, label)).toBeDisabled();
    await expect(seatAt(page, label)).toHaveAccessibleName(/, sold$/);
  }
});

test("giving seats back returns to the map with them free again", async ({ page }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  const [label] = await pickable(page, 1);
  await seatAt(page, label!).click();
  await page.getByRole("button", { name: "Hold these seats" }).click();
  await page.getByRole("button", { name: "Give the seats back" }).click();
  await expect(seatAt(page, label!)).toHaveAttribute("aria-pressed", "false");
});

test("a seat can be picked and unpicked from the keyboard", async ({ page }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  const seat = seatAt(page, (await pickable(page, 1))[0]!);
  await seat.focus();
  await page.keyboard.press("Enter");
  await expect(seat).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(seat).toHaveAttribute("aria-pressed", "false");
});

test("someone else's checkout, a made-up one, and a made-up performance are all 404s", async ({ page, browser }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  await freeSeats(page).first().click();
  await page.getByRole("button", { name: "Hold these seats" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  const mine = page.url();

  const stranger = await (await browser.newContext()).newPage();
  expect((await stranger.goto(mine))?.status()).toBe(404);
  expect((await page.goto("/checkout/not-a-real-id"))?.status()).toBe(404);
  expect((await page.goto("/performances/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  await page.goto(mine);
  await page.getByRole("button", { name: "Give the seats back" }).click();
});
