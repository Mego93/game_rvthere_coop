interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void }
const STORE_KEY = 'lodgy.sway';

// On unless switched off; storage may be blocked, so every access is guarded.
export function loadSway(store: Store | null): boolean {
  try {
    return store?.getItem(STORE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveSway(on: boolean, store: Store | null): void {
  try { store?.setItem(STORE_KEY, on ? '1' : '0'); } catch { /* blocked storage: the choice lasts this run only */ }
}

export const swayLabel = (on: boolean): string => `Vehicle sway: ${on ? 'on' : 'off'}`;
