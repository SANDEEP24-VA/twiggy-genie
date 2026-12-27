import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../../data/reports/qa_screenshots/m6_5"
);

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-360", width: 360, height: 800 },
] as const;

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page, route: string, vpName: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth + 1;
  });
  expect(overflow, `Horizontal overflow detected on ${route} at ${vpName}`).toBe(false);
}

async function assertNoSeriousAxeViolations(page: import("@playwright/test").Page, route: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious"
  );
  expect(
    severe,
    `Serious/critical axe violations on ${route}: ${JSON.stringify(
      severe.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))
    )}`
  ).toEqual([]);
}

test.describe("M6.5 Frontend QA, Responsive & Accessibility Audit", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("Responsive matrix (5 viewports), axe accessibility audit, and visual evidence screenshots", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    // 1. Public routes across all 5 viewports + screenshots on landing
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ["/", "/login", "/signup", "/eval"]) {
        await page.goto(route);
        await page.waitForLoadState("networkidle");
        await assertNoHorizontalOverflow(page, route, vp.name);
        if (vp.name === "desktop-1440") {
          await assertNoSeriousAxeViolations(page, route);
        }
      }
      if (vp.name === "desktop-1440") {
        await page.goto("/");
        await page.waitForLoadState("networkidle");
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "01_landing_desktop_1440.png"),
          fullPage: false,
        });
      }
      if (vp.name === "mobile-390") {
        await page.goto("/");
        await page.waitForLoadState("networkidle");
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "02_landing_mobile_390.png"),
          fullPage: false,
        });
      }
    }

    // 2. Start disposable Eval user with budget 5000 for authenticated QA
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/eval");
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("City").selectOption("Bengaluru");
    await page.getByLabel("Budget (₹)").fill("5000");
    await page.getByRole("button", { name: /start fresh eval session/i }).click();
    await expect(page).toHaveURL(/\/profile/);
    await assertNoSeriousAxeViolations(page, "/profile");

    // 3. Discovery & Menu screenshots + axe
    await page.goto("/restaurants");
    await expect(page.getByText("Chaat Hub 1")).toBeVisible();
    await assertNoSeriousAxeViolations(page, "/restaurants");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03_restaurants_desktop_1440.png"),
      fullPage: false,
    });

    await page.goto("/restaurants/R001");
    await expect(page.getByRole("heading", { name: /Chaat Hub 1/i })).toBeVisible();
    await assertNoSeriousAxeViolations(page, "/restaurants/R001");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04_menu_desktop_1440.png"),
      fullPage: false,
    });

    // Add high-value quantity (> ₹2,000) to capture Cart + Checkout + High-Value Approval screenshots
    await page.getByRole("button", { name: "Add Mysore Masala Dosa to cart", exact: true }).click();
    const cartDialog = page.getByRole("dialog", { name: "Shopping Cart" });
    await expect(cartDialog).toBeVisible();
    const incBtn = cartDialog.getByRole("button", { name: /increase quantity for mysore masala dosa/i });
    for (let i = 0; i < 7; i += 1) {
      await incBtn.click();
    }

    // Mobile 390 Cart Drawer screenshot & Escape-to-close check
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, "/restaurants/R001+cart", "mobile-390");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05_cart_mobile_390.png"),
      fullPage: false,
    });
    await page.keyboard.press("Escape");
    await expect(cartDialog).toHaveCount(0);

    // 4. Checkout & High-Value Two-Stage Approval at 1280x800
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/checkout");
    await expect(page.getByRole("button", { name: /generate order preview/i })).toBeVisible();
    await assertNoSeriousAxeViolations(page, "/checkout");
    await page.getByRole("button", { name: /generate order preview/i }).click();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06_checkout_desktop_1280.png"),
      fullPage: false,
    });

    await page.getByRole("button", { name: /proceed to high-value approval/i }).click();
    const hvDialog = page.getByRole("dialog", { name: /high-value order approval/i });
    await expect(hvDialog).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07_high_value_approval_desktop_1280.png"),
      fullPage: false,
    });
    await hvDialog.getByRole("checkbox").check();
    await hvDialog.getByRole("button", { name: /confirm & place high-value order/i }).click();

    // 5. Order tracking & cleanup cancellation at Tablet 768x1024
    await expect(page).toHaveURL(/\/orders\/.+/);
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, "/orders/[id]", "tablet-768");
    await assertNoSeriousAxeViolations(page, "/orders/[id]");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "08_orders_tracking_tablet_768.png"),
      fullPage: false,
    });
    // Cancel disposable test order for cleanup
    await page.getByRole("button", { name: /cancel order/i }).click();
    await page.getByRole("button", { name: /confirm cancellation/i }).click();
    await expect(page.getByRole("heading", { name: /status: cancelled/i })).toBeVisible();

    await page.goto("/orders");
    await assertNoHorizontalOverflow(page, "/orders", "tablet-768");
    await assertNoSeriousAxeViolations(page, "/orders");

    // 6. Genie AI Workspace (live Groq + MCP) at Desktop 1440 & Mobile 360
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/genie");
    await assertNoSeriousAxeViolations(page, "/genie");
    await page.getByLabel(/message twiggy genie/i).fill("Find open vegetarian restaurants in Bengaluru");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.getByRole("button", { name: /mcp tool activity/i })).toBeVisible({
      timeout: 60_000,
    });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "09_genie_desktop_1440.png"),
      fullPage: false,
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole("button", { name: /mcp tool activity/i }).click();
    await assertNoHorizontalOverflow(page, "/genie", "mobile-360");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "10_genie_tool_activity_mobile_360.png"),
      fullPage: false,
    });
  });
});
