export function resolveOutcome(health, time, atExit) {
  if (health <= 0) return "health";
  if (time <= 0) return "time";
  return atExit ? "win" : null;
}

export function takeDamage(health, invincible) {
  return health <= 0 || invincible > 0 ? null : { health: health - 1, invincible: 2 };
}

export function advancePotion(potion, dt, random = Math.random) {
  if (potion.antidote > 0) return { ...potion, antidote: Math.max(0, potion.antidote - dt), warning: 0, shifted: 0 };
  const antidote = Math.max(0, potion.antidote - dt);
  const effect = Math.max(0, potion.effect - dt);
  if (effect > 0) return { ...potion, antidote, effect, warning: 0, shifted: 0 };
  const wait = potion.wait - dt;
  if (wait <= 0) {
    const direction = random() < .5 ? -1 : 1;
    return { wait: 8 + random() * 4, warning: 0, effect: 4, antidote, shifted: direction * (75 + random() * 50) };
  }
  return { ...potion, antidote, wait, warning: wait <= 1 ? wait : 0, effect: 0, shifted: 0 };
}
