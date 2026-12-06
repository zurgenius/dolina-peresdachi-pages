import { COLS, ROWS, TILE, createPark, findPath, isWalkable } from "./park.mjs";

export const WIDTH = 960;
export const HEIGHT = 540;
export const WORLD_WIDTH = COLS * TILE;
export const WORLD_HEIGHT = ROWS * TILE;
const roles = ["alchemist", "spirit", "student"];
const randomBetween = (random, min, max) => min + random() * (max - min);

function randomParkCell(park, random, avoid) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const cell = { x: 2 + Math.floor(random() * (COLS - 4)), y: 2 + Math.floor(random() * (ROWS - 4)) };
    if (isWalkable(park, cell.x + 0.5, cell.y + 0.5) && Math.hypot(cell.x - avoid.x, cell.y - avoid.y) > 6) return cell;
  }
  return { x: 10, y: 18 };
}

export function createRunState(random = Math.random) {
  const park = createPark();
  const player = { x: (park.start.x + 0.5) * TILE, y: (park.start.y + 0.5) * TILE, radius: 10, facingX: 1, facingY: 0, walk: 0, dash: 0 };
  const npcs = roles.slice(0, park.maxNpc).map((role, i) => {
    const cell = randomParkCell(park, random, park.start);
    const target = randomParkCell(park, random, cell);
    return { id: i, role, x: (cell.x + 0.5) * TILE, y: (cell.y + 0.5) * TILE, radius: 10, target, route: findPath(park, cell, target), speed: randomBetween(random, 38, 56), stun: 0, eventWait: {}, previous: "", buildCooldown: randomBetween(random, 4, 10), building: null, wanderWait: randomBetween(random, 0, 2), facingX: 1 };
  });
  const antidoteCell = { x: 12, y: 29 };
  return {
    state: "playing", elapsed: 0, time: 120, health: 3, invincible: 0, antidote: 0,
    potionWait: randomBetween(random, 8, 12), warning: 0, potionEffect: 0, attack: 0, attackCooldown: 0,
    player, park, npcs,
    antidoteItem: { x: (antidoteCell.x + 0.5) * TILE, y: (antidoteCell.y + 0.5) * TILE, taken: false },
    speechLife: 0
  };
}

export { COLS, ROWS, TILE };
