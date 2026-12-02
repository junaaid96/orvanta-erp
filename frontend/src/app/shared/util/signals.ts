import { Signal, effect, signal, untracked } from '@angular/core';

/** A read-only copy of `source` that only updates after it has been stable for `ms` (search boxes). */
export function debounced<T>(source: Signal<T>, ms = 300): Signal<T> {
  const out = signal(untracked(source));
  effect((onCleanup) => {
    const value = source();
    const handle = setTimeout(() => out.set(value), ms);
    onCleanup(() => clearTimeout(handle));
  });
  return out.asReadonly();
}
