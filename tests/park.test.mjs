import test from "node:test";
import assert from "node:assert/strict";
import { advanceBuilder, COLS, createPark, findPath, isWalkable, moveOnPark, placeObstacle, ROWS, TILE } from "../park.mjs";

test("the park follows the river valley eastward with the city roads on its north and east edges", () => {
  const park = createPark();
  assert.equal(COLS, 60);
  assert.equal(ROWS, 48);
  assert.equal(park.terrain[12][30], 5, "Kolobashkina crosses the northern map");
  assert.equal(park.terrain[20][58], 5, "Proletarsky runs along the eastern edge");
  assert.equal(isWalkable(park, 5.5, 8.5), false, "city blocks outside the park are not an alternate exit");
  assert.equal(isWalkable(park, 30.5, 15.5), true, "the north sidewalk remains connected to the park");
  assert.ok(park.river[0].x < park.river.at(-1).x, "Cherтановка flows across the valley");
  assert.ok(park.river[Math.floor(park.river.length / 2)].y > park.river[0].y + 5, "the river bends south into the park");
  assert.equal(park.landmarks.picnic11.x, 24);
  assert.equal(park.landmarks.picnic11.y, 40);
  assert.ok(park.bridges.length >= 3);
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
  assert.ok(findPath(park, park.landmarks.picnic11, park.landmarks.questGiver));
});

test("the continuous park has a reachable exit, river crossings, and closed outer bounds", () => {
  const park = createPark();
  assert.equal(findPath(park, park.start, park.exit), null, "the exit is gated until the quest is complete");
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
  park.exitUnlocked = true;
  assert.ok(findPath(park, park.start, park.exit));
  assert.equal(isWalkable(park, -1, 0), false);
  assert.ok(park.bridges.length >= 2);
  assert.ok(park.river.length > 20);
  for (const bridge of park.bridges) assert.ok(isWalkable(park, bridge.x, bridge.y));
});

test("NPC obstacles alter movement but are rejected if they cut off the exit", () => {
  const park = createPark();
  const route = findPath(park, park.start, park.landmarks.picnic11);
  assert.ok(route.length > 10);
  const result = placeObstacle(park, route[Math.floor(route.length / 2)], park.start, park.landmarks.picnic11);
  assert.equal(result.placed, true);
  assert.equal(isWalkable(park, result.obstacle.x, result.obstacle.y), false);
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
  const full = { ...park, obstacles: Array.from({ length: park.maxObstacles }, () => ({ x: -5, y: -5 })) };
  assert.equal(placeObstacle(full, { x: 27, y: 10 }, park.start).placed, false);
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
});

test("reaching the eight-obstacle cap never removes the player's route to the active objective", () => {
  const park = createPark();
  for (let y = 2; y < ROWS - 2 && park.obstacles.length < park.maxObstacles; y++) {
    for (let x = 2; x < COLS - 4 && park.obstacles.length < park.maxObstacles; x++) {
      placeObstacle(park, { x, y }, park.start, park.landmarks.picnic11);
      assert.ok(findPath(park, park.start, park.landmarks.picnic11));
    }
  }
  assert.equal(park.obstacles.length, park.maxObstacles);
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
});

test("NPC building preserves access to the quest giver even while the bottle is the active objective", () => {
  const park = createPark();
  park.activeGoal = park.landmarks.picnic11;
  const result = placeObstacle(park, park.landmarks.questGiver, park.start, park.activeGoal);
  assert.equal(result.placed, false, "the builder must not block the only quest-giver tile");
  assert.ok(findPath(park, park.start, park.landmarks.questGiver));
  assert.ok(findPath(park, park.start, park.landmarks.picnic11));
});

test("NPCs never finish a build on top of a roaming character", () => {
  const park = createPark();
  const candidate = { x: 20, y: 34 };
  const occupant = { x: (candidate.x + .5) * TILE, y: (candidate.y + .5) * TILE, radius: 10 };
  const result = placeObstacle(park, candidate, park.start, park.landmarks.picnic11, [occupant]);
  assert.equal(result.placed, false);
  assert.equal(park.obstacles.length, 0);
});

test("a builder that enters its planned cell cannot trap itself", () => {
  const park = createPark();
  const npc = { x: 12 * TILE, y: 18 * TILE, buildCooldown: 0, building: null };
  const goal = park.landmarks.picnic11;
  advanceBuilder(park, npc, park.start, .01, () => 0, goal);
  assert.ok(npc.building);
  npc.x = (npc.building.x + .5) * TILE;
  npc.y = (npc.building.y + .5) * TILE;
  const result = advanceBuilder(park, npc, park.start, 1.4, () => 0, goal);
  assert.equal(result, null);
  assert.equal(park.obstacles.length, 0);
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
  park.exitUnlocked = true;
  assert.ok(isWalkable(park, park.exit.x, park.exit.y));
  const builtPark = createPark();
  assert.ok(placeObstacle(builtPark, candidate, builtPark.start).placed);
  const walker = { x: 9.5 * TILE, y: 18.5 * TILE };
  moveOnPark(builtPark, walker, TILE, 0);
  assert.ok(walker.x < 10 * TILE, "a placed obstacle blocks the player");
});

test("movement follows bridges, stops at riverbanks, and stays within the park", () => {
  const park = createPark();
  const bridge = park.bridgeCenters[0];
  const actor = { x: bridge.x * TILE, y: (bridge.y - 3.5) * TILE };
  moveOnPark(park, actor, 0, TILE * 7);
  assert.ok(actor.y > (bridge.y + 2) * TILE, "crosses the river on a north-south bridge");
  const bankX = 20, bankY = park.river.find(point => point.x === bankX).y;
  const bank = { x: (bankX + .5) * TILE, y: (bankY - 1.5) * TILE };
  for (let step = 0; step < 24; step++) moveOnPark(park, bank, 0, TILE / 8);
  assert.ok(bank.y < (bankY + 1) * TILE, "river blocks movement away from a bridge");
  const edge = { x: 1.5 * TILE, y: 1.5 * TILE };
  moveOnPark(park, edge, -400, -400);
  assert.ok(edge.x > TILE && edge.y > TILE);
});

test("a large potion-like displacement cannot tunnel through a tree", () => {
  const park = createPark();
  const tree = park.trees.find(item => isWalkable(park, item.x - 1 + .5, item.y + .5));
  assert.ok(tree);
  const actor = { x: (tree.x - 1.5) * TILE, y: (tree.y + .5) * TILE };
  moveOnPark(park, actor, TILE * 4, 0);
  assert.ok(actor.x < tree.x * TILE, "movement must stop before the tree even when the displacement is large");
});
