import { test } from "node:test";
import assert from "node:assert/strict";
import { targetList, playerForSource } from "../custom_components/hauspanel/frontend/lib/musicpage.js";

test("the group Überall comes first among the targets", () => {
  const st = { attributes: { source_list: ["Echo Fresh Kitchen", "Marcos Echo Dot", "Überall"] } };
  assert.deepEqual(targetList(st), ["Überall", "Echo Fresh Kitchen", "Marcos Echo Dot"]);
  assert.deepEqual(targetList(undefined), []);
});

test("a target is matched to its media player by name", () => {
  const hass = {
    entities: { "media_player.spotify": { platform: "spotify" } },
    states: {
      "media_player.spotify": { attributes: { friendly_name: "Echo Fresh Kitchen" } },
      "media_player.echo_k": { attributes: { friendly_name: "Echo  Fresh Kitchen" } },
    },
  };
  assert.equal(playerForSource(hass, "echo fresh kitchen"), "media_player.echo_k");
  assert.equal(playerForSource(hass, "Nirgendwo"), null);
});

import { miniInfo } from "../custom_components/hauspanel/frontend/lib/miniplayer.js";
test("miniInfo: only while playing or paused, never on the Music page or when editing", () => {
  const st = (state) => ({ state, attributes: { media_title: "Song", media_artist: "Band", source: "Echo" } });
  assert.deepEqual(miniInfo(st("playing"), "home", false), { title: "Song", sub: "Band · Echo", playing: true });
  assert.equal(miniInfo(st("paused"), "home", false).playing, false);
  assert.equal(miniInfo(st("idle"), "home", false), null);
  assert.equal(miniInfo(st("playing"), "music", false), null);
  assert.equal(miniInfo(st("playing"), "home", true), null);
  assert.equal(miniInfo(undefined, "home", false), null);
});
