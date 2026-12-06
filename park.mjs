export const TILE = 32;
export const COLS = 60;
export const ROWS = 48;

const distanceToSegment = (x, y, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
};

function curve(points, steps = 6) {
  const result = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      result.push({
        x: .5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: .5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      });
    }
  }
  result.push(points.at(-1));
  return result;
}

function stampCorridor(terrain, points, radius, type) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - radius - 1));
    const right = Math.min(COLS - 1, Math.ceil(Math.max(a.x, b.x) + radius + 1));
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y) - radius - 1));
    const bottom = Math.min(ROWS - 1, Math.ceil(Math.max(a.y, b.y) + radius + 1));
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      if (distanceToSegment(x + .5, y + .5, a, b) > radius) continue;
      if (type === 2 || terrain[y][x] === 0 || terrain[y][x] === 1) terrain[y][x] = type;
    }
  }
}

function inPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function createPark() {
  const boundary = [{ x: 1, y: 16 }, { x: 8, y: 15 }, { x: 17, y: 16 }, { x: 26, y: 15 }, { x: 38, y: 16 }, { x: 53, y: 16 }, { x: 56, y: 20 }, { x: 55, y: 40 }, { x: 51, y: 44 }, { x: 42, y: 44 }, { x: 33, y: 46 }, { x: 25, y: 44 }, { x: 17, y: 45 }, { x: 8, y: 42 }, { x: 3, y: 36 }, { x: 1, y: 27 }];
  const terrain = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => inPolygon(x + .5, y + .5, boundary) ? 0 : 8));
  const riverPath = curve([{ x: 0, y: 17 }, { x: 6, y: 18 }, { x: 11, y: 21 }, { x: 16, y: 25 }, { x: 21, y: 28 }, { x: 27, y: 31 }, { x: 33, y: 32 }, { x: 39, y: 30 }, { x: 45, y: 33 }, { x: 51, y: 35 }, { x: 56, y: 34 }, { x: 59, y: 30 }], 7);
  const river = Array.from({ length: COLS }, (_, x) => ({ x, y: riverPath.reduce((best, point) => Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best).y }));
  stampCorridor(terrain, riverPath, 1.35, 2);
  const trails = [
    curve([{ x: 1, y: 14 }, { x: 8, y: 15 }, { x: 14, y: 19 }, { x: 21, y: 23 }, { x: 28, y: 26 }, { x: 35, y: 26 }, { x: 42, y: 29 }, { x: 50, y: 31 }, { x: 57, y: 28 }]),
    curve([{ x: 1, y: 22 }, { x: 8, y: 24 }, { x: 14, y: 28 }, { x: 21, y: 32 }, { x: 28, y: 35 }, { x: 35, y: 35 }, { x: 42, y: 35 }, { x: 49, y: 39 }, { x: 56, y: 38 }]),
    curve([{ x: 4, y: 15 }, { x: 11, y: 16 }, { x: 18, y: 19 }, { x: 22, y: 23 }, { x: 30, y: 24 }, { x: 36, y: 22 }, { x: 43, y: 24 }, { x: 53, y: 23 }]),
    curve([{ x: 5, y: 31 }, { x: 12, y: 35 }, { x: 20, y: 39 }, { x: 27, y: 40 }, { x: 34, y: 39 }, { x: 40, y: 40 }, { x: 48, y: 42 }, { x: 54, y: 39 }]),
    curve([{ x: 8, y: 15 }, { x: 8, y: 20 }, { x: 8, y: 25 }, { x: 8, y: 30 }, { x: 12, y: 35 }]),
    curve([{ x: 29, y: 25 }, { x: 29, y: 30 }, { x: 29, y: 35 }, { x: 27, y: 40 }]),
    curve([{ x: 48, y: 28 }, { x: 48, y: 33 }, { x: 48, y: 38 }])
  ];
  for (const trail of trails) stampCorridor(terrain, trail, .8, 1);
  const bridgeCenters = [8, 29, 48].map(x => ({ x, y: river[x].y }));
  const bridges = bridgeCenters.flatMap(center => {
    const cells = [];
    for (let y = Math.round(center.y) - 2; y <= Math.round(center.y) + 2; y++) for (let x = center.x - 1; x <= center.x + 1; x++) {
      if (terrain[y]?.[x] !== undefined) { terrain[y][x] = 4; cells.push({ x, y }); }
    }
    return cells;
  });
  for (let x = 0; x < COLS; x++) for (let y = 12; y <= 14; y++) terrain[y][x] = 5;
  for (let x = 1; x < 57; x++) terrain[15][x] = 7;
  for (let x = 57; x < COLS; x++) for (let y = 12; y < ROWS - 1; y++) terrain[y][x] = 5;
  for (let x = 0; x <= 1; x++) for (let y = 15; y < ROWS - 1; y++) terrain[y][x] = 5;
  const buildings = [
    { x: 22, y: 4, w: 9, h: 4, name: "Школа № 2000" },
    { x: 37, y: 2, w: 8, h: 5, name: "квартал 4к3" },
    { x: 47, y: 5, w: 7, h: 5, name: "магазин у улицы" }
  ];
  for (const b of buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) terrain[y][x] = 8;
  const landmarks = {
    kolobashkina: { x: 31, y: 13 }, school: { x: 26, y: 6 },
    picnic5: { x: 47, y: 39 }, picnic11: { x: 24, y: 40 },
    questGiver: { x: 43, y: 19 }, streamSign: { x: 38, y: 34 }
  };
  const start = { x: 4, y: 25 }, exit = { x: 58, y: 19 };
  for (const p of [start, landmarks.questGiver, landmarks.picnic5, landmarks.picnic11, landmarks.streamSign]) if (terrain[p.y]?.[p.x] === 3 || terrain[p.y]?.[p.x] === 8) terrain[p.y][p.x] = 0;
  const gate = [18, 19, 20].map(y => ({ x: 56, y }));
  for (const { y } of gate) for (let x = 55; x <= 56; x++) terrain[y][x] = 5;
  for (let x = 0; x < COLS; x++) { terrain[0][x] = 8; terrain[ROWS - 1][x] = 8; }
  for (let y = 0; y < ROWS; y++) { terrain[y][0] = 8; terrain[y][COLS - 1] = 8; }
  const trees = [];
  for (let y = 15; y < ROWS - 2; y++) for (let x = 2; x < 56; x++) {
    const nearLandmark = Object.values(landmarks).some(p => Math.hypot(p.x - x, p.y - y) < 2.5) || Math.hypot(start.x - x, start.y - y) < 2.5;
    if (terrain[y][x] === 0 && !nearLandmark && ((x * 17 + y * 31) % 23 === 0 || (x * 13 + y * 7) % 37 === 0)) {
      terrain[y][x] = 3; trees.push({ x, y, variant: (x * 3 + y) % 3 });
    }
  }
  for (const bridge of bridges) terrain[bridge.y][bridge.x] = 4;
  for (const p of [start, landmarks.questGiver, landmarks.picnic5, landmarks.picnic11, landmarks.streamSign]) if (terrain[p.y]?.[p.x] === 3) terrain[p.y][p.x] = 0;
  return {
    terrain, trees, bridges, bridgeCenters, river, riverPath, trails, buildings, landmarks, boundary, start, exit, gate,
    exitUnlocked: false, activeGoal: landmarks.picnic11, obstacles: [], maxObstacles: 8, maxNpc: 7
  };
}

export function isWalkable(park, x, y) {
  const col = Math.floor(x), row = Math.floor(y);
  if (park.terrain[row]?.[col] === undefined || [2, 3, 8].includes(park.terrain[row][col])) return false;
  if (!park.exitUnlocked && (col >= 57 || park.gate?.some(cell => cell.x === col && cell.y === row))) return false;
  return !park.obstacles.some(obstacle => obstacle.x === col && obstacle.y === row);
}

export function hasReachedExit(park, player) {
  const col = Math.floor(player.x / TILE), row = Math.floor(player.y / TILE);
  return park.exitUnlocked && col >= park.exit.x - 1 && Math.abs(row - park.exit.y) <= 1;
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

function keepsParkRoutes(park, playerCell, activeGoal) {
  const goals = [activeGoal, park.landmarks?.questGiver, park.landmarks?.picnic11, park.landmarks?.picnic5];
  if (park.exitUnlocked) goals.push(park.exit);
  const unique = new Map(goals.filter(Boolean).map(goal => [`${goal.x},${goal.y}`, goal]));
  return [...unique.values()].every(goal => Boolean(findPath(park, playerCell, goal)));
}

function occupiedByActor(actors, x, y) {
  return actors.some(actor => {
    const px = actor.x / TILE, py = actor.y / TILE;
    const nearestX = Math.max(x, Math.min(x + 1, px)), nearestY = Math.max(y, Math.min(y + 1, py));
    return Math.hypot(px - nearestX, py - nearestY) < (actor.radius || 10) / TILE;
  });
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

export function placeObstacle(park, candidate, playerCell, routeTarget = park.activeGoal || park.exit, actors = []) {
  const x = Math.floor(candidate.x), y = Math.floor(candidate.y);
  const protectedCells = [park.start, park.exit, ...Object.values(park.landmarks || {})];
  if (park.obstacles.length >= park.maxObstacles || !isWalkable(park, x + 0.5, y + 0.5) || occupiedByActor(actors, x, y) || protectedCells.some(point => Math.hypot(x - point.x, y - point.y) < 2.5) || Math.hypot(x - playerCell.x, y - playerCell.y) < 2.5 || Math.hypot(x - routeTarget.x, y - routeTarget.y) < 2.5) return { placed: false };
  const obstacle = { x, y, type: park.obstacles.length % 2 ? "ward" : "bench" };
  park.obstacles.push(obstacle);
  if (!keepsParkRoutes(park, playerCell, routeTarget)) { park.obstacles.pop(); return { placed: false }; }
  return { placed: true, obstacle };
}

export function advanceBuilder(park, npc, playerCell, dt, random = Math.random, routeTarget = park.activeGoal || park.exit, actors = []) {
  if (npc.buildCooldown > 0) { npc.buildCooldown = Math.max(0, npc.buildCooldown - dt); return null; }
  if (!npc.building) {
    if (park.obstacles.length >= park.maxObstacles || random() > dt * 0.18) return null;
    const around = [];
    const cx = Math.floor(npc.x / TILE), cy = Math.floor(npc.y / TILE);
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) < 2) continue;
      if (isWalkable(park, x + 0.5, y + 0.5) && !occupiedByActor(actors, x, y) && Math.hypot(x - playerCell.x, y - playerCell.y) >= 3) around.push({ x, y });
    }
    for (let i = around.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [around[i], around[j]] = [around[j], around[i]]; }
    for (const cell of around) {
      const preview = { x: cell.x, y: cell.y, type: "bench" };
      park.obstacles.push(preview);
      const safe = keepsParkRoutes(park, playerCell, routeTarget);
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
  const occupants = actors.includes(npc) ? actors : [...actors, npc];
  const result = placeObstacle(park, building, playerCell, routeTarget, occupants);
  return result.placed ? result.obstacle : null;
}
