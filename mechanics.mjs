export function resolveOutcome(health, time, atExit) {
  if (health <= 0) return "health";
  if (time <= 0) return "time";
  return atExit ? "win" : null;
}

export function takeDamage(health, invincible) {
  return health <= 0 || invincible > 0 ? null : { health: health - 1, invincible: 2 };
}

export function stunNearestNpc(npcs, player, reach = 62, duration = 3) {
  const target = npcs
    .filter(npc => (npc.x - player.x) * player.facingX + (npc.y - player.y) * player.facingY > 0)
    .filter(npc => Math.hypot(npc.x - player.x, npc.y - player.y) < reach)
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
  if (!target) return null;
  target.stun = duration;
  target.building = null;
  return target;
}

export function advancePotion(potion, dt, random = Math.random) {
  if (potion.antidote > 0) return { ...potion, antidote: Math.max(0, potion.antidote - dt), warning: 0, shifted: 0 };
  const antidote = Math.max(0, potion.antidote - dt);
  const effect = Math.max(0, potion.effect - dt);
  if (effect > 0) return { ...potion, antidote, effect, wait: Math.max(0, potion.wait - dt), warning: 0, shifted: 0 };
  const wait = potion.wait - dt;
  if (wait <= 0) {
    const direction = random() < .5 ? -1 : 1;
    return { wait: 8 + random() * 4, warning: 0, effect: 4, antidote, shifted: direction * (75 + random() * 50) };
  }
  return { ...potion, antidote, wait, warning: wait <= 1 ? wait : 0, effect: 0, shifted: 0 };
}
