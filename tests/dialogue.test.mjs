import test from "node:test";
import assert from "node:assert/strict";
import { makeDialogue, dialogueRoles, dialogueEvents } from "../dialogue.mjs";
import { createRunState } from "../game-state.mjs";
import { advancePotion, resolveOutcome, stunNearestNpc, takeDamage } from "../mechanics.mjs";

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
}

test("dialogue is built from role/event-conditioned words and varies across repetitions", () => {
  let seed = 17;
  for (const role of dialogueRoles) for (const event of dialogueEvents) {
    const random = randomFrom(seed++);
    const object = event === "build" ? "лавку" : event === "attack" ? "искру" : "мост";
    const lines = Array.from({ length: 40 }, () => makeDialogue(role, event, { object, place: "у речной тропы" }, random).line);
    assert.ok(new Set(lines).size >= 5, `${role}/${event} should yield five different generated lines`);
    assert.ok(lines.every(line => line.length > 16 && /[.!?]$/.test(line)));
    assert.ok(lines.every(line => /мост|троп/.test(line)), "world context should appear in the line");
    assert.ok(lines.every(line => line.includes(object)), "event object should appear in the generated sentence");
  }
});

test("role and event affect the vocabulary, and unknown input is safely ignored", () => {
  const alchemist = makeDialogue("alchemist", "build", { object: "лавка", place: "у моста" }, randomFrom(1)).line;
  const ghost = makeDialogue("spirit", "build", { object: "лавка", place: "у моста" }, randomFrom(1)).line;
  assert.notEqual(alchemist, ghost);
  assert.equal(makeDialogue("unknown", "meet", {}, Math.random), null);
  assert.equal(makeDialogue("alchemist", "unknown", {}, Math.random), null);
});

test("the NPC generator supports the expected roles and world events", () => {
  assert.deepEqual(dialogueRoles, ["alchemist", "spirit", "student"]);
  assert.deepEqual(dialogueEvents, ["meet", "request", "attack", "build"]);
});

test("the game ends at the exit only while alive and on time, and damage has a two-second cooldown", () => {
  assert.equal(resolveOutcome(3, 1, true), "win");
  assert.equal(resolveOutcome(0, 1, true), "health");
  assert.equal(resolveOutcome(1, 0, true), "time");
  assert.equal(resolveOutcome(2, 1, false), null);
  assert.deepEqual(takeDamage(3, 0), { health: 2, invincible: 2 });
  assert.equal(takeDamage(2, 1.9), null);
});

test("the potion warns before a safe displacement and antidote suppresses it", () => {
  const random = () => .5;
  const warning = advancePotion({ antidote: 0, effect: 0, wait: 1.5, warning: 0 }, .5, random);
  assert.equal(warning.warning, 1);
  assert.equal(warning.shifted, 0);
  const shift = advancePotion(warning, 1, random);
  assert.equal(shift.shifted, 100);
  assert.equal(shift.effect, 4);
  const safe = advancePotion({ antidote: 3, effect: 0, wait: .2, warning: .8 }, 1, random);
  assert.equal(safe.antidote, 2);
  assert.equal(safe.warning, 0);
  assert.equal(safe.shifted, 0);
});

test("magic stuns the nearest NPC in front and cancels a pending build", () => {
  const npc = { x: 45, y: 0, building: { x: 2, y: 3 }, stun: 0 };
  const farther = { x: 58, y: 0, stun: 0 };
  const behind = { x: -12, y: 0, stun: 0 };
  const target = stunNearestNpc([farther, behind, npc], { x: 0, y: 0, facingX: 1, facingY: 0 });
  assert.equal(target, npc);
  assert.equal(npc.stun, 3);
  assert.equal(npc.building, null);
  assert.equal(farther.stun, 0);
  assert.equal(stunNearestNpc([behind], { x: 0, y: 0, facingX: 1, facingY: 0 }), null);
});

test("a fresh run restores health, time, and antidote and randomizes NPC starts", () => {
  const first = createRunState(() => .1);
  const other = createRunState(() => .9);
  first.health = 1; first.time = 2; first.antidoteItem.taken = true; first.questItem.taken = true; first.quest.stage = "complete";
  assert.equal(other.health, 3);
  assert.equal(other.time, 300);
  assert.equal(other.antidoteItem.taken, false);
  assert.equal(other.npcs.length, 7);
  assert.equal(other.npcs[0].id, 0);
  assert.equal(other.npcs[0].questGiver, true);
  assert.equal(other.park.exitUnlocked, false);
  assert.equal(other.quest.stage, "available");
  assert.equal(other.questItem.taken, false);
  assert.equal(other.questItem.x, (other.park.landmarks.picnic11.x + .5) * 32);
  assert.notEqual(other.questItem.x, other.antidoteItem.x, "quest elixir and antidote are distinct pickups");
  assert.ok(other.npcs.slice(1).every(npc => [0, 1, 4].includes(other.park.terrain[Math.floor(npc.y / 32)][Math.floor(npc.x / 32)])));
  assert.ok(other.npcs.every(npc => npc.questGiver || npc.route?.length > 1), "each roaming NPC starts with a reachable route");
  assert.notDeepEqual(other.npcs.map(npc => npc.x), first.npcs.map(npc => npc.x));
});
