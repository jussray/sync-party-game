import { test, expect } from "@playwright/test";

async function openMoreSync(page) {
  const moreSync = page.locator("#more-sync");
  await expect(moreSync).toHaveJSProperty("open", false);
  await expect(page.locator("#sync-worlds")).not.toBeVisible();
  await moreSync.locator(":scope > summary").click();
  await expect(moreSync).toHaveJSProperty("open", true);
  return page.getByRole("region", { name: "Three ways to read the room." });
}

test("SYNC keeps three distinct experiences available without replacing the live game", async ({ page }) => {
  await page.goto("/");

  // Game-first is the default: authoritative multiplayer controls are immediately visible.
  await expect(page.getByRole("button", { name: /create a game/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /join a game/i })).toBeVisible();

  const worlds = await openMoreSync(page);
  await expect(worlds).toBeVisible();
  await expect(worlds.locator(".sync-world")).toHaveCount(3);

  await expect(worlds.getByRole("link", { name: /Live Site SYNC, play/i })).toHaveAttribute("href", "#app");
  await expect(worlds.getByRole("link", { name: /Chat SYNC, explore/i })).toHaveAttribute("href", "/chat/");
  await expect(worlds.getByRole("link", { name: /Lovable SYNC, visit/i })).toHaveAttribute("href", "https://sync-playtest.lovable.app/");
  await expect(worlds.getByText("PLAYTEST EXPERIENCE")).toBeVisible();
});

test("collapsed edition selector stays accessible on mobile and Chat links to its real route", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const worlds = await openMoreSync(page);
  await expect(worlds.locator(".sync-world")).toHaveCount(3);
  await expect(worlds.getByRole("link", { name: /Lovable SYNC, visit/i })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);

  await worlds.getByRole("link", { name: /Chat SYNC, explore/i }).click();
  await expect(page).toHaveURL(/\/chat\/$/);
  await expect(page.getByText(/predict the prompt/i).first()).toBeVisible();
});
