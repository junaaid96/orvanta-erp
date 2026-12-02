import { Resource, Signal, linkedSignal } from '@angular/core';

/**
 * The resource's value, but when a reload fails (the till went offline) keep showing the last good one
 * instead of throwing, so the terminal keeps selling from what it already knows.
 */
export function lastGood<T>(res: Pick<Resource<T>, 'hasValue' | 'value' | 'status'>): Signal<T | undefined> {
  return linkedSignal<{ value: T | undefined; failed: boolean }, T | undefined>({
    source: () => (res.hasValue() ? { value: res.value() as T, failed: false } : { value: undefined, failed: res.status() === 'error' }),
    computation: (next, previous) => (next.failed ? previous?.value : next.value),
  });
}
