import { SOUK_AREAS, type Vec3 } from '@lodgy/shared';

export const areaAt = (feet: Vec3) => SOUK_AREAS.find((area) => feet.x >= area.x0 && feet.x <= area.x1 && feet.z >= area.z0 && feet.z <= area.z1) ?? null;

export function createAreaEntries() {
  const seen = new Set<string>();
  return {
    // The name to show when the player stands in an area for the first time.
    enter(feet: Vec3 | null): string | null {
      const area = feet ? areaAt(feet) : null;
      if (!area || seen.has(area.id)) return null;
      seen.add(area.id);
      return area.label;
    },
    reset: () => seen.clear(),
  };
}

export function checklist(visited: readonly string[] | undefined) {
  const rows = SOUK_AREAS.map((area) => ({ id: area.id, label: area.label, done: visited?.includes(area.id) ?? false }));
  return { rows, count: `${rows.filter((row) => row.done).length}/${rows.length}` };
}
