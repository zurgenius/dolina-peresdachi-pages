export const WIDTH = 960;
export const HEIGHT = 540;
export const FLOOR = 432;
export const WORLD = 2480;

const box = (x, y, w, h) => ({ x, y, w, h });
const range = (random, min, max) => min + random() * (max - min);

export function createRunState(random = Math.random) {
  return {
    state: "playing", elapsed: 0, time: 120, health: 3, invincible: 0, antidote: 0,
    potionWait: range(random, 8, 12), warning: 0, potionEffect: 0, attack: 0, sparks: [],
    player: { x: 60, y: FLOOR - 54, w: 30, h: 54, vx: 0, vy: 0, facing: 1, grounded: true, walk: 0 },
    platforms: [box(550, 350, 190, 18), box(1165, 370, 150, 18), box(1795, 345, 180, 18)],
    blocks: [box(410, FLOOR - 58, 56, 58), box(756, FLOOR - 42, 48, 42), box(868, FLOOR - 40, 82, 40), box(1400, FLOOR - 66, 58, 66), box(1680, FLOOR - 48, 48, 48), box(1980, FLOOR - 50, 70, 50)],
    hazards: [box(748, FLOOR - 20, 62, 20), box(1205, FLOOR - 20, 60, 20), box(1745, FLOOR - 20, 66, 20)],
    antidoteItem: { x: 1040, y: FLOOR - 25, taken: false },
    exit: box(2380, FLOOR - 91, 54, 91),
    npcs: [
      { role: "alchemist", x: 620 + range(random, 0, 70), y: FLOOR - 50, w: 34, h: 50, min: 500, max: 820, vx: range(random, .35, .85) * (random() < .5 ? -1 : 1), stun: 0, speechWait: range(random, 0, 1), previous: "", flash: 0 },
      { role: "spirit", x: 1630 + range(random, 0, 80), y: FLOOR - 55, w: 38, h: 55, min: 1510, max: 1870, vx: range(random, .35, .8) * (random() < .5 ? -1 : 1), stun: 0, speechWait: range(random, 0, 1), previous: "", flash: 0 }
    ]
  };
}
