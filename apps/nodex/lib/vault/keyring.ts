// RC-45: where the unlocked key lives, in this page's memory alone. A reload, a closed tab or ten idle minutes lose it.

export const IDLE_MS = 10 * 60 * 1000;

let key: CryptoKey | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export function lock(): void {
  clearTimeout(timer);
  timer = undefined;
  if (key === null) return;
  key = null;
  notify();
}

export function unlockWith(next: CryptoKey): void {
  const was = key !== null;
  key = next;
  clearTimeout(timer);
  timer = setTimeout(lock, IDLE_MS);
  if (!was) notify();
}

// Using the key counts as activity: it pushes the lock ten minutes out.
export function currentKey(): CryptoKey | null {
  if (key !== null) {
    clearTimeout(timer);
    timer = setTimeout(lock, IDLE_MS);
  }
  return key;
}

export const isUnlocked = (): boolean => key !== null;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
