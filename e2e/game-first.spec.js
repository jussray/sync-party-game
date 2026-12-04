import { test, expect } from "@playwright/test";

test("game first: supplementary content is collapsed and setup stays focused at phone width", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.getByRole("button",{name:/create a game/i})).toBeVisible();
  await expect(page.getByRole("button",{name:/join a game/i})).toBeVisible();
  await expect(page.locator("#game-details")).toHaveJSProperty("open",false);
  await expect(page.locator("#more-sync")).toHaveJSProperty("open",false);
  await expect(page.locator(".fl-board")).not.toBeVisible();
  await expect(page.locator("#sync-worlds")).not.toBeVisible();
  await expect(page.locator(".fl-nav")).not.toBeVisible();
  const create = await page.locator("#create").boundingBox();
  expect(create.y+create.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await page.locator("#game-details > summary").click();
  await expect(page.locator(".fl-board")).toBeVisible();
  await expect(page.locator(".fl-modes .fl-mode")).toHaveCount(5);
  await page.locator("#more-sync > summary").click();
  await expect(page.locator("#sync-worlds")).toBeVisible();
  await page.locator("#create").click();
  await expect(page.getByLabel(/^your nickname$/i)).toBeVisible();
  await expect(page.locator("#more-sync")).not.toBeVisible();
});

test("control room distinguishes unavailable telemetry from zero and clears stale verification",async ({page})=>{
  await page.route("**/api/control-room/snapshot",route=>route.fulfill({status:503,contentType:"application/json",body:"{}"}));
  await page.goto("/control-room");
  await expect(page.getByTestId("runtime-status")).toContainText("UNKNOWN");
  await expect(page.locator("#activeRooms")).toHaveText("—");
  await expect(page.locator("#connectedPlayers")).toHaveText("—");
  await expect(page.locator("#updatedAt")).toContainText("Unavailable");
  await expect(page.locator("#eventFeed")).toContainText("unavailable");
  await page.unroute("**/api/control-room/snapshot");
  await page.locator("#refreshButton").click();
  await expect(page.getByTestId("runtime-status")).toContainText(/RUNTIME VERIFIED|LOCAL \/ UNVERIFIED/);
  await expect(page.locator("#activeRooms")).toHaveText(/^\d+$/);
  await page.route("**/api/control-room/snapshot",route=>route.fulfill({status:503,body:"unavailable"}));
  await page.locator("#refreshButton").click();
  await expect(page.getByTestId("runtime-status")).toContainText("UNKNOWN");
  await expect(page.locator("#activeRooms")).toHaveText("—");
  await expect(page.locator("#controlFingerprint")).toHaveText("unknown");
});
