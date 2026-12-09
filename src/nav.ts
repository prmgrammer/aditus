import { CLOSE_MS, EASING, OPEN_MS, shadeFrames } from './shade.js';

export interface NavOptions {
  /**
   * Mark the link to the current page with `aria-current="page"`, unless the
   * markup already marks one. Default `true`.
   */
  markCurrent?: boolean;
  /** The page URL to match links against. Default `location.href`. */
  url?: string;
  /**
   * When the menu gives way on narrow screens.
   *
   * - `'auto'` (the default): measure. While the links fit on one row beside
   *   whatever comes before the menu (such as a logo), show them as pills;
   *   when they don't, try the compact layout (one joined bar of smaller
   *   links); when that doesn't fit either, collapse behind a menu button.
   * - A number: collapse below that viewport width in CSS pixels, with no
   *   compact step.
   * - `'never'`: always show the pills, wrapping if need be.
   */
  collapse?: 'auto' | 'never' | number;
  /** Text of the menu button. Default `'Menu'`. */
  label?: string;
}

export interface NavController {
  /** The nav's own links: the first link in each list item. */
  readonly links: readonly HTMLAnchorElement[];
  /** The menu button Aditus added before the root, or `null` if the menu never collapses. */
  readonly button: HTMLButtonElement | null;
  /** The layout right now: `'full'` pills, the `'compact'` bar, or `'collapsed'` behind the button. */
  readonly layout: Layout;
  /** Whether the menu is collapsed behind its button right now. */
  readonly collapsed: boolean;
  /** Whether the shade is open (or opening). */
  readonly expanded: boolean;
  /** Open the shade, if collapsed, and move focus to the first link. */
  open(): void;
  /** Close the shade. With `returnFocus`, move focus back to the menu button. */
  close(returnFocus?: boolean): void;
  /**
   * Match the links against the page URL again (or against `url`), for sites
   * that change page without a full load.
   */
  update(url?: string): void;
  /** With `collapse: 'auto'`, measure again and pick the layout that fits, such as after a change of content. */
  refit(): void;
  /** Undo everything Aditus added. The markup is left as it was served. */
  destroy(): void;
}

export type Layout = 'full' | 'compact' | 'collapsed';

/** Attribute on the root while Aditus is active, so CSS can tell the script ran. */
export const ACTIVE_ATTRIBUTE = 'data-aditus';
/** Attribute on the root while the links are drawn as the compact bar. */
export const COMPACT_ATTRIBUTE = 'data-aditus-compact';
/** Attribute on the root while the menu is collapsed behind its button. */
export const COLLAPSED_ATTRIBUTE = 'data-aditus-collapsed';
/** Attribute on the root while the shade is open or opening. */
export const OPEN_ATTRIBUTE = 'data-aditus-open';

export const DEFAULT_LABEL = 'Menu';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const instances = new WeakMap<Element, NavController>();
let ids = 0;

/** A path without `index.html` or a trailing slash, so `/a/`, `/a` and `/a/index.html` match. */
export function normalizePath(path: string): string {
  const trimmed = path.replace(/\/index\.html?$/i, '/').replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * Whether `link` leads to the page at `page`: same origin and path, ignoring
 * the query. In-page anchors (any link with a `#` fragment) never count, so a
 * link to `/#work` is not the home page.
 */
export function isCurrentLink(link: HTMLAnchorElement, page: URL): boolean {
  const href = link.getAttribute('href');
  if (href === null || href.includes('#')) return false;
  let target: URL;
  try {
    target = new URL(href, page);
  } catch {
    return false;
  }
  return target.origin === page.origin && normalizePath(target.pathname) === normalizePath(page.pathname);
}

/** The first link in each list item: the nav's own links, not extras beside them. */
function findLinks(root: Element): HTMLAnchorElement[] {
  return [...root.querySelectorAll('li')]
    .map((item) => item.firstElementChild)
    .filter((child): child is HTMLAnchorElement => child?.localName === 'a');
}

function pageUrl(url?: string): URL | null {
  const href = url ?? (typeof location === 'undefined' ? undefined : location.href);
  if (!href) return null;
  try {
    return new URL(href);
  } catch {
    return null;
  }
}

function buildButton(doc: Document, root: HTMLElement, label: string): HTMLButtonElement {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'aditus-button';
  button.hidden = true;
  button.setAttribute('aria-controls', root.id);
  button.setAttribute('aria-expanded', 'false');
  const icon = doc.createElement('span');
  icon.className = 'aditus-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.append(doc.createElement('span'), doc.createElement('span'), doc.createElement('span'));
  const text = doc.createElement('span');
  text.className = 'aditus-label';
  text.textContent = label;
  button.append(icon, text);
  return button;
}

type State = 'closed' | 'opening' | 'open' | 'closing';

/**
 * Whether the menu sits on one row: every list item and every other piece of
 * the menu on the same line, and the menu on the same line as whatever comes
 * before it (skipping Aditus's own button). With no layout to measure (all boxes
 * empty), it counts as fitting.
 */
function fitsOnOneRow(root: HTMLElement, button: HTMLElement | null): boolean {
  const items = [...root.querySelectorAll('li')];
  const others = [...root.children].filter((child) => !items.some((item) => child.contains(item)));
  const boxes = [...items, ...others]
    .map((el) => el.getBoundingClientRect())
    .filter((box) => box.width > 0 || box.height > 0);
  if (boxes.length === 0) return true;
  // Anything starting at or below the bottom of the shortest piece is on a lower row.
  const firstBottom = Math.min(...boxes.map((box) => box.bottom));
  if (boxes.some((box) => box.top >= firstBottom - 1)) return false;
  let before = root.previousElementSibling;
  if (before && before === button) before = before.previousElementSibling;
  if (before) {
    const other = before.getBoundingClientRect();
    const own = root.getBoundingClientRect();
    if (other.height > 0 && own.top >= other.bottom - 1) return false;
  }
  return true;
}

/**
 * Enhance a navigation menu. `root` holds a list of links, usually
 * `<nav><ul><li><a>…</a></li></ul></nav>`; each list item's first link is a
 * nav link, and anything after it in the item (such as a note or a second
 * link) is left alone. Other content in `root`, such as a theme switch, goes
 * into the shade with the links.
 *
 * As the space narrows, the pills give way to a compact bar (taking any extra
 * with a boolean `compact` property, such as a theme switch, with them), then to a menu
 * button that Aditus adds just before `root` (see `collapse`). The button opens
 * `root` as a shade that unrolls from the top of the page. The shade is part of
 * the page, not fixed to the screen, so it scrolls with the header and the
 * button always sits where it was. Aditus's stylesheet (`aditus/aditus.css`) draws
 * the pills, the bar and the shade.
 */
export function createNav(root: HTMLElement, options: NavOptions = {}): NavController {
  instances.get(root)?.destroy();

  const markCurrent = options.markCurrent !== false;
  const collapse = options.collapse ?? 'auto';
  const label = options.label ?? DEFAULT_LABEL;
  const links = findLinks(root);
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  let marked: HTMLAnchorElement | null = null;
  let destroyed = false;

  // Current page.
  const unmark = (): void => {
    marked?.removeAttribute('aria-current');
    marked = null;
  };

  const match = (url?: string): void => {
    unmark();
    if (!markCurrent) return;
    // Markup that already marks a page knows best.
    if (links.some((link) => link.hasAttribute('aria-current'))) return;
    const page = pageUrl(url);
    if (!page) return;
    const current = links.find((link) => isCurrentLink(link, page));
    if (current) {
      current.setAttribute('aria-current', 'page');
      marked = current;
    }
  };

  root.setAttribute(ACTIVE_ATTRIBUTE, '');
  match(options.url);

  // How the width is watched: measured, a breakpoint, or not at all. Either
  // way the button needs a place beside the root.
  const placed = root.parentElement !== null;
  const auto = collapse === 'auto' && placed;
  const query =
    typeof collapse === 'number' && Number.isFinite(collapse) && placed && typeof view?.matchMedia === 'function'
      ? view.matchMedia(`(max-width: ${collapse - 0.02}px)`)
      : null;
  const collapsible = auto || query !== null;
  const originalId = root.getAttribute('id');
  const originalHidden = root.hidden;
  let button: HTMLButtonElement | null = null;
  let layout: Layout = 'full';
  let state: State = 'closed';
  let animation: Animation | null = null;

  const reducedMotion = (): boolean => {
    try {
      return view?.matchMedia(REDUCED_MOTION).matches ?? false;
    } catch {
      return false;
    }
  };

  const canAnimate = (): boolean => typeof root.animate === 'function' && !reducedMotion();

  /** Start the unroll. Cancelling rejects `finished`, which is expected, so it is marked handled. */
  const unroll = (options: KeyframeAnimationOptions): Animation => {
    const running = root.animate(shadeFrames(origin()), { easing: EASING, fill: 'both', ...options });
    running.finished?.catch(() => {});
    return running;
  };

  /** Where the button sits across the shade, in percent, so the shade unrolls from it. */
  const origin = (): number => {
    const box = root.getBoundingClientRect();
    const own = button?.getBoundingClientRect();
    if (!own || box.width <= 0) return 100;
    return Math.min(100, Math.max(0, ((own.left + own.width / 2 - box.left) / box.width) * 100));
  };

  const stopAnimation = (): void => {
    if (animation) {
      animation.onfinish = null;
      animation.cancel();
    }
    animation = null;
  };

  const setExpanded = (value: boolean): void => {
    button?.setAttribute('aria-expanded', String(value));
    root.toggleAttribute(OPEN_ATTRIBUTE, value);
  };

  const finishOpen = (): void => {
    stopAnimation();
    state = 'open';
  };

  const finishClose = (): void => {
    stopAnimation();
    state = 'closed';
    if (layout === 'collapsed') root.hidden = true;
  };

  const open = (): void => {
    if (destroyed || layout !== 'collapsed' || state === 'open' || state === 'opening') return;
    setExpanded(true);
    root.hidden = false;
    if (state === 'closing' && animation) {
      // Turn the roll-up round where it is.
      state = 'opening';
      animation.onfinish = finishOpen;
      animation.reverse();
    } else if (canAnimate()) {
      state = 'opening';
      animation = unroll({ duration: OPEN_MS });
      animation.onfinish = finishOpen;
    } else {
      finishOpen();
    }
    links[0]?.focus();
  };

  const close = (returnFocus = false): void => {
    if (destroyed || layout !== 'collapsed' || state === 'closed' || state === 'closing') return;
    setExpanded(false);
    if (state === 'opening' && animation) {
      state = 'closing';
      animation.onfinish = finishClose;
      animation.reverse();
    } else if (canAnimate()) {
      state = 'closing';
      animation = unroll({ duration: CLOSE_MS, direction: 'reverse' });
      animation.onfinish = finishClose;
    } else {
      finishClose();
    }
    if (returnFocus) button?.focus();
  };

  // Extras that can go compact themselves (any element with a boolean
  // `compact` property, such as a theme switch) follow the compact bar. Their
  // own setting comes back when Aditus is destroyed.
  const extrasCompact = new Map<Element & { compact: boolean }, boolean>();
  const compactExtras = (value: boolean): void => {
    for (const child of root.children) {
      if (links.some((link) => child.contains(link))) continue;
      const extra = child as Element & { compact?: unknown };
      if (typeof extra.compact !== 'boolean') continue;
      const own = extra as Element & { compact: boolean };
      if (!extrasCompact.has(own)) extrasCompact.set(own, own.compact);
      if (own.compact !== value) own.compact = value;
    }
  };

  /** Draw `next` as it settles: just the attributes, with the shade shown or hidden to match. */
  const draw = (next: Layout, shadeShown: boolean): void => {
    root.toggleAttribute(COMPACT_ATTRIBUTE, next === 'compact');
    if (auto) compactExtras(next === 'compact');
    root.toggleAttribute(COLLAPSED_ATTRIBUTE, next === 'collapsed');
    root.hidden = next === 'collapsed' ? !shadeShown : originalHidden;
    if (button) button.hidden = next !== 'collapsed';
  };

  /** Switch layout. Leaving or entering the collapsed layout starts the shade closed. */
  const setLayout = (next: Layout): void => {
    if (next === layout) return;
    stopAnimation();
    state = 'closed';
    setExpanded(false);
    layout = next;
    draw(next, false);
  };

  /**
   * Try each layout, roomiest first, and keep the first that fits on one row.
   * The trial layouts are drawn and measured in the same task, so none of them
   * is ever painted.
   */
  const fit = (): void => {
    if (destroyed || !auto) return;
    const shadeShown = !root.hidden;
    let next: Layout = 'collapsed';
    for (const trial of ['full', 'compact'] as const) {
      draw(trial, true);
      if (fitsOnOneRow(root, button)) {
        next = trial;
        break;
      }
    }
    draw(layout, shadeShown);
    setLayout(next);
  };

  // Measure again when anything that sets the fit changes size: the space
  // around the menu, or the menu's own pieces (fonts loading, a switch
  // upgrading). Only width matters, and the work waits for the next frame.
  // Widths are compared exactly: with fluid padding the space can change by
  // less than a pixel, and a fraction can be the difference between fitting
  // and not. Measuring again settles on the same layout, so it can't loop.
  let frame: number | null = null;
  const schedule = (): void => {
    if (destroyed || frame !== null) return;
    frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : (setTimeout(run, 16) as unknown as number);
  };
  const run = (): void => {
    frame = null;
    fit();
  };
  const widths = new WeakMap<Element, number>();
  const observer =
    auto && typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
          let changed = false;
          for (const entry of entries) {
            const width = entry.contentRect.width;
            if (widths.get(entry.target) !== width) changed = true;
            widths.set(entry.target, width);
          }
          if (changed) schedule();
        })
      : null;
  const fonts = (doc as Document & { fonts?: FontFaceSet }).fonts;

  const inside = (node: unknown): boolean =>
    node instanceof Node && (root.contains(node) || (button !== null && button.contains(node)));

  const onButtonClick = (): void => (state === 'open' || state === 'opening' ? close() : open());
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && (state === 'open' || state === 'opening')) close(true);
  };
  /** Whether a press lands within the shade or the button, judged by position. */
  const over = (event: Event): boolean => {
    const { clientX: x, clientY: y } = event as PointerEvent;
    if (typeof x !== 'number' || typeof y !== 'number') return false;
    return [root, button].some((el) => {
      if (!el || el.hidden) return false;
      const box = el.getBoundingClientRect();
      return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    });
  };
  const onPointerDown = (event: Event): void => {
    if (inside(event.target)) return;
    // While a view transition runs (such as a theme switch started from the
    // shade), the page is a snapshot and the browser hands every press to
    // <html>. Judge those by where they land, so the shade stays open.
    if (event.target === doc.documentElement && over(event)) return;
    close();
  };
  const onFocusOut = (event: FocusEvent): void => {
    if (event.relatedTarget && !inside(event.relatedTarget)) close();
  };
  const onClick = (event: Event): void => {
    // Choosing a link closes the shade, which matters for links within the page.
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    if (target && root.contains(target)) close();
  };
  const onWidthChange = (event: MediaQueryListEvent): void => setLayout(event.matches ? 'collapsed' : 'full');

  if (collapsible) {
    if (originalId === null) root.id = `aditus-${++ids}`;
    button = buildButton(doc, root, label);
    root.before(button);
    button.addEventListener('click', onButtonClick);
    doc.addEventListener('keydown', onKeyDown);
    doc.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('focusout', onFocusOut);
    root.addEventListener('click', onClick);
  }
  if (query) {
    query.addEventListener('change', onWidthChange);
    setLayout(query.matches ? 'collapsed' : 'full');
  }
  if (auto) {
    if (observer) {
      observer.observe(root.parentElement!);
      for (const child of root.children) observer.observe(child);
      const before = button?.previousElementSibling;
      if (before) observer.observe(before);
    } else {
      view?.addEventListener('resize', schedule);
    }
    fonts?.addEventListener?.('loadingdone', schedule);
    fit();
  }

  const controller: NavController = {
    links,

    get button() {
      return button;
    },

    get layout() {
      return layout;
    },

    get collapsed() {
      return layout === 'collapsed';
    },

    get expanded() {
      return state === 'open' || state === 'opening';
    },

    open,
    close,

    update(url?: string) {
      if (!destroyed) match(url);
    },

    refit: fit,

    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopAnimation();
      unmark();
      if (frame !== null) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
        clearTimeout(frame);
        frame = null;
      }
      observer?.disconnect();
      if (auto && !observer) view?.removeEventListener('resize', schedule);
      if (auto) fonts?.removeEventListener?.('loadingdone', schedule);
      query?.removeEventListener('change', onWidthChange);
      if (button) {
        doc.removeEventListener('keydown', onKeyDown);
        doc.removeEventListener('pointerdown', onPointerDown);
        root.removeEventListener('focusout', onFocusOut);
        root.removeEventListener('click', onClick);
        button.removeEventListener('click', onButtonClick);
        button.remove();
        button = null;
        if (originalId === null) root.removeAttribute('id');
      }
      root.hidden = originalHidden;
      root.removeAttribute(COMPACT_ATTRIBUTE);
      for (const [extra, own] of extrasCompact) extra.compact = own;
      root.removeAttribute(COLLAPSED_ATTRIBUTE);
      root.removeAttribute(OPEN_ATTRIBUTE);
      root.removeAttribute(ACTIVE_ATTRIBUTE);
      if (instances.get(root) === controller) instances.delete(root);
    },
  };

  instances.set(root, controller);
  return controller;
}
