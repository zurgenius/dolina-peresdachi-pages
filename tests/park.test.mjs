import test from "node:test";
import assert from "node:assert/strict";
import { advanceBuilder, createPark, findPath, isWalkable, moveOnPark, placeObstacle, TILE } from "../park.mjs";

test("the continuous park has a reachable exit, river crossings, and closed outer bounds", () => {
  const park = createPark();
  assert.ok(findPath(park, park.start, park.exit));
  assert.equal(isWalkable(park, -1, 0), false);
  assert.ok(park.bridges.length >= 2);
  assert.ok(park.river.length > 20);
  for (const bridge of park.bridges) assert.ok(isWalkable(park, bridge.x, bridge.y));
});

test("NPC obstacles alter movement but are rejected if they cut off the exit", () => {
  const park = createPark();
  const route = findPath(park, park.start, park.exit);
  assert.ok(route.length > 10);
  const result = placeObstacle(park, route[Math.floor(route.length / 2)], park.start);
  assert.equal(result.placed, true);
  assert.equal(isWalkable(park, result.obstacle.x, result.obstacle.y), false);
  assert.ok(findPath(park, park.start, park.exit));
  const full = { ...park, obstacles: Array.from({ length: park.maxObstacles }, () => ({ x: -5, y: -5 })) };
  assert.equal(placeObstacle(full, { x: 27, y: 10 }, park.start).placed, false);
  assert.ok(findPath(park, park.start, park.exit));
});

test("reaching the eight-obstacle cap never removes the player's route to the road", () => {
  const park = createPark();
  for (let y = 2; y < 34 && park.obstacles.length < park.maxObstacles; y++) {
    for (let x = 2; x < 48 && park.obstacles.length < park.maxObstacles; x++) {
      placeObstacle(park, { x, y }, park.start);
      assert.ok(findPath(park, park.start, park.exit));
    }
  }
  assert.equal(park.obstacles.length, park.maxObstacles);
  assert.ok(findPath(park, park.start, park.exit));
});

test("a builder visibly prepares and then places a real blocking obstacle", () => {
  const park = createPark();
  const npc = { x: 12 * 32, y: 18 * 32, buildCooldown: 0, building: null };
  assert.equal(advanceBuilder(park, npc, park.start, 0.01, () => 0), null);
  assert.ok(npc.building, "building state should be visible before placement");
  const placed = advanceBuilder(park, npc, park.start, 1.4, () => 0);
  assert.ok(placed);
  assert.ok(park.obstacles.includes(placed));
  assert.equal(isWalkable(park, placed.x + 0.5, placed.y + 0.5), false);
});

test("the same cell cannot be built twice and the exit tile remains open", () => {
  const park = createPark();
  const candidate = { x: 10, y: 18 };
  const first = placeObstacle(park, candidate, park.start);
  if (first.placed) assert.equal(placeObstacle(park, candidate, park.start).placed, false);
  assert.ok(isWalkable(park, park.exit.x, park.exit.y));
  const builtPark = createPark();
  assert.ok(placeObstacle(builtPark, candidate, builtPark.start).placed);
  const walker = { x: 9.5 * TILE, y: 18.5 * TILE };
  moveOnPark(builtPark, walker, TILE, 0);
  assert.ok(walker.x < 10 * TILE, "a placed obstacle blocks the player");
});

test("movement follows bridges, stops at riverbanks, and stays within the park", () => {
  const park = createPark();
  const actor = { x: 23.5 * TILE, y: 18.5 * TILE };
  moveOnPark(park, actor, TILE, 0);
  assert.ok(actor.x > 23.5 * TILE, "crosses on the middle bridge");
  const bank = { x: 23.5 * TILE, y: 10.5 * TILE };
  for (let step = 0; step < 24; step++) moveOnPark(park, bank, TILE / 8, 0);
  assert.ok(bank.x < 25 * TILE && bank.x > 23.5 * TILE, "river blocks movement away from a bridge");
  const edge = { x: 1.5 * TILE, y: 1.5 * TILE };
  moveOnPark(park, edge, -400, -400);
  assert.ok(edge.x > TILE && edge.y > TILE);
});

test("a large potion-like displacement cannot tunnel through a tree", () => {
  const park = createPark();
  const actor = { x: 17.5 * TILE, y: 2.5 * TILE };
  assert.equal(park.terrain[2][18], 3, "the test target is a tree");
  moveOnPark(park, actor, 100, 0);
  assert.ok(actor.x < 18 * TILE, "movement must stop before the tree even when the displacement is large");
});
