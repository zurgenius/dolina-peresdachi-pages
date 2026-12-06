import test from "node:test";
import assert from "node:assert/strict";
import { createPark, hasReachedExit, TILE } from "../park.mjs";

test("the open exit triggers anywhere inside its marked road cell", () => {
  const park = createPark();
  const player = {
    x: (park.exit.x + 0.1) * TILE,
    y: (park.exit.y + 0.5) * TILE
  };
  assert.equal(hasReachedExit(park, player), false, "the gate must remain closed until the errand is returned");
  park.exitUnlocked = true;
  assert.equal(hasReachedExit(park, player), true, "the exit should not require touching a narrow pixel strip");
  player.y = (park.exit.y + 2.1) * TILE;
  assert.equal(hasReachedExit(park, player), false, "the player must be on the exit road");
});
