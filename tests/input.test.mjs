import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGameKey } from "../input.mjs";

test("game controls follow physical WASD and action keys under a Russian layout", () => {
  assert.equal(normalizeGameKey({ key: "ц", code: "KeyW" }), "w");
  assert.equal(normalizeGameKey({ key: "ф", code: "KeyA" }), "a");
  assert.equal(normalizeGameKey({ key: "ы", code: "KeyS" }), "s");
  assert.equal(normalizeGameKey({ key: "в", code: "KeyD" }), "d");
  assert.equal(normalizeGameKey({ key: "у", code: "KeyE" }), "e");
  assert.equal(normalizeGameKey({ key: "о", code: "KeyJ" }), "j");
});

test("arrows and space keep their existing canonical controls", () => {
  assert.equal(normalizeGameKey({ key: "ArrowLeft", code: "ArrowLeft" }), "arrowleft");
  assert.equal(normalizeGameKey({ key: " ", code: "Space" }), " ");
});
