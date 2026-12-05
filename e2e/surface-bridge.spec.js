import { test, expect } from "@playwright/test";

const RETIRED_CHAT_ORIGIN = "https://sync-party.p9s5nbwqyt.chatgpt.site";

test("Cloudflare and same-origin chat surfaces expose one shared game authority", async ({ request }) => {
  const cloudflareResponse = await request.get("/api/surfaces/cloudflare");
  const chatResponse = await request.get("/api/surfaces/chat");
  expect(cloudflareResponse.ok()).toBeTruthy();
  expect(chatResponse.ok()).toBeTruthy();

  const cloudflare = await cloudflareResponse.json();
  const chat = await chatResponse.json();
  expect(cloudflare.shared_game).toEqual(chat.shared_game);
  expect(cloudflare.presentation.id).not.toBe(chat.presentation.id);
  expect(cloudflare.fingerprint).not.toBe(chat.fingerprint);
  expect(chat.presentation.mirror_target).toBeNull();
  expect(chat.presentation.mirror_status).toBe("retired");
  expect(chat.presentation.historical_mirror_target).toBe(RETIRED_CHAT_ORIGIN);
  expect(chat.shared_game.same_room_cross_surface).toBe(true);
});

test("same-origin chat client can create and join the authoritative room", async ({ request }) => {
  const create = await request.post("/api/rooms/create", {
    headers: { "content-type": "application/json", "x-sync-surface": "chat" },
    data: { name: "ChatHost", surface: "chat" }
  });
  expect(create.ok()).toBeTruthy();
  const room = await create.json();

  const join = await request.post(`/api/rooms/${room.code}/join`, {
    headers: { "content-type": "application/json", "x-sync-surface": "chat" },
    data: { name: "ChatGuest", surface: "chat" }
  });
  expect(join.ok()).toBeTruthy();
  const guest = await join.json();
  expect(guest.code).toBe(room.code);
});

test("surface gateway denies the retired chat mirror and unknown cross-origin clients", async ({ request }) => {
  const retired = await request.get("/api/surfaces/chat", { headers: { origin: RETIRED_CHAT_ORIGIN } });
  expect(retired.status()).toBe(403);

  const denied = await request.get("/api/surfaces/chat", { headers: { origin: "https://example.com" } });
  expect(denied.status()).toBe(403);
});

test("shared client SDK remains importable by an independent frontend", async ({ request }) => {
  const response = await request.get("/sync-client.js", { headers: { origin: RETIRED_CHAT_ORIGIN } });
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  expect(response.headers()["cross-origin-resource-policy"]).toBe("cross-origin");
  const source = await response.text();
  expect(source).toContain("createSyncClient");
  expect(source).toContain("websocketUrl");
});
