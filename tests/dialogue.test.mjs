import test from "node:test";
import assert from "node:assert/strict";
import { makeDialogue, dialogueRoles, dialogueEvents } from "../dialogue.mjs";
import { createRunState } from "../game-state.mjs";
import { advancePotion, resolveOutcome, shiftHorizontally, takeDamage } from "../mechanics.mjs";

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
}

test("each NPC has varied, event-specific dialogue for 20 repetitions", () => {
  let seed = 17;
  for (const role of dialogueRoles) for (const event of dialogueEvents) {
    const random = randomFrom(seed++);
    const lines = Array.from({ length: 20 }, (_, i) => makeDialogue(role, event, random, i ? "previous" : "").line);
    assert.ok(new Set(lines).size >= 5, `${role}/${event} should have at least five lines`);
    assert.ok(lines.every(line => line.length > 20 && /[.!?]$/.test(line)), `${role}/${event} lines should be complete sentences`);
    assert.ok(lines.every(line => line.split(". ").every(sentence => sentence[0] === sentence[0].toUpperCase())), `${role}/${event} sentence starts should be capitalized`);
  }
});

test("unknown dialogue never interrupts the game", () => {
  assert.equal(makeDialogue("unknown", "meet"), null);
  assert.equal(makeDialogue("alchemist", "unknown"), null);
});

test("a fresh run restores the level state and rolls new NPC positions", () => {
  const first = createRunState(() => 0);
  first.health = 1;
  first.time = 2;
  first.antidoteItem.taken = true;
  const restarted = createRunState(() => .99);
  assert.equal(restarted.health, 3);
  assert.equal(restarted.time, 120);
  assert.equal(restarted.antidoteItem.taken, false);
  assert.equal(restarted.player.x, 60);
  assert.notDeepEqual(restarted.npcs.map(npc => npc.x), first.npcs.map(npc => npc.x));
});

test("repeating a line rolls a different combination", () => {
  const random = randomFrom(32);
  const first = makeDialogue("spirit", "attack", random).line;
  assert.notEqual(makeDialogue("spirit", "attack", random, first).line, first);
});

test("the exit, zero health, and the clock resolve to the correct outcome", () => {
  assert.equal(resolveOutcome(3, 1, true), "win");
  assert.equal(resolveOutcome(0, 1, true), "health");
  assert.equal(resolveOutcome(1, 0, true), "time");
  assert.equal(resolveOutcome(3, 1, false), null);
});

test("damage removes one heart and blocks another hit for two seconds", () => {
  assert.deepEqual(takeDamage(3, 0), { health: 2, invincible: 2 });
  assert.equal(takeDamage(2, 1.9), null);
  assert.equal(takeDamage(0, 0), null);
});

test("potion displacement stops at thin walls and respects the level boundaries", () => {
  const actor = { x: 100, y: 10, w: 20, h: 20 };
  const wall = { x: 180, y: 0, w: 2, h: 80 };
  assert.equal(shiftHorizontally(actor, 125, 500, [wall]), 160);
  assert.equal(shiftHorizontally({ ...actor, x: 300 }, -125, 500, [wall]), 182);
  assert.equal(shiftHorizontally({ ...actor, y: 100 }, 125, 500, [wall]), 225);
  assert.equal(shiftHorizontally({ ...actor, x: 480 }, 125, 500, []), 500);
  assert.equal(shiftHorizontally({ ...actor, x: 10 }, -125, 500, []), 0);
});

test("the potion warns for one second, shifts the player, then waits 8–12 seconds", () => {
  const random = () => .5;
  const warning = advancePotion({ wait: 1.5, warning: 0, effect: 0, antidote: 0 }, .5, random);
  assert.equal(warning.warning, 1);
  assert.equal(warning.shifted, 0);
  const trigger = advancePotion(warning, 1, random);
  assert.equal(trigger.warning, 0);
  assert.equal(trigger.effect, 4);
  assert.equal(trigger.shifted, 100);
  assert.equal(trigger.wait, 10);
});

test("antidote suppresses potion warnings and movement until it expires", () => {
  const safe = advancePotion({ wait: .2, warning: .8, effect: 0, antidote: 3 }, 1, () => .5);
  assert.equal(safe.antidote, 2);
  assert.equal(safe.warning, 0);
  assert.equal(safe.shifted, 0);
  const expired = advancePotion({ wait: .2, warning: 0, effect: 0, antidote: 0 }, .3, () => .5);
  assert.equal(expired.shifted, 100);
});

test("potion impulses recur 8–12 seconds apart, including the four-second effect", () => {
  const random = () => .25;
  let elapsed = 0;
  let potion = advancePotion({ wait: .1, warning: .1, effect: 0, antidote: 0 }, .1, random);
  assert.equal(potion.effect, 4);
  potion = { ...potion, shifted: 0 };
  while (potion.shifted === 0) {
    potion = advancePotion(potion, 1, random);
    elapsed++;
  }
  assert.ok(elapsed >= 8 && elapsed <= 12);
});
