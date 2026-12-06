import test from "node:test";
import assert from "node:assert/strict";
import { createPark, hasReachedExit, moveOnPark, TILE } from "../park.mjs";

test("unlocking the gate opens a continuous collision-free lane onto the road", () => {
  const park = createPark();
  const player = { x: 55.5 * TILE, y: 19.5 * TILE, radius: 10 };
  moveOnPark(park, player, 2 * TILE, 0, player.radius);
  assert.ok(player.x < 56 * TILE, "the closed gate must stop the player");

  park.exitUnlocked = true;
  moveOnPark(park, player, 2 * TILE, 0, player.radius);
  assert.ok(player.x >= 57 * TILE, "the open gate must let the player step onto the asphalt");
  assert.equal(hasReachedExit(park, player), true, "stepping onto the road should complete the game");
});

test("the open exit triggers as soon as the player steps onto Proletarsky Road", () => {
  const park = createPark();
  const player = {
    x: (park.exit.x - 0.2) * TILE,
    y: (park.exit.y + 0.5) * TILE
  };
  assert.equal(hasReachedExit(park, player), false, "the gate must remain closed until the errand is returned");
  park.exitUnlocked = true;
  assert.equal(hasReachedExit(park, player), true, "entering Proletarsky Road just past the gate should finish the game");
  player.y = (park.exit.y + 2.1) * TILE;
  assert.equal(hasReachedExit(park, player), false, "the player must be on the exit road");
});
