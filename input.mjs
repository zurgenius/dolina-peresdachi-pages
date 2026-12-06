const physicalKeys = {
  KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyJ: "j", KeyE: "e",
  ArrowUp: "arrowup", ArrowDown: "arrowdown", ArrowLeft: "arrowleft", ArrowRight: "arrowright",
  Space: " "
};

export function normalizeGameKey(event) {
  return physicalKeys[event.code] ?? event.key.toLowerCase();
}
