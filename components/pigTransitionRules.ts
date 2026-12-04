import type { SegmentContent, SegmentDef } from './levelSegments';
import * as combat from './pigCombat';
import audited from './pigTransitionAudit.json';

/** Canonical geometry only: powerups/hearts do not change a shot corridor. */
export function pigLayoutKey(segment: Pick<SegmentDef, 'id' | 'bars'>, content: SegmentContent): string {
  const canonical = JSON.stringify([segment.id, segment.bars, content.entityScale ?? 1,
    content.pipes.map(p => [p.x,p.y,p.length,p.facing,p.tilt ?? 0,p.scale ?? 1]),
    content.pigs.map(p => [p.pipe,p.patrol,p.speed,p.phase])], (_key, value) => typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value);
  return `${segment.id}:${pigAuditHash(canonical)}`;
}

export function pigAuditHash(text: string): string {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ text.charCodeAt(i);
  }
  return `${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}`;
}

export function pigPhysicsKey(geometry: number[]): string {
  return pigAuditHash(JSON.stringify([geometry, Object.entries(combat).sort(([a], [b]) => a.localeCompare(b))]));
}

const allowed = new Set<string>(audited.allowed);
const starts = audited.starts as Record<string, number[]>;
/** Unknown/edited layouts fail closed until the exhaustive audit is rerun. */
export function pigTransitionAllowed(
  previous: { segment: SegmentDef; content: SegmentContent } | undefined,
  next: { segment: SegmentDef; content: SegmentContent },
  physicsKey: string,
  reachableStarts?: readonly number[],
): boolean {
  if (!previous?.content.pigs.length || !next.content.pigs.length) return true;
  const key = `${pigLayoutKey(previous.segment, previous.content)}>${pigLayoutKey(next.segment, next.content)}`;
  if (physicsKey !== audited.physicsKey || !allowed.has(key)) return false;
  // Every tested viewport has a witness whose starting height must also be
  // reachable from the actual prefix, rather than an imaginary free entry.
  return !reachableStarts || starts[key]?.every(y => reachableStarts.some(available => Math.abs(available - y) <= 6)) === true;
}
