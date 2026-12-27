import { test, expect } from "@playwright/test";

test("M6.4 Live E2E: Eval -> /genie -> Real Groq & MCP search_restaurants -> Multi-turn -> No order placed -> Isolation & Logout", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  // 1. Sign in using a disposable evaluation user
  await page.goto("/eval");
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("City").selectOption("Bengaluru");
  await page.getByLabel("Budget (₹)").fill("1000");
  await page.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page).toHaveURL(/\/profile/);

  // 2. Navigate to /genie
  await page.getByRole("link", { name: "Genie AI" }).click();
  await expect(page).toHaveURL(/\/genie/);
  await expect(
    page.getByRole("heading", { name: /twiggy genie ai workspace/i })
  ).toBeVisible();

  // 3. Submit a realistic restaurant-search request through real Groq + real /mcp
  const input = page.getByLabel(/message twiggy genie/i);
  await input.fill("Find open vegetarian restaurants in Bengaluru");
  await page.getByRole("button", { name: /send message/i }).click();

  // 4. Verify real Groq response and real MCP search_restaurants tool execution
  await expect(page.getByRole("button", { name: /mcp tool activity/i })).toBeVisible({
    timeout: 60_000,
  });
  await page.getByRole("button", { name: /mcp tool activity/i }).click();
  await expect(page.getByText("Search Restaurants").first()).toBeVisible();
  await expect(page.getByText("OK", { exact: true }).first()).toBeVisible();

  // Verify no approval card was shown and search did not place an order
  await expect(
    page.getByRole("region", { name: /order confirmation required/i })
  ).toHaveCount(0);

  const convBadge = page.locator("span", { hasText: /^Conv:/ });
  await expect(convBadge).toBeVisible();
  const convText = await convBadge.textContent();

  // 5. Send a second message in the same conversation
  await page.getByLabel(/message twiggy genie/i).fill("Which of those has the highest rating?");
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.getByText("Which of those has the highest rating?")).toBeVisible();
  await expect(page.getByLabel("Twiggy Genie is thinking")).toHaveCount(0, {
    timeout: 45_000,
  });
  // Conversation ID remains the same
  await expect(convBadge).toHaveText(convText ?? "");

  // 6. Reload restores transcript and conversation_id
  await page.reload();
  await expect(page.getByText("Which of those has the highest rating?")).toBeVisible();
  await expect(convBadge).toHaveText(convText ?? "");

  // 7. Verify search did not create any order
  await page.goto("/orders");
  await expect(page.getByText(/no orders placed yet/i)).toBeVisible();

  // 8. User isolation: second browser context sees an empty /genie transcript
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await page2.goto("/eval");
  await page2.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page2).toHaveURL(/\/profile/);
  await page2.goto("/genie");
  await expect(page2.getByText("Which of those has the highest rating?")).toHaveCount(0);
  await expect(
    page2.getByRole("heading", { name: /ask genie to discover, filter, or order/i })
  ).toBeVisible();
  await ctx2.close();

  // 9. Logout clears session and stored transcript
  await page.getByRole("button", { name: /logout/i }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/genie");
  await expect(
    page.getByRole("heading", { name: /sign in to talk with twiggy genie/i })
  ).toBeVisible();
});

test("M6.4 Simulated Approval UI E2E: Two-stage > ₹2,000 approval cards render and enforce explicit phrases", async ({
  page,
}) => {
  await page.goto("/eval");
  await page.getByRole("button", { name: /start fresh eval session/i }).click();
  await expect(page).toHaveURL(/\/profile/);

  let callNum = 0;
  await page.route("**/api/proxy/agent/chat", async (route) => {
    callNum += 1;
    if (callNum === 1) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          conversation_id: "sim-conv-hv",
          reply: "Preview ready for ₹2500. Confirm to proceed.",
          tool_trace: [
            { tool_name: "preview_order", status: "ok", summary: "Previewed", data: { final_amount: 2500 } },
          ],
          pending_action: {
            type: "order_consent",
            stage: "awaiting_confirm",
            restaurant_id: "R001",
            cart_version: 1,
            final_amount: 2500,
            eta_minutes: 30,
            requires_high_value_confirm: true,
          },
        }),
      });
    } else if (callNum === 2) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          conversation_id: "sim-conv-hv",
          reply: "Order exceeds ₹2,000. Separate high-value approval required.",
          tool_trace: [],
          pending_action: {
            type: "order_consent",
            stage: "awaiting_high_value_confirm",
            restaurant_id: "R001",
            cart_version: 1,
            final_amount: 2500,
            eta_minutes: 30,
            requires_high_value_confirm: true,
          },
        }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          conversation_id: "sim-conv-hv",
          reply: "Order placed!",
          tool_trace: [{ tool_name: "place_order", status: "ok", summary: "Placed", data: { id: "sim-ord-1" } }],
          pending_action: null,
        }),
      });
    }
  });

  await page.goto("/genie");
  await page.getByLabel(/message twiggy genie/i).fill("Preview my order");
  await page.getByRole("button", { name: /send message/i }).click();

  await expect(page.getByRole("button", { name: /^confirm order$/i })).toBeVisible();
  await page.getByRole("button", { name: /^confirm order$/i }).click();

  await expect(page.getByRole("button", { name: /confirm high-value order/i })).toBeVisible();
  await page.getByRole("button", { name: /confirm high-value order/i }).click();

  await expect(page.getByText("Order placed!")).toBeVisible();
  await expect(page.getByRole("region", { name: /high-value order confirmation required/i })).toHaveCount(0);
});
