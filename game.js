import { makeDialogue } from "./dialogue.mjs";
import { advancePotion, resolveOutcome, takeDamage } from "./mechanics.mjs";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const ui = Object.fromEntries(["hud", "intro", "ending", "start", "restart", "health", "timer", "potion", "progress", "alert", "speech", "speech-name", "speech-text", "end-kicker", "end-title", "end-copy"].map(id => [id, document.getElementById(id)]));
const W = 960, H = 540, FLOOR = 432, WORLD = 2480;
const keys = new Set();
const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const box = (x, y, w, h) => ({ x, y, w, h });
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

let game, camera = 0, lastTime = 0, foliage = [];
function reset() {
  game = {
    state: "playing", elapsed: 0, time: 120, health: 3, invincible: 0, antidote: 0,
    potionWait: rand(8, 12), warning: 0, potionEffect: 0, attack: 0, sparks: [],
    player: { x: 60, y: FLOOR - 54, w: 30, h: 54, vx: 0, vy: 0, facing: 1, grounded: true, walk: 0 },
    platforms: [box(550, 350, 190, 18), box(1165, 370, 150, 18), box(1795, 345, 180, 18)],
    blocks: [box(410, FLOOR - 58, 56, 58), box(756, FLOOR - 42, 48, 42), box(868, FLOOR - 40, 82, 40), box(1400, FLOOR - 66, 58, 66), box(1680, FLOOR - 48, 48, 48), box(1980, FLOOR - 50, 70, 50)],
    hazards: [box(748, FLOOR - 20, 62, 20), box(1205, FLOOR - 20, 60, 20), box(1745, FLOOR - 20, 66, 20)],
    antidoteItem: { x: 1040, y: FLOOR - 25, taken: false },
    exit: box(2380, FLOOR - 91, 54, 91),
    npcs: [
      { role: "alchemist", x: 620 + rand(0, 70), y: FLOOR - 50, w: 34, h: 50, min: 500, max: 820, vx: rand(.35, .85) * (Math.random() < .5 ? -1 : 1), stun: 0, speechWait: rand(0, 1), previous: "", flash: 0 },
      { role: "spirit", x: 1630 + rand(0, 80), y: FLOOR - 55, w: 38, h: 55, min: 1510, max: 1870, vx: rand(.35, .8) * (Math.random() < .5 ? -1 : 1), stun: 0, speechWait: rand(0, 1), previous: "", flash: 0 }
    ]
  };
  camera = 0;
  ui.intro.hidden = true; ui.ending.hidden = true; ui.hud.hidden = false; ui.alert.hidden = true; ui.speech.hidden = true;
  updateHud();
}

function finish(won, reason = "") {
  if (game.state !== "playing") return;
  game.state = won ? "won" : "lost";
  ui.ending.hidden = false;
  ui.hud.hidden = true;
  ui["end-kicker"].textContent = won ? "запись сделана до звонка" : "зачётная книжка подождёт";
  ui["end-title"].textContent = won ? "Успел. Почти." : "Сегодня без зачёта";
  ui["end-copy"].textContent = won ? "Выход найден, здоровье на месте, а в кармане ещё цела шпаргалка. Завтра можно будет выспаться." : reason === "health" ? "Силы закончились раньше дороги. Выдохни и попробуй ещё раз: парк каждый раз меняет настроение." : "Время вышло, а преподаватель уже закрыл ведомость. В следующий раз держись главной тропы.";
}

function updateHud() {
  ui.health.innerHTML = Array.from({ length: 3 }, (_, i) => `<span class="${i < game.health ? "" : "empty"}">♥</span>`).join(" ");
  const seconds = Math.max(0, Math.ceil(game.time));
  ui.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  ui.progress.style.width = `${clamp(game.player.x / (WORLD - 70) * 100, 0, 100)}%`;
  const p = ui.potion;
  p.classList.remove("warning", "active", "antidote");
  const label = p.lastElementChild;
  if (game.antidote > 0) { p.classList.add("antidote"); label.textContent = `Противоядие · ${Math.ceil(game.antidote)} с`; }
  else if (game.warning > 0) { p.classList.add("warning"); label.textContent = "Сейчас качнёт…"; }
  else if (game.potionEffect > 0) { p.classList.add("active"); label.textContent = `Эликсир шалит · ${Math.ceil(game.potionEffect)} с`; }
  else label.textContent = "Эликсир дремлет";
}

function speak(npc, event) {
  if (npc.speechWait > 0) return;
  try {
    const result = makeDialogue(npc.role, event, Math.random, npc.previous);
    if (!result) return;
    npc.previous = result.line;
    npc.speechWait = 5;
    ui["speech-name"].textContent = result.name;
    ui["speech-text"].textContent = result.line;
    ui.speech.hidden = false;
    game.speechLife = 4;
  } catch { /* Реплика не влияет на игровой цикл. */ }
}

function damage() {
  const hit = takeDamage(game.health, game.invincible);
  if (!hit) return;
  game.health = hit.health;
  game.invincible = hit.invincible;
  updateHud();
  if (game.health <= 0) finish(false, "health");
}

function update(dt) {
  if (!game || game.state !== "playing") return;
  game.elapsed += dt;
  game.time -= dt;
  game.invincible = Math.max(0, game.invincible - dt);
  game.attack = Math.max(0, game.attack - dt);
  game.npcs.forEach(n => { n.stun = Math.max(0, n.stun - dt); n.speechWait = Math.max(0, n.speechWait - dt); n.flash = Math.max(0, n.flash - dt); });
  if (game.speechLife > 0 && (game.speechLife -= dt) <= 0) ui.speech.hidden = true;
  const potion = advancePotion({ antidote: game.antidote, effect: game.potionEffect, wait: game.potionWait, warning: game.warning }, dt);
  game.antidote = potion.antidote; game.potionEffect = potion.effect; game.potionWait = potion.wait; game.warning = potion.warning;
  if (game.warning > 0) { ui.alert.hidden = false; ui.alert.textContent = "Эликсир зашевелился. Держи равновесие!"; }
  else ui.alert.hidden = true;

  const p = game.player;
  if (potion.shifted) {
    p.x = clamp(p.x + potion.shifted, 0, WORLD - p.w);
    for (const wall of [...game.blocks, ...game.platforms]) if (overlaps(p, wall)) {
      p.x = potion.shifted > 0 ? wall.x - p.w : wall.x + wall.w;
    }
    p.vx = 0;
  }
  const axis = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
  if (axis) p.facing = axis;
  p.vx = axis * 235 + (p.vx - axis * 235) * Math.min(1, dt * (axis ? 9 : 11));
  if ((keys.has(" ") || keys.has("arrowup") || keys.has("w")) && p.grounded) { p.vy = -470; p.grounded = false; }
  p.vy = Math.min(800, p.vy + 1300 * dt);
  const oldX = p.x;
  p.x = clamp(p.x + p.vx * dt, 0, WORLD - p.w);
  for (const wall of [...game.blocks, ...game.platforms]) if (overlaps(p, wall)) {
    if (p.x >= oldX) p.x = wall.x - p.w; else p.x = wall.x + wall.w;
    p.vx = 0;
  }
  const oldY = p.y;
  p.y += p.vy * dt; p.grounded = false;
  if (p.y + p.h >= FLOOR) { p.y = FLOOR - p.h; p.vy = 0; p.grounded = true; }
  for (const wall of [...game.blocks, ...game.platforms]) if (overlaps(p, wall)) {
    if (p.y >= oldY) { p.y = wall.y - p.h; p.vy = 0; p.grounded = true; }
    else { p.y = wall.y + wall.h; p.vy = 0; }
  }
  p.walk += Math.abs(p.vx) * dt;

  for (const npc of game.npcs) {
    const dx = (p.x + p.w / 2) - (npc.x + npc.w / 2);
    const distance = Math.abs(dx);
    if (distance < 200 && Math.abs(p.y - npc.y) < 75) speak(npc, "meet");
    if (npc.stun > 0) continue;
    if (distance < 150 && Math.abs(p.y - npc.y) < 70) {
      const toward = Math.sign(dx) || npc.vx;
      npc.vx = toward * Math.min(1.25, Math.abs(npc.vx) + dt * .5);
    } else if (Math.random() < dt * .12) npc.vx = rand(.3, .85) * (Math.random() < .5 ? -1 : 1);
    const edge = npc.x + (npc.vx > 0 ? npc.w + 10 : -10);
    if (edge < npc.min || edge > npc.max) npc.vx *= -1;
    for (const b of game.blocks) if (overlaps({ ...npc, x: npc.x + npc.vx * 12 }, b)) npc.vx *= -1;
    npc.x = clamp(npc.x + npc.vx * 80 * dt, npc.min, npc.max - npc.w);
    npc.vx = clamp(npc.vx, -1.3, 1.3);
    if (overlaps(p, npc)) damage();
  }
  for (const spike of game.hazards) if (overlaps(p, spike)) damage();
  const item = game.antidoteItem;
  if (!item.taken && overlaps(p, box(item.x - 12, FLOOR - 55, 34, 55))) { item.taken = true; game.antidote = 15; game.warning = 0; game.potionEffect = 0; ui.alert.hidden = true; }
  for (const spark of game.sparks) spark.life -= dt;
  game.sparks = game.sparks.filter(s => s.life > 0);
  camera = clamp(p.x - W * .38, 0, WORLD - W);
  const outcome = resolveOutcome(game.health, game.time, p.x + p.w >= game.exit.x);
  if (outcome) finish(outcome === "win", outcome);
  updateHud();
}

function attack() {
  if (!game || game.state !== "playing" || game.attack > 0) return;
  game.attack = .32;
  const p = game.player;
  const strike = { x: p.x + (p.facing > 0 ? p.w : -76), y: p.y + 8, w: 76, h: 38 };
  game.sparks.push({ x: strike.x + 15, y: strike.y + 5, life: .32, max: .32, dir: p.facing });
  for (const npc of game.npcs) if (overlaps(strike, npc)) { npc.stun = 3; npc.flash = .3; speak(npc, "attack"); }
}

function interact() {
  if (!game || game.state !== "playing") return;
  const npc = game.npcs.find(n => Math.abs((n.x + n.w / 2) - (game.player.x + game.player.w / 2)) < 105);
  if (npc) speak(npc, "request");
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  foliage = Array.from({ length: 80 }, (_, i) => ({ x: i * 37 + rand(-30, 30), y: rand(160, 380), r: rand(30, 105), layer: rand(.13, .62), hue: rand(0, 1) }));
}

function roundRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#142326"); sky.addColorStop(.47, "#27342f"); sky.addColorStop(1, "#314137");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const moon = ctx.createRadialGradient(745, 125, 5, 745, 125, 95); moon.addColorStop(0, "#e6e2bd2b"); moon.addColorStop(1, "#e6e2bd00"); ctx.fillStyle = moon; ctx.fillRect(625, 8, 240, 240);
  ctx.fillStyle = "#e3dfc6"; ctx.globalAlpha = .72; ctx.beginPath(); ctx.arc(745, 110, 24, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  for (let i = 0; i < 55; i++) { const x = (i * 187 + 35) % W, y = (i * 71 + 31) % 255; ctx.fillStyle = i % 6 === 0 ? "#e3d99a" : "#e4e7d3"; ctx.globalAlpha = .28 + Math.sin((game?.elapsed || 0) * 1.3 + i) * .12; ctx.fillRect(x, y, 1.2, 1.2); } ctx.globalAlpha = 1;
  for (const tree of foliage) {
    const x = ((tree.x - camera * tree.layer) % (WORLD + 100) + WORLD + 100) % (WORLD + 100) / WORLD * W;
    ctx.fillStyle = tree.hue > .5 ? "#202d29" : "#25342e";
    ctx.beginPath(); ctx.ellipse(x, tree.y, tree.r * .75, tree.r * 1.2, -.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#384536"; ctx.globalAlpha = .36; ctx.beginPath(); ctx.ellipse(x - 8, tree.y - 14, tree.r * .38, tree.r * .65, .35, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "#4a5842"; ctx.beginPath(); ctx.moveTo(0, 322); ctx.quadraticCurveTo(210, 247, 400, 315); ctx.quadraticCurveTo(655, 236, 960, 300); ctx.lineTo(960, 435); ctx.lineTo(0, 435); ctx.fill();
  ctx.fillStyle = "#53664b"; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.fillStyle = "#73845a"; ctx.fillRect(0, FLOOR, W, 5);
  ctx.fillStyle = "#657350"; for (let i = 0; i < 45; i++) { const x = (i * 89 - camera * .9 % 89 + W) % W; ctx.fillRect(x, FLOOR + 18 + (i % 3) * 11, i % 4 === 0 ? 3 : 2, 2); }
  for (let i = 0; i < 7; i++) { const x = (i * 181 + 70 - camera * .72 % 181 + W) % W; ctx.fillStyle = "#e6d78e"; ctx.globalAlpha = .65; ctx.beginPath(); ctx.arc(x, 254 + (i % 3) * 23, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = "#b1a773"; ctx.fillRect(x - 1, 258 + (i % 3) * 23, 2, 170); ctx.fillStyle = "#f1d98f"; ctx.globalAlpha = .16; ctx.beginPath(); ctx.arc(x, 257 + (i % 3) * 23, 22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
}

function drawObstacle(b, i) {
  const x = b.x - camera;
  if (x + b.w < 0 || x > W) return;
  if (i % 2 === 0) {
    ctx.fillStyle = "#51483b"; roundRect(ctx, x, b.y, b.w, b.h, 5); ctx.fill();
    ctx.strokeStyle = "#817357"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#a37c54"; ctx.fillRect(x + 8, b.y + 8, 4, b.h - 16); ctx.fillRect(x + b.w - 12, b.y + 8, 4, b.h - 16); ctx.fillStyle = "#27302a"; ctx.fillRect(x + b.w / 2 - 4, b.y + 16, 8, 8);
  } else {
    ctx.fillStyle = "#536052"; ctx.beginPath(); ctx.ellipse(x + b.w / 2, b.y + b.h * .65, b.w / 2, b.h * .55, -.15, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#809077"; ctx.beginPath(); ctx.ellipse(x + b.w * .4, b.y + 9, b.w * .17, 5, -.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHazard(h) {
  const x = h.x - camera; if (x + h.w < 0 || x > W) return;
  ctx.fillStyle = "#30352e"; ctx.fillRect(x, h.y + 13, h.w, 7);
  ctx.fillStyle = "#b27552"; for (let n = 0; n < 4; n++) { const bx = x + n * h.w / 4; ctx.beginPath(); ctx.moveTo(bx, h.y + 14); ctx.lineTo(bx + h.w / 8, h.y - 1); ctx.lineTo(bx + h.w / 4, h.y + 14); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = "#ecad6c"; ctx.globalAlpha = .4; ctx.fillRect(x, h.y + 16, h.w, 2); ctx.globalAlpha = 1;
}

function drawPickup() {
  const item = game.antidoteItem; if (item.taken) return;
  const x = item.x - camera, bob = Math.sin(game.elapsed * 3) * 3;
  const glow = ctx.createRadialGradient(x, FLOOR - 29 + bob, 1, x, FLOOR - 29 + bob, 34); glow.addColorStop(0, "#80f0d355"); glow.addColorStop(1, "#80f0d300"); ctx.fillStyle = glow; ctx.fillRect(x - 36, FLOOR - 67, 72, 72);
  ctx.fillStyle = "#8fe3c3"; roundRect(ctx, x - 9, FLOOR - 44 + bob, 18, 23, 4); ctx.fill(); ctx.fillStyle = "#dcffcf"; ctx.fillRect(x - 5, FLOOR - 48 + bob, 10, 5); ctx.fillStyle = "#e1ffb5"; ctx.fillRect(x - 6, FLOOR - 33 + bob, 12, 5);
}

function drawExit() {
  const e = game.exit, x = e.x - camera;
  if (x + e.w < 0 || x > W) return;
  ctx.shadowColor = "#b6e6a1"; ctx.shadowBlur = 22; ctx.strokeStyle = "#b9dba6"; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(x, e.y, e.w, e.h, [26, 26, 0, 0]); ctx.stroke(); ctx.shadowBlur = 0;
  const grad = ctx.createLinearGradient(x, e.y, x + e.w, e.y); grad.addColorStop(0, "#c6efac1a"); grad.addColorStop(.5, "#c6efac88"); grad.addColorStop(1, "#c6efac12"); ctx.fillStyle = grad; ctx.fillRect(x + 3, e.y + 4, e.w - 6, e.h - 4);
  ctx.fillStyle = "#e4e8c0"; ctx.font = "9px system-ui"; ctx.textAlign = "center"; ctx.fillText("ВЫХОД", x + e.w / 2, e.y - 12); ctx.textAlign = "left";
}

function drawPlatform(p) {
  const x = p.x - camera; ctx.fillStyle = "#6a6447"; ctx.fillRect(x, p.y, p.w, p.h); ctx.fillStyle = "#a5a079"; ctx.fillRect(x, p.y, p.w, 4);
  for (let n = 0; n < p.w; n += 35) { ctx.fillStyle = "#484b3b"; ctx.fillRect(x + n, p.y + p.h, 3, Math.min(21, FLOOR - p.y - p.h)); }
}

function drawPlayer(p) {
  const x = p.x - camera, blink = game.invincible > 0 && Math.floor(game.elapsed * 13) % 2 === 0;
  if (blink) ctx.globalAlpha = .48;
  const moving = Math.abs(p.vx) > 15 && p.grounded, stride = moving ? Math.sin(p.walk * .12) * 5 : 0;
  ctx.fillStyle = "#202822"; ctx.beginPath(); ctx.ellipse(x + p.w / 2, p.y + p.h + 2, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c68e62"; ctx.beginPath(); ctx.arc(x + 15, p.y + 10, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#291f29"; ctx.beginPath(); ctx.moveTo(x + 7, p.y + 10); ctx.lineTo(x + 10, p.y - 5); ctx.lineTo(x + 22, p.y + 2); ctx.lineTo(x + 24, p.y + 11); ctx.fill();
  ctx.fillStyle = "#667fa0"; ctx.beginPath(); ctx.moveTo(x + 8, p.y + 20); ctx.lineTo(x + 22, p.y + 19); ctx.lineTo(x + 27, p.y + 42); ctx.lineTo(x + 4, p.y + 42); ctx.fill();
  ctx.fillStyle = "#d3ae71"; ctx.fillRect(x + (p.facing > 0 ? 18 : 6), p.y + 22, 7, 15);
  ctx.strokeStyle = "#293638"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 10, p.y + 40); ctx.lineTo(x + 8 + stride, p.y + 51); ctx.moveTo(x + 21, p.y + 40); ctx.lineTo(x + 21 - stride, p.y + 51); ctx.stroke();
  ctx.strokeStyle = "#a6dce0"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + (p.facing > 0 ? 25 : 5), p.y + 25); ctx.lineTo(x + (p.facing > 0 ? 34 : -4), p.y + 21); ctx.stroke();
  if (game.attack > 0) { ctx.strokeStyle = `rgba(218,238,141,${game.attack / .32})`; ctx.lineWidth = 4; ctx.beginPath(); const cx = x + 15 + p.facing * 34; ctx.arc(cx, p.y + 29, 19, -1.2, 1.2); ctx.stroke(); }
  ctx.globalAlpha = 1;
}

function drawNpc(n) {
  const x = n.x - camera; if (x + n.w < 0 || x > W) return;
  const stunned = n.stun > 0, bob = stunned ? 0 : Math.sin(game.elapsed * 6 + n.x) * 1.5;
  ctx.fillStyle = "#222920"; ctx.beginPath(); ctx.ellipse(x + n.w / 2, n.y + n.h + 1, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (n.role === "alchemist") {
    ctx.fillStyle = n.flash > 0 ? "#edddff" : stunned ? "#75737c" : "#a7865e"; ctx.beginPath(); ctx.moveTo(x + 2, n.y + 23); ctx.lineTo(x + n.w - 2, n.y + 23); ctx.lineTo(x + n.w + 7, n.y + n.h); ctx.lineTo(x - 7, n.y + n.h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#deb78d"; ctx.beginPath(); ctx.arc(x + n.w / 2, n.y + 15 + bob, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#413834"; ctx.fillRect(x + n.w / 2 - 11, n.y + 7 + bob, 22, 3); ctx.fillRect(x + n.w / 2 - 6, n.y + 2 + bob, 13, 6);
    ctx.strokeStyle = "#aaddc2"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + n.w, n.y + 32); ctx.lineTo(x + n.w + 9, n.y + 39); ctx.stroke(); ctx.fillStyle = "#9ae2be"; ctx.beginPath(); ctx.arc(x + n.w + 11, n.y + 39, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.globalAlpha = .8; ctx.fillStyle = n.flash > 0 ? "#ffebff" : stunned ? "#8691a2" : "#b8bce5"; ctx.beginPath(); ctx.ellipse(x + n.w / 2, n.y + 25 + bob, 15, 25, 0, Math.PI, Math.PI * 2); ctx.lineTo(x + n.w + 3, n.y + n.h - 4); ctx.lineTo(x + n.w - 5, n.y + n.h - 10); ctx.lineTo(x + n.w / 2, n.y + n.h - 3); ctx.lineTo(x + 5, n.y + n.h - 10); ctx.lineTo(x - 3, n.y + n.h - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#eaedda"; ctx.beginPath(); ctx.arc(x + 13, n.y + 22 + bob, 2.4, 0, Math.PI * 2); ctx.arc(x + 25, n.y + 22 + bob, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (stunned) { ctx.fillStyle = "#ebdf9d"; ctx.font = "bold 14px system-ui"; ctx.fillText("✦  ✦", x + 2, n.y - 6); }
}

function drawEffects() {
  for (const s of game.sparks) { const k = s.life / s.max; const x = s.x + s.dir * (1 - k) * 22 - camera; ctx.globalAlpha = k; ctx.strokeStyle = "#d9ef99"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, s.y + 14, 14 + (1 - k) * 8, -.9, 1.3); ctx.stroke(); ctx.fillStyle = "#ecffbd"; ctx.beginPath(); ctx.arc(x, s.y + 13, 4, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
}

function render() {
  if (!ctx) return;
  drawBackground();
  if (!game) return;
  for (const [i, b] of game.blocks.entries()) drawObstacle(b, i);
  game.hazards.forEach(drawHazard);
  game.platforms.forEach(drawPlatform);
  drawPickup(); drawExit(); game.npcs.forEach(drawNpc); drawPlayer(game.player); drawEffects();
  const vignette = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, 590); vignette.addColorStop(0, "#0e141200"); vignette.addColorStop(1, "#08100a88"); ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
}

function frame(time) {
  const dt = Math.min(.04, Math.max(0, (time - lastTime) / 1000 || 0)); lastTime = time;
  update(dt); render(); requestAnimationFrame(frame);
}

window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if ([" ", "arrowup", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
  keys.add(key);
  if (!event.repeat && key === "j") attack();
  if (!event.repeat && key === "e") interact();
  if (!event.repeat && key === "enter" && !game) reset();
});
window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());
ui.start.addEventListener("click", reset); ui.restart.addEventListener("click", reset);
new ResizeObserver(resize).observe(canvas); resize(); requestAnimationFrame(frame);
