import { makeDialogue } from "./dialogue.mjs";
import { createRunState, HEIGHT, syncQuestWorld, TILE, WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from "./game-state.mjs";
import { advanceBuilder, createPark, findPath, hasReachedExit, isWalkable, moveOnPark } from "./park.mjs";
import { advancePotion, resolveOutcome, stunNearestNpc, takeDamage } from "./mechanics.mjs";
import { advanceQuest } from "./quest.mjs";
import { normalizeGameKey } from "./input.mjs";
import { objectivePointer } from "./navigation.mjs";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d", { alpha: false });
const ui = Object.fromEntries(["hud", "intro", "ending", "start", "restart", "health", "timer", "potion", "progress", "quest-objective", "alert", "speech", "speech-name", "speech-text", "end-kicker", "end-title", "end-copy"].map(id => [id, document.getElementById(id)]));
const keys = new Set();
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rand = (min, max) => min + Math.random() * (max - min);
let game = null, camera = { x: 0, y: 18.5 * TILE - HEIGHT / 2 }, lastTime = 0;
const previewPark = createPark();

function reset() {
  game = createRunState();
  camera = { x: 0, y: 0 };
  ui.intro.hidden = true; ui.ending.hidden = true; ui.hud.hidden = false; ui.alert.hidden = true; ui.speech.hidden = true;
  updateHud();
}

function finish(won, reason = "") {
  if (!game || game.state !== "playing") return;
  game.state = won ? "won" : "lost";
  ui.ending.hidden = false;
  ui.hud.hidden = true;
  ui["end-kicker"].textContent = won ? "дорожка вывела к городу" : "полевой дневник закрыт";
  ui["end-title"].textContent = won ? "На Пролетарский!" : "До проспекта не хватило пути";
  ui["end-copy"].textContent = won
    ? "Ты выбрался из долины и успеваешь на пересдачу. Чертановка осталась позади, а эликсир — в лабораторном журнале."
    : reason === "health" ? "Столкновения вымотали тебя. Оглушай мешающих, обходи постройки и попробуй ещё раз."
      : "Время вышло, пока ты искал выход. Держись троп и мостов через Чертановку.";
}

function updateHud() {
  if (!game) return;
  ui.health.innerHTML = Array.from({ length: 3 }, (_, i) => `<span class="${i < game.health ? "" : "empty"}">♥</span>`).join(" ");
  const seconds = Math.max(0, Math.ceil(game.time));
  ui.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  ui.progress.style.width = `${clamp((game.player.x / (WORLD_WIDTH - TILE)) * 100, 0, 100)}%`;
  ui["quest-objective"].textContent = {
    available: "Найди старосту и нажми E",
    "find-elixir": "Найди флакон у пикника № 11",
    "return-elixir": "Верни флакон старосте",
    complete: "Выход открыт · на Пролетарский →"
  }[game.quest.stage];
  const potion = ui.potion, label = potion.lastElementChild;
  potion.classList.remove("warning", "active", "antidote");
  if (game.antidote > 0) { potion.classList.add("antidote"); label.textContent = `Противоядие · ${Math.ceil(game.antidote)} с`; }
  else if (game.warning > 0) { potion.classList.add("warning"); label.textContent = "Сейчас качнёт…"; }
  else if (game.potionEffect > 0) { potion.classList.add("active"); label.textContent = `Эликсир шалит · ${Math.ceil(game.potionEffect)} с`; }
  else label.textContent = "Эликсир дремлет";
}

function objectNear(x, y) {
  const obstacle = game.park.obstacles.find(item => Math.hypot((item.x + .5) * TILE - x, (item.y + .5) * TILE - y) < 145);
  if (obstacle) return obstacle.type === "bench" ? "лавку" : "магическую метку";
  const bridge = game.park.bridges.find(item => Math.hypot((item.x + .5) * TILE - x, (item.y + .5) * TILE - y) < 100);
  return bridge ? "мостик" : "фонарь";
}

function speak(npc, event, objectOverride = null) {
  if (!game || (npc.eventWait[event] || 0) > 0) return;
  try {
    const building = event === "build";
    const result = makeDialogue(npc.role, event, {
      object: objectOverride || (event === "attack" ? "искру" : building ? "лавку" : objectNear(npc.x, npc.y)),
      place: npc.y < TILE * 12 ? "на верхней экотропе" : npc.y > TILE * 24 ? "на нижней дорожке" : "у русла Чертановки"
    });
    if (!result) return;
    npc.previous = result.line;
    npc.eventWait[event] = 5;
    ui["speech-name"].textContent = result.name;
    ui["speech-text"].textContent = result.line;
    ui.speech.hidden = false;
    game.speechLife = 4;
  } catch { /* Ошибка генерации реплики не прерывает игровой цикл. */ }
}

function damage() {
  const hit = takeDamage(game.health, game.invincible);
  if (!hit) return;
  game.health = hit.health; game.invincible = hit.invincible;
  updateHud();
  if (game.health <= 0) finish(false, "health");
}

function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function showSpeech(name, line) {
  ui["speech-name"].textContent = name;
  ui["speech-text"].textContent = line;
  ui.speech.hidden = false;
  game.speechLife = 4;
}

function selectTarget(npc, playerCell, dt) {
  npc.wanderWait = Math.max(0, npc.wanderWait - dt);
  npc.routeWait = (npc.routeWait || 0) - dt;
  if (npc.routeWait > 0 && npc.route?.length) return;
  npc.routeWait = rand(.65, 1.2);
  const playerDistance = distance(npc, game.player);
  if (playerDistance < 195) {
    const route = findPath(game.park, { x: npc.x / TILE, y: npc.y / TILE }, playerCell);
    if (route?.length > 1) { npc.route = route; return; }
  }
  if (npc.wanderWait <= 0 || !npc.route?.length) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const cell = { x: 2 + Math.floor(Math.random() * 53), y: 15 + Math.floor(Math.random() * 30) };
      if (![0, 1, 4].includes(game.park.terrain[cell.y]?.[cell.x]) || !isWalkable(game.park, cell.x + .5, cell.y + .5)) continue;
      const route = findPath(game.park, { x: npc.x / TILE, y: npc.y / TILE }, cell);
      if (route?.length > 2) { npc.target = cell; npc.route = route; npc.wanderWait = rand(2, 6); break; }
    }
  }
}

function updateNpc(npc, dt) {
  npc.stun = Math.max(0, npc.stun - dt);
  for (const event of Object.keys(npc.eventWait)) npc.eventWait[event] = Math.max(0, npc.eventWait[event] - dt);
  if (npc.stun > 0) return;
  if (distance(npc, game.player) < 200) speak(npc, "meet");
  const playerCell = { x: game.player.x / TILE, y: game.player.y / TILE };
  if (!npc.questGiver) {
    const obstacle = advanceBuilder(game.park, npc, playerCell, dt, Math.random, game.park.activeGoal, game.npcs.filter(other => other !== npc));
    if (obstacle) speak(npc, "build", obstacle.type === "ward" ? "метку" : "лавку");
    selectTarget(npc, playerCell, dt);
    const route = npc.route;
    if (route?.length > 1) {
      const waypoint = route[1];
      const tx = (waypoint.x + .5) * TILE, ty = (waypoint.y + .5) * TILE;
      const dx = tx - npc.x, dy = ty - npc.y, length = Math.hypot(dx, dy);
      if (length < 5) npc.route.shift();
      else {
        const vx = dx / length * npc.speed * dt, vy = dy / length * npc.speed * dt;
        moveOnPark(game.park, npc, vx, vy, npc.radius);
        if (Math.abs(vx) > .01) npc.facingX = Math.sign(vx);
      }
    }
  }
  if (distance(npc, game.player) < npc.radius + game.player.radius + 2) damage();
}

function update(dt) {
  if (!game || game.state !== "playing") return;
  game.elapsed += dt; game.time -= dt;
  game.invincible = Math.max(0, game.invincible - dt);
  game.attack = Math.max(0, game.attack - dt); game.attackCooldown = Math.max(0, game.attackCooldown - dt);
  if (game.speechLife > 0 && (game.speechLife -= dt) <= 0) ui.speech.hidden = true;
  const potion = advancePotion({ antidote: game.antidote, effect: game.potionEffect, wait: game.potionWait, warning: game.warning }, dt);
  game.antidote = potion.antidote; game.potionEffect = potion.effect; game.potionWait = potion.wait; game.warning = potion.warning;
  ui.alert.hidden = game.warning <= 0;
  if (game.warning > 0) ui.alert.textContent = "Эликсир зашевелился — приготовься к толчку!";

  const player = game.player;
  const axisX = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
  const axisY = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
  const length = Math.hypot(axisX, axisY) || 1;
  if (axisX || axisY) { const direction = Math.hypot(axisX, axisY) || 1; player.facingX = axisX / direction; player.facingY = axisY / direction; }
  const speed = player.dash > 0 ? 310 : 150;
  player.dash = Math.max(0, player.dash - dt);
  moveOnPark(game.park, player, axisX / length * speed * dt, axisY / length * speed * dt, player.radius);
  player.walk += (Math.abs(axisX) + Math.abs(axisY)) * dt * speed;
  if (potion.shifted) moveOnPark(game.park, player, Math.sign(potion.shifted) * (75 + Math.random() * 45), 0, player.radius);

  for (const npc of game.npcs) updateNpc(npc, dt);
  const questItem = game.questItem;
  if (!questItem.taken && game.quest.stage === "find-elixir" && Math.hypot(questItem.x - player.x, questItem.y - player.y) < 24) {
    questItem.taken = true;
    advanceQuest(game.quest, "collect");
    syncQuestWorld(game); updateHud();
    showSpeech("Полевой дневник", "Флакон найден. Теперь нужно отнести его старосте.");
  }
  const item = game.antidoteItem;
  if (!item.taken && Math.hypot(item.x - player.x, item.y - player.y) < 24) {
    item.taken = true; game.antidote = 15; game.warning = 0; game.potionEffect = 0; ui.alert.hidden = true;
  }
  const atExit = hasReachedExit(game.park, player);
  const outcome = resolveOutcome(game.health, game.time, atExit);
  if (outcome) finish(outcome === "win", outcome);
  camera.x = clamp(player.x - WIDTH * .46, 0, WORLD_WIDTH - WIDTH);
  camera.y = clamp(player.y - HEIGHT * .52, 0, WORLD_HEIGHT - HEIGHT);
  updateHud();
}

function attack() {
  if (!game || game.state !== "playing" || game.attackCooldown > 0) return;
  game.attack = .35; game.attackCooldown = .45;
  const p = game.player;
  const struck = stunNearestNpc(game.npcs, p);
  if (struck) { struck.stun = 3; struck.building = null; speak(struck, "attack"); }
}

function interact() {
  if (!game || game.state !== "playing") return;
  const npc = game.npcs.filter(n => distance(n, game.player) < 108).sort((a, b) => distance(a, game.player) - distance(b, game.player))[0];
  if (!npc) { showSpeech("Полевой дневник", "Рядом никого нет. Иди к золотой стрелке и подойди к цели."); return; }
  if (npc.questGiver) {
    if (advanceQuest(game.quest, game.quest.stage === "available" ? "accept" : "turn-in", npc.id)) {
      syncQuestWorld(game); updateHud();
      showSpeech("Староста Илья", game.quest.stage === "find-elixir"
        ? "Экспериментальный флакон у места для пикника № 11. Принеси его сюда, и я открою выход к проспекту."
        : "Флакон цел. Заслон снят — теперь можно идти к Пролетарскому проспекту.");
    } else if (game.quest.stage === "return-elixir") {
      showSpeech("Староста Илья", "Ты нашёл флакон. Подойди ко мне и нажми E, чтобы передать его.");
    } else if (game.quest.stage === "find-elixir") {
      showSpeech("Староста Илья", "Пикник № 11 — на южной стороне Чертановки. Ищи там флакон.");
    } else showSpeech("Староста Илья", "Хорошая работа. Выход на восточной стороне парка.");
    return;
  }
  speak(npc, "request");
}

function dash() { if (game?.state === "playing") game.player.dash = .22; }

function resize() {
  const rect = canvas.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

function drawGround(park) {
  ctx.fillStyle = "#4b514d"; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const x0 = Math.max(0, Math.floor(camera.x / TILE)), y0 = Math.max(0, Math.floor(camera.y / TILE));
  const x1 = Math.min(park.terrain[0].length, Math.ceil((camera.x + WIDTH) / TILE)), y1 = Math.min(park.terrain.length, Math.ceil((camera.y + HEIGHT) / TILE));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const px = Math.round(x * TILE - camera.x), py = Math.round(y * TILE - camera.y), type = park.terrain[y][x];
    if (type === 7 || type === 8) {
      ctx.fillStyle = type === 8 ? "#77766f" : "#666b65"; ctx.fillRect(px, py, TILE, TILE);
      if (type === 7 && (x + y) % 3 === 0) { ctx.fillStyle = "#85857d"; ctx.fillRect(px + 5, py + 8, 2, 2); ctx.fillRect(px + 23, py + 24, 2, 2); }
    } else if (type === 5) {
      ctx.fillStyle = "#596063"; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = "#777d7c"; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      if (y >= 12 && y <= 14) { if (x % 2 === 0) { ctx.fillStyle = "#d1bd7d"; ctx.fillRect(px + 10, py + 15, 12, 2); } }
      else if (x % 2 === 0) { ctx.fillStyle = "#d1bd7d"; ctx.fillRect(px + 15, py + 9, 2, 12); }
    } else {
      ctx.fillStyle = (x * 13 + y * 7) % 5 ? "#426443" : "#456846"; ctx.fillRect(px, py, TILE, TILE);
      if ((x * 11 + y * 19) % 17 === 0) { ctx.fillStyle = "#93a45c"; ctx.fillRect(px + (x % 17), py + (y % 19), 2, 2); }
    }
  }

  const strokeMap = (points, color, width) => {
    ctx.beginPath();
    points.forEach((point, i) => {
      const x = point.x * TILE - camera.x, y = point.y * TILE - camera.y;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  ctx.beginPath();
  park.boundary.forEach((point, i) => {
    const x = point.x * TILE - camera.x, y = point.y * TILE - camera.y;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.strokeStyle = "#91a66c"; ctx.lineWidth = 4; ctx.stroke();
  for (const trail of park.trails) {
    strokeMap(trail, "#988d6d", 25);
    strokeMap(trail, "#c5b58a", 17);
    strokeMap(trail, "#d1c397", 2);
  }
  strokeMap(park.riverPath, "#224d57", TILE * 3.25);
  strokeMap(park.riverPath, "#397985", TILE * 2.8);
  strokeMap(park.riverPath, "#58a4ad", TILE * 2.35);
  strokeMap(park.riverPath, "#83c4c1", 2);

  for (const bridge of park.bridgeCenters) {
    const x = (bridge.x + .5) * TILE - camera.x, y = bridge.y * TILE - camera.y;
    ctx.fillStyle = "#483b2d"; ctx.fillRect(x - 18, y - 89, 36, 178);
    ctx.fillStyle = "#9a7652"; ctx.fillRect(x - 15, y - 86, 30, 172);
    for (let plank = -4; plank <= 4; plank++) {
      ctx.fillStyle = plank % 2 ? "#c3a06b" : "#d0ad77"; ctx.fillRect(x - 13, y + plank * 18 - 3, 26, 6);
    }
    ctx.fillStyle = "#584431"; ctx.fillRect(x - 18, y - 88, 4, 176); ctx.fillRect(x + 14, y - 88, 4, 176);
  }

  for (const building of park.buildings) {
    const x = building.x * TILE - camera.x, y = building.y * TILE - camera.y;
    const w = building.w * TILE, h = building.h * TILE;
    ctx.fillStyle = "#424541"; ctx.fillRect(x - 7, y + 8, w + 14, h + 8);
    ctx.fillStyle = "#b8b4a9"; ctx.fillRect(x - 4, y - 4, w + 8, h + 12);
    ctx.fillStyle = "#d3cec1"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#8a897f"; ctx.fillRect(x + 8, y + 8, w - 16, 5);
    ctx.fillStyle = "#555951"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center"; ctx.fillText(building.name, x + w / 2, y + h / 2);
  }
  const label = (text, cell, color = "#e6e6c6", angle = 0) => {
    const x = (cell.x + .5) * TILE - camera.x, y = (cell.y + .5) * TILE - camera.y;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.font = "bold 12px system-ui"; ctx.textAlign = "center";
    const width = ctx.measureText(text).width;
    ctx.fillStyle = "#17211ddd"; ctx.fillRect(-width / 2 - 5, -12, width + 10, 19);
    ctx.fillStyle = color; ctx.fillText(text, 0, 2); ctx.restore();
  };
  label("УЛИЦА КОЛОБАШКИНА", park.landmarks.kolobashkina);
  label("р. ЧЕРТАНОВКА", park.landmarks.streamSign, "#a8e4df", -.12);
  label("пикник № 5", park.landmarks.picnic5, "#e4d7aa");
  label("пикник № 11", park.landmarks.picnic11, "#e4d7aa");
  label("ПРОЛЕТАРСКИЙ ПРОСПЕКТ", { x: 58, y: 34 }, "#e5e4d8", -Math.PI / 2);
}

function drawTrees(park) {
  for (const tree of park.trees) {
    const x = (tree.x + .5) * TILE - camera.x, y = (tree.y + .5) * TILE - camera.y;
    if (x < -40 || x > WIDTH + 40 || y < -40 || y > HEIGHT + 40) continue;
    ctx.fillStyle = "#283329"; ctx.fillRect(x - 3, y + 5, 7, 13);
    ctx.fillStyle = ["#294932", "#31523b", "#354c37"][tree.variant]; ctx.fillRect(x - 13, y - 12, 26, 23);
    ctx.fillStyle = "#527148"; ctx.fillRect(x - 8, y - 17, 13, 11); ctx.fillRect(x - 16, y - 7, 7, 10);
    ctx.fillStyle = "#718551"; ctx.fillRect(x - 5, y - 14, 4, 3);
  }
}

function drawObstacle(obstacle) {
  const x = obstacle.x * TILE - camera.x, y = obstacle.y * TILE - camera.y;
  if (obstacle.type === "bench") {
    ctx.fillStyle = "#493e30"; ctx.fillRect(x + 5, y + 10, 22, 9); ctx.fillRect(x + 7, y + 18, 3, 8); ctx.fillRect(x + 22, y + 18, 3, 8);
    ctx.fillStyle = "#b58b58"; ctx.fillRect(x + 4, y + 8, 24, 5); ctx.fillRect(x + 4, y + 14, 24, 4);
  } else {
    ctx.fillStyle = "#553f72"; ctx.fillRect(x + 3, y + 3, 26, 26); ctx.fillStyle = "#c08ee8"; ctx.fillRect(x + 6, y + 6, 20, 20);
    ctx.fillStyle = "#45345d"; ctx.fillRect(x + 11, y + 7, 10, 18); ctx.fillRect(x + 7, y + 11, 18, 10);
    ctx.fillStyle = "#e2c9ff"; ctx.fillRect(x + 14, y + 12, 4, 8); ctx.fillRect(x + 12, y + 14, 8, 4);
  }
}

function drawCharacter(entity, kind) {
  const x = Math.round(entity.x - camera.x), y = Math.round(entity.y - camera.y), blink = kind === "player" && game.invincible > 0 && Math.floor(game.elapsed * 12) % 2 === 0;
  if (blink) ctx.globalAlpha = .45;
  ctx.fillStyle = "#1d2a24"; ctx.fillRect(x - 10, y + 7, 20, 8);
  if (kind === "spirit") {
    ctx.fillStyle = entity.stun > 0 ? "#8b8a9b" : "#c9c9e9"; ctx.fillRect(x - 9, y - 10, 18, 22); ctx.fillRect(x - 13, y - 4, 6, 14); ctx.fillRect(x + 7, y - 4, 6, 14);
    ctx.fillStyle = "#505175"; ctx.fillRect(x - 5, y - 3, 3, 3); ctx.fillRect(x + 3, y - 3, 3, 3);
  } else if (kind === "alchemist") {
    ctx.fillStyle = entity.stun > 0 ? "#77716b" : "#ac8054"; ctx.fillRect(x - 9, y - 5, 18, 19); ctx.fillRect(x - 12, y, 4, 10);
    ctx.fillStyle = "#ecc8a1"; ctx.fillRect(x - 6, y - 13, 12, 10); ctx.fillStyle = "#40352f"; ctx.fillRect(x - 9, y - 16, 18, 4); ctx.fillRect(x - 4, y - 20, 9, 5);
    ctx.fillStyle = "#83d9bd"; ctx.fillRect(x + 10, y + 2, 6, 7); ctx.fillRect(x + 11, y, 4, 3);
  } else if (kind === "student") {
    ctx.fillStyle = entity.stun > 0 ? "#8f7d6d" : "#a74e4e"; ctx.fillRect(x - 9, y - 5, 18, 19); ctx.fillRect(x - 12, y, 4, 10);
    ctx.fillStyle = "#e1b38c"; ctx.fillRect(x - 6, y - 13, 12, 10); ctx.fillStyle = "#302c2c"; ctx.fillRect(x - 8, y - 16, 16, 4); ctx.fillStyle = "#eee2c4"; ctx.fillRect(x + 10, y + 2, 6, 10);
  } else {
    ctx.fillStyle = "#2d2830"; ctx.fillRect(x - 7, y - 16, 14, 6); ctx.fillRect(x - 5, y - 20, 10, 6);
    ctx.fillStyle = "#d8ad85"; ctx.fillRect(x - 6, y - 11, 12, 9);
    ctx.fillStyle = game.potionEffect > 0 ? "#806ca7" : "#526e9a"; ctx.fillRect(x - 9, y - 2, 18, 15);
    ctx.fillStyle = "#273442"; ctx.fillRect(x - 7, y + 12, 5, 8); ctx.fillRect(x + 2, y + 12, 5, 8);
    ctx.fillStyle = "#e0c275"; ctx.fillRect(x + entity.facingX * 9, y - 1, 5, 3);
  }
  if (entity.building) {
    ctx.strokeStyle = "#efd38c"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y + 2, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(entity.building.progress / 1.4, 0, 1)); ctx.stroke();
    ctx.fillStyle = "#f1d58f"; ctx.font = "bold 9px system-ui"; ctx.textAlign = "center"; ctx.fillText("СТРОИТ", x, y - 24);
  }
  if (entity.questGiver) {
    ctx.fillStyle = "#17211f"; ctx.fillRect(x - 31, y - 55, 62, 15);
    ctx.strokeStyle = "#f4d675"; ctx.lineWidth = 1; ctx.strokeRect(x - 31.5, y - 55.5, 63, 16);
    ctx.fillStyle = "#f4d675"; ctx.font = "bold 8px system-ui"; ctx.textAlign = "center"; ctx.fillText("СТАРОСТА", x, y - 45);
    ctx.fillStyle = "#17211f"; ctx.fillRect(x - 9, y - 36, 18, 18);
    ctx.fillStyle = "#f4d675"; ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.fillText("!", x, y - 22);
  }
  if (entity.stun > 0) { ctx.fillStyle = "#eee3a4"; ctx.fillRect(x - 7, y - 27, 4, 4); ctx.fillRect(x + 5, y - 30, 4, 4); }
  ctx.globalAlpha = 1;
}

function drawPickup() {
  const item = game.antidoteItem; if (item.taken) return;
  const x = item.x - camera.x, y = item.y - camera.y + Math.sin(game.elapsed * 3) * 2;
  ctx.fillStyle = "#21544e"; ctx.fillRect(x - 13, y - 13, 26, 26); ctx.fillStyle = "#8de4c7"; ctx.fillRect(x - 6, y - 8, 12, 19); ctx.fillStyle = "#d9ffe0"; ctx.fillRect(x - 4, y - 12, 8, 4); ctx.fillRect(x - 4, y, 8, 6);
  ctx.fillStyle = "#d9ffe0"; ctx.font = "bold 9px system-ui"; ctx.textAlign = "center"; ctx.fillText("ПРОТИВОЯДИЕ", x, y + 25);
}

function drawQuestItem() {
  const item = game.questItem; if (item.taken) return;
  const x = item.x - camera.x, y = item.y - camera.y + Math.sin(game.elapsed * 2.6) * 3;
  ctx.fillStyle = "#593d28"; ctx.fillRect(x - 14, y - 14, 28, 28);
  ctx.fillStyle = "#d99542"; ctx.fillRect(x - 7, y - 8, 14, 19);
  ctx.fillStyle = "#f4d675"; ctx.fillRect(x - 5, y - 13, 10, 5); ctx.fillRect(x - 4, y - 1, 8, 6);
  ctx.fillStyle = "#392a26"; ctx.fillRect(x - 2, y - 9, 4, 7);
  ctx.fillStyle = "#fff0b0"; ctx.font = "bold 9px system-ui"; ctx.textAlign = "center"; ctx.fillText("ФЛАКОН · № 11", x, y + 25);
}

function drawExitSign(park) {
  const x = (park.exit.x + .5) * TILE - camera.x, y = (park.exit.y - .9) * TILE - camera.y;
  const message = park.exitUnlocked ? "ВЫХОД · ПРОЛЕТАРСКИЙ →" : "ЗАКРЫТО · ВЕРНИ ФЛАКОН";
  ctx.fillStyle = "#17251d"; ctx.fillRect(x - 82, y - 12, 164, 23);
  ctx.fillStyle = park.exitUnlocked ? "#d7ed9b" : "#f2d38b"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center"; ctx.fillText(message, x, y + 4); ctx.textAlign = "left";
  if (!park.exitUnlocked) {
    const gateX = 56.5 * TILE - camera.x, gateY = 19.5 * TILE - camera.y;
    ctx.fillStyle = "#382d28"; ctx.fillRect(gateX - 7, gateY - 43, 14, 86);
    ctx.fillStyle = "#a7794b"; ctx.fillRect(gateX - 5, gateY - 39, 4, 78); ctx.fillRect(gateX + 1, gateY - 39, 4, 78);
    ctx.fillStyle = "#e2bc70"; ctx.fillRect(gateX - 12, gateY - 20, 24, 4); ctx.fillRect(gateX - 12, gateY + 16, 24, 4);
    ctx.fillStyle = "#f4d675"; ctx.fillRect(gateX - 5, gateY - 7, 10, 13); ctx.fillStyle = "#593d28"; ctx.fillRect(gateX - 2, gateY - 3, 4, 6);
  }
}

function drawObjectivePointer() {
  const pointer = objectivePointer(game.park.activeGoal, camera, WIDTH, HEIGHT);
  if (!pointer) return;
  const label = {
    available: "К СТАРОСТЕ", "find-elixir": "К ФЛАКОНУ · № 11",
    "return-elixir": "К СТАРОСТЕ", complete: "К ВЫХОДУ"
  }[game.quest.stage];
  ctx.save(); ctx.translate(pointer.x, pointer.y); ctx.rotate(pointer.angle);
  ctx.fillStyle = "#f4d675"; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -8); ctx.lineTo(-5, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.font = "bold 10px system-ui"; ctx.textAlign = "center";
  const width = ctx.measureText(label).width + 16, left = clamp(pointer.x - width / 2, 8, WIDTH - width - 8);
  const top = clamp(pointer.y + 12, 142, HEIGHT - 42);
  ctx.fillStyle = "#17211eef"; ctx.fillRect(left, top, width, 20);
  ctx.strokeStyle = "#f4d675"; ctx.lineWidth = 1; ctx.strokeRect(left + .5, top + .5, width - 1, 19);
  ctx.fillStyle = "#fff0b0"; ctx.fillText(label, left + width / 2, top + 14); ctx.textAlign = "left";
}

function render() {
  if (!ctx) return;
  if (!game) { drawGround(previewPark); drawTrees(previewPark); return; }
  const park = game.park;
  drawGround(park); drawTrees(park);
  for (const obstacle of park.obstacles) drawObstacle(obstacle);
  drawExitSign(park); drawPickup(); drawQuestItem();
  for (const npc of game.npcs) drawCharacter(npc, npc.role);
  drawCharacter(game.player, "player");
  drawObjectivePointer();
  if (game.attack > 0) {
    ctx.strokeStyle = `rgba(222,246,156,${game.attack / .35})`; ctx.lineWidth = 3; ctx.beginPath();
    const x = game.player.x - camera.x + game.player.facingX * 28, y = game.player.y - camera.y + game.player.facingY * 28;
    ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = "#dceca5"; ctx.font = "10px system-ui"; ctx.textAlign = "center";
  ctx.fillText("СТАРТ", (park.start.x + .5) * TILE - camera.x, (park.start.y - .3) * TILE - camera.y); ctx.textAlign = "left";
}

function frame(time) {
  const dt = Math.min(.04, Math.max(0, (time - lastTime) / 1000 || 0)); lastTime = time;
  update(dt); render(); requestAnimationFrame(frame);
}

window.addEventListener("keydown", event => {
  const key = normalizeGameKey(event);
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
  keys.add(key);
  if (!event.repeat && key === "j") attack();
  if (!event.repeat && key === "e") interact();
  if (!event.repeat && key === " ") dash();
  if (!event.repeat && key === "enter" && !game) reset();
});
window.addEventListener("keyup", event => keys.delete(normalizeGameKey(event)));
window.addEventListener("blur", () => keys.clear());
ui.start.addEventListener("click", reset); ui.restart.addEventListener("click", reset);
new ResizeObserver(resize).observe(canvas); resize(); requestAnimationFrame(frame);
