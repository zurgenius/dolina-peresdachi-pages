import test from "node:test";
import assert from "node:assert/strict";
import { advanceQuest } from "../quest.mjs";
import { createRunState, syncQuestWorld } from "../game-state.mjs";
import { findPath, hasReachedExit, moveOnPark, TILE } from "../park.mjs";

function walkTo(park, actor, target) {
  const route = findPath(park, { x: actor.x / TILE, y: actor.y / TILE }, target);
  assert.ok(route, `route should exist to ${target.x},${target.y}`);
  for (const cell of route.slice(1)) {
    const before = { x: actor.x, y: actor.y };
    moveOnPark(park, actor, (cell.x + .5) * TILE - actor.x, (cell.y + .5) * TILE - actor.y, actor.radius);
    assert.ok(Math.hypot(actor.x - (cell.x + .5) * TILE, actor.y - (cell.y + .5) * TILE) < 2 || Math.hypot(actor.x - before.x, actor.y - before.y) === 0, "walkable path step should not tunnel through geometry");
  }
  assert.ok(Math.hypot(actor.x - (target.x + .5) * TILE, actor.y - (target.y + .5) * TILE) < 2, "hero should reach the objective tile");
}

test("the player must accept, collect the field elixir, and return it to its quest giver", () => {
  const quest = { stage: "available", giverId: 4 };
  assert.equal(advanceQuest(quest, "turn-in", 4), false);
  assert.equal(quest.stage, "available");
  assert.equal(advanceQuest(quest, "accept", 4), true);
  assert.equal(quest.stage, "find-elixir");
  assert.equal(advanceQuest(quest, "turn-in", 4), false);
  assert.equal(advanceQuest(quest, "collect"), true);
  assert.equal(quest.stage, "return-elixir");
  assert.equal(advanceQuest(quest, "turn-in", 5), false, "another NPC cannot accept the item");
  assert.equal(advanceQuest(quest, "turn-in", 4), true);
  assert.equal(quest.stage, "complete");
  assert.equal(advanceQuest(quest, "collect"), false, "a finished errand cannot restart");
  assert.equal(quest.stage, "complete");
});

test("invalid quest events leave the current task unchanged", () => {
  const quest = { stage: "find-elixir", giverId: 0 };
  assert.equal(advanceQuest(quest, "unknown", 0), false);
  assert.equal(advanceQuest(quest, "accept", 1), false);
  assert.equal(quest.stage, "find-elixir");
});

test("the complete pickup, return, and exit route works with real park collisions", () => {
  const game = createRunState(() => .37);
  const playerCell = { x: game.player.x / TILE, y: game.player.y / TILE };
  const giver = game.park.landmarks.questGiver;
  const bottle = game.park.landmarks.picnic11;
  const exit = game.park.exit;
  assert.equal(game.park.exitUnlocked, false);
  assert.notEqual(game.park.terrain[bottle.y][bottle.x], 2);
  walkTo(game.park, game.player, giver);
  assert.equal(advanceQuest(game.quest, "accept", 0), true);
  syncQuestWorld(game);
  assert.equal(game.park.exitUnlocked, false);
  assert.deepEqual(game.park.activeGoal, bottle);
  walkTo(game.park, game.player, bottle);
  assert.equal(advanceQuest(game.quest, "collect"), true);
  syncQuestWorld(game);
  assert.deepEqual(game.park.activeGoal, giver);
  walkTo(game.park, game.player, giver);
  assert.equal(advanceQuest(game.quest, "turn-in", 0), true);
  syncQuestWorld(game);
  assert.equal(game.park.exitUnlocked, true);
  assert.deepEqual(game.park.activeGoal, exit);
  walkTo(game.park, game.player, exit);
  assert.equal(game.quest.stage, "complete");
  assert.equal(hasReachedExit(game.park, game.player), true);
});
