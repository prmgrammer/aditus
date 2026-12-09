import { vi } from 'vitest';

/**
 * A controllable matchMedia: the menu's width query and prefers-reduced-motion.
 * Each query string gets one shared list, so a test can flip it and the
 * listeners hear about it.
 */
export function mockMedia({ narrow = false, reduce = false } = {}) {
  const state = { narrow, reduce };
  const lists = new Map<string, { matches: boolean; listeners: Set<(event: MediaQueryListEvent) => void> }>();
  const matchesFor = (query: string) =>
    query.includes('reduced-motion') ? state.reduce : query.includes('max-width') ? state.narrow : false;
  const matchMedia = vi.fn((query: string) => {
    let entry = lists.get(query);
    if (!entry) {
      entry = { matches: matchesFor(query), listeners: new Set() };
      lists.set(query, entry);
    }
    const shared = entry;
    return {
      media: query,
      get matches() {
        return matchesFor(query);
      },
      addEventListener: (_: string, fn: (event: MediaQueryListEvent) => void) => shared.listeners.add(fn),
      removeEventListener: (_: string, fn: (event: MediaQueryListEvent) => void) => shared.listeners.delete(fn),
    } as unknown as MediaQueryList;
  });
  vi.spyOn(window, 'matchMedia').mockImplementation(matchMedia);
  return {
    matchMedia,
    /** Listeners still attached to the width query. */
    widthListeners: () =>
      [...lists.entries()].filter(([q]) => q.includes('max-width')).reduce((n, [, e]) => n + e.listeners.size, 0),
    setNarrow(value: boolean) {
      state.narrow = value;
      for (const [query, entry] of lists) {
        if (!query.includes('max-width')) continue;
        for (const fn of [...entry.listeners]) fn({ matches: value, media: query } as MediaQueryListEvent);
      }
    },
    setReduce(value: boolean) {
      state.reduce = value;
    },
  };
}

/** A stand-in for Element.animate that a test finishes by hand. */
export function mockAnimate(el: HTMLElement) {
  const animations: FakeAnimation[] = [];
  class FakeAnimation {
    onfinish: (() => void) | null = null;
    reversed = 0;
    cancelled = false;
    constructor(
      readonly keyframes: Keyframe[],
      readonly options: KeyframeAnimationOptions,
    ) {}
    reverse() {
      this.reversed++;
    }
    cancel() {
      this.cancelled = true;
    }
    finish() {
      this.onfinish?.();
    }
  }
  el.animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const animation = new FakeAnimation(keyframes, options);
    animations.push(animation);
    return animation as unknown as Animation;
  }) as unknown as typeof el.animate;
  return {
    animations,
    last: () => animations[animations.length - 1]!,
  };
}
