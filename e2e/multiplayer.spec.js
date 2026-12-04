import { test, expect } from "@playwright/test";

const MODES = ["Classic Sync", "Twin", "Odd One Out", "Reverse", "Perfect Sync"];
async function expectSharedMode(host, guest, seenModes) {
  await expect(host.locator(".mode-label")).toBeVisible();
  const mode = (await host.locator(".mode-label").textContent()).trim();
  expect(MODES).toContain(mode);
  expect(seenModes.has(mode)).toBe(false);
  seenModes.add(mode);
  await expect(guest.locator(".mode-label")).toHaveText(mode);
}

async function expectFitsViewport(page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
}

async function expectChatSiteShell(page) {
  await expect(page.locator(".party-home")).toBeVisible();
  await expect(page.locator(".game-logo")).toHaveText(/SYNC/);
  await expect(page.locator(".game-logo")).toBeVisible();
  const art = await page.locator(".game-logo").evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(art).toMatch(/\/founder\/live-(hero|title)\.webp/);
  await expect(page.getByRole("button", { name: new RegExp("Create a game", "i") })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp("Join a game", "i") })).toBeVisible();
}

async function createTwoPlayerRoom(host, guest, hostName = "Ray", guestName = "Night") {
  await host.goto("/");
  await host.getByRole("button", { name: new RegExp("Create a game", "i") }).click();
  await host.getByLabel(/^your nickname$/i).fill(hostName);
  await host.getByRole("button", { name: new RegExp("Create a game", "i") }).click();
  const code = (await host.locator(".room-code").textContent()).trim();

  await guest.goto("/");
  await guest.getByRole("button", { name: new RegExp("Join a game", "i") }).click();
  await guest.getByLabel(/^room code$/i).fill(code);
  await guest.getByLabel(/^nickname$/i).fill(guestName);
  await guest.getByRole("button", { name: new RegExp("Join a game", "i") }).click();
  await expect(host.getByText(guestName, { exact: true })).toBeVisible();
  await expect(host.getByText(/2 connected/)).toBeVisible();
  return code;
}

test("laptop host and phone guest complete, reconnect, and rematch an authoritative game", async ({ browser }) => {
  // Five real multiplayer rounds plus public network/reconnect proof need a bounded total budget.
  // Individual locator assertions retain the configured timeout; no retries or skipped checks.
  test.setTimeout(90_000);
  const hostContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  await host.goto("/");
  await expectChatSiteShell(host);
  const initialTheme = await host.locator("html").getAttribute("data-theme");
  expect(["light", "dark"]).toContain(initialTheme);
  const toggledTheme = initialTheme === "dark" ? "light" : "dark";
  await host.getByRole("button", { name: /Toggle light or dark theme/ }).click();
  await expect(host.locator("html")).toHaveAttribute("data-theme", toggledTheme);
  await host.reload();
  await expect(host.locator("html")).toHaveAttribute("data-theme", toggledTheme);
  await expectChatSiteShell(host);

  await host.getByRole("button", { name: new RegExp("Create a game", "i") }).click();
  await host.getByLabel(/^your nickname$/i).fill("Ray");
  await host.getByRole("button", { name: new RegExp("Create a game", "i") }).click();
  const code = (await host.locator(".room-code").textContent()).trim();

  await guest.goto("/");
  await expectFitsViewport(guest);
  await expectChatSiteShell(guest);
  await guest.getByRole("button", { name: new RegExp("Join a game", "i") }).click();
  await guest.getByLabel(/^room code$/i).fill(code);
  await guest.getByLabel(/^nickname$/i).fill("Night");
  await guest.getByRole("button", { name: new RegExp("Join a game", "i") }).click();
  await expect(host.getByText("Night", { exact: true })).toBeVisible();
  await expect(host.getByText(/2 connected/)).toBeVisible();
  await expectFitsViewport(guest);

  await host.getByRole("button", { name: "Toggle party sound" }).click();
  await expect(host.locator("#audioState")).toHaveText("Sound is on. Adjust your mix below.");
  await host.getByRole("button", { name: /start game/i }).click();
  await expect(guest.getByText(/Round 1 of/)).toBeVisible();
  const seenModes = new Set();
  await expectSharedMode(host, guest, seenModes);
  await expectFitsViewport(guest);

  await host.locator(".choice").first().click();
  await expect(host.locator("#lastSound")).toHaveText("Last cue: lock");
  await expect(guest.locator(".choice.selected")).toHaveCount(0);
  await expect(guest.getByText(/Choice locked/)).toHaveCount(0);
  await expect(guest.locator(".choice").first()).toBeEnabled();

  await guest.locator(".choice").first().click();
  await expect(host.getByText(/ROOM SYNC/)).toBeVisible();
  await expect(host.locator("#lastSound")).toHaveText("Last cue: reveal");
  await expect(host.getByText("100%", { exact: true })).toBeVisible();
  await expect(guest.getByText("100%", { exact: true })).toBeVisible();
  await expectFitsViewport(guest);

  const guestIdentityBeforeReload = await guest.evaluate((roomCode) => localStorage.getItem(`sync.room.${roomCode}`), code);
  expect(guestIdentityBeforeReload).toBeTruthy();

  await guest.reload();
  await expect(guest).toHaveURL(new RegExp(`room=${code}`));
  await expect(guest.getByText(/ROOM SYNC/)).toBeVisible();
  await expect(guest.getByText("100%", { exact: true })).toBeVisible();
  const guestIdentityAfterReload = await guest.evaluate((roomCode) => localStorage.getItem(`sync.room.${roomCode}`), code);
  expect(guestIdentityAfterReload).toBe(guestIdentityBeforeReload);
  await expectFitsViewport(guest);

  for (let round = 2; round <= 5; round += 1) {
    await host.getByRole("button", { name: /next round/i }).click();
    await expect(host.getByText(new RegExp(`Round ${round} of`))).toBeVisible();
    await expect(guest.getByText(new RegExp(`Round ${round} of`))).toBeVisible();
    await expectSharedMode(host, guest, seenModes);
    await expectFitsViewport(guest);

    await host.locator(".choice").first().click();
    await expect(host.locator("#lastSound")).toHaveText("Last cue: lock");
    await expect(guest.locator(".choice.selected")).toHaveCount(0);
    await expect(guest.locator(".choice").first()).toBeEnabled();
    await guest.locator(".choice").first().click();
    await expect(host.getByText(/ROOM SYNC/)).toBeVisible();
    await expect(guest.getByText(/ROOM SYNC/)).toBeVisible();
    await expect(host.locator("#lastSound")).toHaveText("Last cue: reveal");
    await expect(host.getByText("100%", { exact: true })).toBeVisible();
    await expect(guest.getByText("100%", { exact: true })).toBeVisible();
    await expectFitsViewport(guest);
  }

  expect([...seenModes].sort()).toEqual([...MODES].sort());
  await host.getByRole("button", { name: new RegExp("See final scores", "i") }).click();
  await expect(host.getByText(/GAME OVER/)).toBeVisible();
  await expect(host.locator("#lastSound")).toHaveText("Last cue: win");
  await expect(guest.getByText(/GAME OVER/)).toBeVisible();
  await expect(host.getByText(/FINAL ROOM SYNC/)).toBeVisible();
  await expect(guest.getByText(/FINAL ROOM SYNC/)).toBeVisible();
  await expectFitsViewport(guest);

  await host.getByRole("button", { name: new RegExp("Play again", "i") }).click();
  await expect(host.getByText(/Round 1 of/)).toBeVisible();
  await expect(guest.getByText(/Round 1 of/)).toBeVisible();
  await expectSharedMode(host, guest, new Set());
  await expect(host).toHaveURL(new RegExp(`room=${code}`));
  await expect(guest).toHaveURL(new RegExp(`room=${code}`));
  await expectFitsViewport(guest);

  await hostContext.close();
  await guestContext.close();
});

test("Durable Object alarm reveals a round when players do not answer", async ({ browser }) => {
  const hostContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  await createTwoPlayerRoom(host, guest, "TimerHost", "TimerGuest");
  await host.getByRole("button", { name: "Toggle party sound" }).click();
  await expect(host.locator("#audioState")).toHaveText("Sound is on. Adjust your mix below.");
  await host.getByRole("button", { name: /start game/i }).click();
  await expect(host.getByText(/Round 1 of/)).toBeVisible();
  await expect(guest.getByText(/Round 1 of/)).toBeVisible();

  await expect(host.locator("#lastSound")).toHaveText(/Last cue: tick-[1-5]/, { timeout: 15000 });
  await expect(host.locator("#gameCard")).toHaveClass(/pressure/);
  await expect(host.getByText(/ROOM SYNC/)).toBeVisible({ timeout: 20000 });
  await expect(guest.getByText(/ROOM SYNC/)).toBeVisible({ timeout: 20000 });
  await expect(host.getByText("0%", { exact: true })).toBeVisible();
  await expect(guest.getByText("0%", { exact: true })).toBeVisible();
  await expectFitsViewport(guest);

  await hostContext.close();
  await guestContext.close();
});
