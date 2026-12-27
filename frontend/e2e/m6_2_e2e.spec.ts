import { test, expect } from "@playwright/test";

test("M6.2 E2E: Eval/Auth -> Discovery -> Menu -> Cart Add/Update/Remove -> Logout", async ({
  page,
}) => {
  // 1. Start fresh Eval session (real POST /api/eval/token via Next.js BFF)
  await page.goto("/eval");
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("City").selectOption("Bengaluru");
  await page.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page).toHaveURL(/\/profile/);

  // 2. Navigate to Restaurant Discovery
  await page.getByRole("link", { name: "Restaurants" }).click();
  await expect(page).toHaveURL(/\/restaurants/);
  await expect(page.getByText("Chaat Hub 1")).toBeVisible();

  // Filter by Bengaluru and search R001
  await page.getByLabel("Filter by city").selectOption("Bengaluru");
  await page.getByLabel("Search restaurants by name").fill("Chaat Hub 1");
  await expect(page.getByText("Chaat Hub 1")).toBeVisible();

  // 3. Navigate to R001 Menu
  await page.getByRole("link", { name: /view menu/i }).first().click();
  await expect(page).toHaveURL(/\/restaurants\/R001/);
  await expect(page.getByRole("heading", { name: "Mysore Masala Dosa", exact: true })).toBeVisible();

  // 4. Add D0001 to Cart
  await page.getByRole("button", { name: "Add Mysore Masala Dosa to cart", exact: true }).click();
  const cartDialog = page.getByRole("dialog", { name: "Shopping Cart" });
  await expect(cartDialog).toBeVisible();
  await expect(cartDialog.getByText("₹343").first()).toBeVisible();

  // 5. Increment quantity -> ₹686
  await cartDialog
    .getByRole("button", { name: "Increase quantity for Mysore Masala Dosa", exact: true })
    .click();
  await expect(cartDialog.getByText("₹686").first()).toBeVisible();

  // 6. Remove item -> empty cart
  await cartDialog.getByRole("button", { name: "Remove Mysore Masala Dosa", exact: true }).click();
  await expect(cartDialog.getByText("Your cart is empty")).toBeVisible();
  await cartDialog.getByRole("button", { name: /close cart/i }).click();

  // 7. Logout
  await page.getByRole("button", { name: /logout/i }).click();
  await expect(page).toHaveURL(/\/login/);
});
