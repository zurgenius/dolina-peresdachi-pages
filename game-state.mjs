import { COLS, ROWS, TILE, createPark, findPath, isWalkable } from "./park.mjs";

export const WIDTH = 960;
export const HEIGHT = 540;
export const WORLD_WIDTH = COLS * TILE;
export const WORLD_HEIGHT = ROWS * TILE;
const roles = ["student", "alchemist", "spirit", "student", "alchemist", "spirit", "student"];
const randomBetween = (random, min, max) => min + random() * (max - min);

function randomParkCell(park, random, avoid, occupied = []) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const cell = { x: 2 + Math.floor(random() * (COLS - 5)), y: 15 + Math.floor(random() * (ROWS - 17)) };
    if ([0, 1, 4].includes(park.terrain[cell.y]?.[cell.x]) && isWalkable(park, cell.x + 0.5, cell.y + 0.5) && Math.hypot(cell.x - avoid.x, cell.y - avoid.y) > 6 && occupied.every(other => Math.hypot(cell.x - other.x, cell.y - other.y) > 3)) return cell;
  }
  for (let y = 15; y < ROWS - 2; y++) for (let x = 2; x < COLS - 3; x++) {
    const cell = { x, y };
    if ([0, 1, 4].includes(park.terrain[y]?.[x]) && isWalkable(park, x + .5, y + .5) && Math.hypot(x - avoid.x, y - avoid.y) > 6 && occupied.every(other => Math.hypot(x - other.x, y - other.y) > 3)) return cell;
  }
  return { x: 12, y: 25 };
}

export function syncQuestWorld(state) {
  const { stage } = state.quest, { landmarks } = state.park;
  state.park.exitUnlocked = stage === "complete";
  state.park.activeGoal = stage === "available" ? landmarks.questGiver
    : stage === "find-elixir" ? { x: state.questItem.x / TILE - .5, y: state.questItem.y / TILE - .5 }
      : stage === "return-elixir" ? landmarks.questGiver : state.park.exit;
  return state;
}

export function createRunState(random = Math.random) {
  const park = createPark();
  const player = { x: (park.start.x + 0.5) * TILE, y: (park.start.y + 0.5) * TILE, radius: 10, facingX: 1, facingY: 0, walk: 0, dash: 0 };
  const giver = park.landmarks.questGiver;
  const occupied = [park.start, giver];
  const npcs = roles.slice(0, park.maxNpc).map((role, i) => {
    const cell = i === 0 ? giver : randomParkCell(park, random, park.start, occupied);
    occupied.push(cell);
    const target = i === 0 ? cell : randomParkCell(park, random, cell, occupied);
    return { id: i, role, x: (cell.x + 0.5) * TILE, y: (cell.y + 0.5) * TILE, radius: 10, target, route: i === 0 ? [] : findPath(park, cell, target), speed: randomBetween(random, 38, 56), stun: 0, eventWait: {}, previous: "", buildCooldown: randomBetween(random, 4, 10), building: null, wanderWait: randomBetween(random, 0, 2), facingX: 1, questGiver: i === 0 };
  });
  const questItemCell = park.landmarks.picnic11, antidoteCell = park.landmarks.picnic5;
  park.activeGoal = giver;
  return syncQuestWorld({
    state: "playing", elapsed: 0, time: 300, health: 3, invincible: 0, antidote: 0,
    potionWait: randomBetween(random, 8, 12), warning: 0, potionEffect: 0, attack: 0, attackCooldown: 0,
    player, park, npcs,
    quest: { stage: "available", giverId: 0 },
    questItem: { x: (questItemCell.x + 0.5) * TILE, y: (questItemCell.y + 0.5) * TILE, taken: false },
    antidoteItem: { x: (antidoteCell.x + 0.5) * TILE, y: (antidoteCell.y + 0.5) * TILE, taken: false },
    speechLife: 0
  });
}

export { COLS, ROWS, TILE };
