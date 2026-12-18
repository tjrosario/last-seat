import { expect, type Page, test } from "@playwright/test";

/** Opens The Lantern Keeper's performance with the most seats left, so repeated local runs don't sell one out. */
async function openPerformance(page: Page) {
  await page.goto("/shows/the-lantern-keeper");
  const rows = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Choose seats" }) });
  const left = await Promise.all((await rows.all()).map(async (row) => Number(/(\d+) of 40/.exec(await row.innerText())?.[1] ?? 0)));
  await rows
    .nth(left.indexOf(Math.max(...left)))
    .getByRole("link", { name: "Choose seats" })
    .click();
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
  await expect(page.getByText("Guest parent", { exact: true })).toBeVisible();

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

test("going Back to a checkout after giving the seats back shows that, not a Pay button", async ({ page }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  const [label] = await pickable(page, 1);
  await seatAt(page, label!).click();
  await page.getByRole("button", { name: "Hold these seats" }).click();
  await page.getByRole("button", { name: "Give the seats back" }).click();
  await expect(seatAt(page, label!)).toHaveAttribute("aria-pressed", "false");

  await page.goBack();
  await expect(page.getByText("You gave these seats back.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Pay/ })).toHaveCount(0);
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

test("another parent's checkout, a made-up one, and a made-up performance are all 404s", async ({ page, browser }) => {
  await openPerformance(page);
  await page.getByRole("button", { name: "Try it as a parent" }).click();
  await freeSeats(page).first().click();
  await page.getByRole("button", { name: "Hold these seats" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  const mine = page.url();

  // Another signed-in parent, not just a signed-out visitor.
  const context = await browser.newContext();
  const stranger = await context.newPage();
  await stranger.goto("/tickets");
  await stranger.getByRole("button", { name: "Try it as a parent" }).click();
  await expect(stranger.getByText("Guest parent", { exact: true })).toBeVisible();
  // A fresh server render that knows who they are, so the 404 below is about ownership, not being signed out.
  await stranger.goto("/tickets");
  await expect(stranger.getByText("No tickets yet.")).toBeVisible();
  expect((await stranger.goto(mine))?.status()).toBe(404);
  await context.close();
  expect((await page.goto("/checkout/not-a-real-id"))?.status()).toBe(404);
  expect((await page.goto("/performances/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  await page.goto(mine);
  await page.getByRole("button", { name: "Give the seats back" }).click();
});
