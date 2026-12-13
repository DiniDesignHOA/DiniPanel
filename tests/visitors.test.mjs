// Last movements and visitors (A263): Frigate's pictures and clips through the signed-in API, not the notification proxy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIB } from "./fake.mjs";

const { frigatePaths, signedPath, PAD_S, CLIP_MAX_S } = await import(LIB + "visitors.js");

test("A263: thumbnail, snapshot and the recording of the event's span, with a few seconds around it; a running event up to now", () => {
  const e = { id: "1734.5-abc", instance: "frigate", camera: "einfahrt", start_time: 1765600000.4, end_time: 1765600030.2 };
  const p = frigatePaths(e);
  assert.equal(p.thumb, "/api/frigate/frigate/thumbnail/1734.5-abc");
  assert.equal(p.snapshot, "/api/frigate/frigate/snapshot/1734.5-abc");
  assert.equal(p.clip, `/api/frigate/frigate/recording/einfahrt/start/${1765600000 - PAD_S}/end/${1765600031 + PAD_S}`);
  assert.doesNotMatch(p.thumb + p.snapshot + p.clip, /notifications/);
  const running = frigatePaths({ ...e, end_time: null }, 1765600100);
  assert.match(running.clip, new RegExp(`/end/${1765600100 + PAD_S}$`));
  // A parked car, hours without an end: the first two minutes.
  const parked = frigatePaths({ ...e, end_time: null }, 1765600000 + 7200);
  assert.match(parked.clip, new RegExp(`/end/${Math.ceil(1765600000.4 + CLIP_MAX_S) + PAD_S}$`));
});

test("A263: a path is signed once and kept while it is valid", async () => {
  const asked = [];
  const hass = { callWS: async (m) => { asked.push(m); return { path: `${m.path}?authSig=x${asked.length}` }; } };
  assert.equal(await signedPath(hass, "/api/frigate/f/thumbnail/1"), "/api/frigate/f/thumbnail/1?authSig=x1");
  assert.equal(await signedPath(hass, "/api/frigate/f/thumbnail/1"), "/api/frigate/f/thumbnail/1?authSig=x1", "from memory");
  assert.equal(asked.length, 1);
  assert.equal(asked[0].type, "auth/sign_path");
  assert.equal(asked[0].expires, 3600);
});
