import { test, expect } from "@playwright/test";

test("M6.3 E2E: Eval -> Menu -> Checkout Preview -> Place Order -> Track -> Cancel -> Cross-User Isolation", async ({
  page,
  browser,
}) => {
  // 1. Start fresh Eval user with budget 5000
  await page.goto("/eval");
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("City").selectOption("Bengaluru");
  await page.getByLabel("Budget (₹)").fill("5000");
  await page.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page).toHaveURL(/\/profile/);

  // 2. Add D0001 from R001
  await page.goto("/restaurants/R001");
  await page.getByRole("button", { name: "Add Mysore Masala Dosa to cart", exact: true }).click();
  const cartDialog = page.getByRole("dialog", { name: "Shopping Cart" });
  await expect(cartDialog).toBeVisible();
  await cartDialog.getByRole("button", { name: /proceed to checkout/i }).click();
  await expect(page).toHaveURL(/\/checkout/);

  // 3. Generate Preview -> Confirm & Place Order
  await page.getByRole("button", { name: /generate order preview/i }).click();
  await expect(page.getByRole("button", { name: /confirm & place order/i })).toBeVisible();
  await page.getByRole("button", { name: /confirm & place order/i }).click();

  // 4. Redirected to /orders/[id] showing PLACED
  await expect(page).toHaveURL(/\/orders\/.+/);
  const orderUrl = page.url();
  await expect(page.getByRole("heading", { name: /status: placed/i })).toBeVisible();

  // 5. Cancel Order via Confirmation Dialog -> CANCELLED
  await page.getByRole("button", { name: /cancel order/i }).click();
  await page.getByRole("button", { name: /confirm cancellation/i }).click();
  await expect(page.getByRole("heading", { name: /status: cancelled/i })).toBeVisible();

  // 6. Order History shows the order
  await page.goto("/orders");
  await expect(page.getByText("CANCELLED")).toBeVisible();

  // 7. Cross-user isolation: another browser context cannot access User 1's order
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await page2.goto("/eval");
  await page2.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page2).toHaveURL(/\/profile/);
  await page2.goto(orderUrl);
  await expect(page2.getByRole("heading", { name: /order unavailable/i })).toBeVisible();
  await ctx2.close();
});
