import test from "node:test";
import assert from "node:assert/strict";
import { createPark, hasReachedExit, TILE } from "../park.mjs";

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
