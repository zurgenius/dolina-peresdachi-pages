import test from "node:test";
import assert from "node:assert/strict";
import { objectivePointer } from "../navigation.mjs";

test("an offscreen active objective gets a pointer on the nearest safe screen edge", () => {
  const pointer = objectivePointer({ x: 43, y: 19 }, { x: 0, y: 0 }, 960, 540);
  assert.ok(pointer);
  assert.equal(pointer.x, 912);
  assert.ok(pointer.y > 142 && pointer.y < 492);
});

test("an objective already visible in the play area does not get an edge pointer", () => {
  assert.equal(objectivePointer({ x: 5, y: 5 }, { x: 0, y: 0 }, 960, 540), null);
});
