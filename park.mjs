export const TILE = 32;
export const COLS = 50;
export const ROWS = 36;
const riverX = row => Math.round(24 + Math.sin(row * 0.23) * 2 + Math.sin(row * 0.07));

export function createPark() {
  const terrain = Array.from({ length: ROWS }, (_, y) =>
    Array.from({ length: COLS }, (_, x) => {
      const rx = riverX(y);
      if (Math.abs(x - rx) <= 1) return 2;
      if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) return 3;
      return 0;
    }));
  const bridges = [6, 18, 30].flatMap(y => {
    const cells = [];
    for (let x = riverX(y) - 2; x <= riverX(y) + 2; x++) {
      terrain[y][x] = 4;
      cells.push({ x, y });
    }
    return cells;
  });
  const trail = (x, y) => { if (terrain[y]?.[x] === 0 || terrain[y]?.[x] === 1) terrain[y][x] = 1; };
  for (let x = 2; x < 49; x++) { trail(x, 18); trail(x, 7); trail(x, 29); }
  for (let y = 7; y <= 29; y++) for (const x of [8, 15, 32, 40]) trail(x, y);
  for (const bridge of bridges) terrain[bridge.y][bridge.x] = 4;
  for (let x = 48; x < 50; x++) for (let y = 16; y <= 20; y++) terrain[y][x] = 5;
  terrain[18][49] = 6;

  const trees = [];
  for (let y = 2; y < ROWS - 2; y++) for (let x = 2; x < COLS - 2; x++) {
    if (terrain[y][x] === 0 && ((x * 17 + y * 31) % 23 === 0 || (x * 13 + y * 7) % 37 === 0)) {
      terrain[y][x] = 3; trees.push({ x, y, variant: (x * 3 + y) % 3 });
    }
  }
  for (const p of [{ x: 3, y: 18 }, { x: 47, y: 18 }, { x: 8, y: 18 }, { x: 15, y: 18 }, { x: 32, y: 18 }, { x: 40, y: 18 }]) terrain[p.y][p.x] = 1;
  const start = { x: 3, y: 18 };
  const exit = { x: 49, y: 18 };
  for (let y = 16; y <= 20; y++) { terrain[y][48] = 5; terrain[y][49] = 5; }
  terrain[18][49] = 6;
  return { terrain, trees, bridges, start, exit, river: Array.from({ length: ROWS }, (_, y) => ({ x: riverX(y), y })), obstacles: [], maxObstacles: 8, maxNpc: 4 };
}

export function isWalkable(park, x, y) {
  const col = Math.floor(x), row = Math.floor(y);
  if (park.terrain[row]?.[col] === undefined || park.terrain[row][col] === 2 || park.terrain[row][col] === 3) return false;
  return !park.obstacles.some(obstacle => obstacle.x === col && obstacle.y === row);
}

export function findPath(park, from, to) {
  const start = { x: Math.floor(from.x), y: Math.floor(from.y) };
  const goal = { x: Math.floor(to.x), y: Math.floor(to.y) };
  const key = p => p.y * COLS + p.x;
  const queue = [start], cameFrom = new Map([[key(start), null]]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (current.x === goal.x && current.y === goal.y) {
      const path = [];
      let id = key(current);
      while (id !== null) { path.push({ x: id % COLS, y: Math.floor(id / COLS) }); id = cameFrom.get(id); }
      return path.reverse();
    }
    for (const next of [{ x: current.x + 1, y: current.y }, { x: current.x - 1, y: current.y }, { x: current.x, y: current.y + 1 }, { x: current.x, y: current.y - 1 }]) {
      const id = key(next);
      if (!cameFrom.has(id) && isWalkable(park, next.x + 0.5, next.y + 0.5)) { cameFrom.set(id, key(current)); queue.push(next); }
    }
  }
  return null;
}

export function moveOnPark(park, actor, dx, dy, radius = 10) {
  const fits = (x, y) => [[-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius]].every(([ox, oy]) => isWalkable(park, (x + ox) / TILE, (y + oy) / TILE));
  const moveAxis = (axis, amount) => {
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / (TILE / 4)));
    for (let i = 0; i < steps; i++) {
      const x = actor.x + (axis === "x" ? amount / steps : 0);
      const y = actor.y + (axis === "y" ? amount / steps : 0);
      if (!fits(x, y)) break;
      actor.x = x; actor.y = y;
    }
  };
  moveAxis("x", dx);
  moveAxis("y", dy);
  return actor;
}

export function placeObstacle(park, candidate, playerCell) {
  const x = Math.floor(candidate.x), y = Math.floor(candidate.y);
  if (park.obstacles.length >= park.maxObstacles || !isWalkable(park, x + 0.5, y + 0.5) || (x === park.exit.x && y >= 16 && y <= 20) || Math.hypot(x - playerCell.x, y - playerCell.y) < 2.5) return { placed: false };
  const obstacle = { x, y, type: park.obstacles.length % 2 ? "ward" : "bench" };
  park.obstacles.push(obstacle);
  if (!findPath(park, playerCell, park.exit)) { park.obstacles.pop(); return { placed: false }; }
  return { placed: true, obstacle };
}

export function advanceBuilder(park, npc, playerCell, dt, random = Math.random) {
  if (npc.buildCooldown > 0) { npc.buildCooldown = Math.max(0, npc.buildCooldown - dt); return null; }
  if (!npc.building) {
    if (park.obstacles.length >= park.maxObstacles || random() > dt * 0.18) return null;
    const around = [];
    const cx = Math.floor(npc.x / TILE), cy = Math.floor(npc.y / TILE);
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) < 2) continue;
      if (isWalkable(park, x + 0.5, y + 0.5) && Math.hypot(x - playerCell.x, y - playerCell.y) >= 3) around.push({ x, y });
    }
    for (let i = around.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [around[i], around[j]] = [around[j], around[i]]; }
    for (const cell of around) {
      const preview = { x: cell.x, y: cell.y, type: "bench" };
      park.obstacles.push(preview);
      const safe = Boolean(findPath(park, playerCell, park.exit));
      park.obstacles.pop();
      if (safe) { npc.building = { ...cell, progress: 0, type: park.obstacles.length % 2 ? "ward" : "bench" }; return null; }
    }
    npc.buildCooldown = 5;
    return null;
  }
  npc.building.progress += dt;
  if (npc.building.progress < 1.4) return null;
  const building = npc.building;
  npc.building = null;
  npc.buildCooldown = 10 + random() * 8;
  const result = placeObstacle(park, building, playerCell);
  return result.placed ? result.obstacle : null;
}
