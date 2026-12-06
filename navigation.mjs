import { TILE } from "./park.mjs";

export function objectivePointer(goal, camera, width, height) {
  if (!goal) return null;
  const targetX = (goal.x + 0.5) * TILE - camera.x;
  const targetY = (goal.y + 0.5) * TILE - camera.y;
  const bounds = { left: 48, right: width - 48, top: 142, bottom: height - 48 };
  if (targetX >= bounds.left && targetX <= bounds.right && targetY >= bounds.top && targetY <= bounds.bottom) return null;

  const centerX = width / 2, centerY = height / 2;
  const dx = targetX - centerX, dy = targetY - centerY;
  const scaleX = dx > 0 ? (bounds.right - centerX) / dx : dx < 0 ? (bounds.left - centerX) / dx : Infinity;
  const scaleY = dy > 0 ? (bounds.bottom - centerY) / dy : dy < 0 ? (bounds.top - centerY) / dy : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return { x: centerX + dx * scale, y: centerY + dy * scale, angle: Math.atan2(dy, dx) };
}
