/**
 * `<aditus-nav>`: wraps a server-rendered navigation menu and enhances it.
 *
 * Call `defineNav()` to register it. The element builds the nav when it
 * connects, removes it when it disconnects, and rebuilds it when an option
 * attribute changes.
 */

import { createNav, type Layout, type NavController, type NavOptions } from './nav.js';

// Lets the module load where the DOM is missing, such as during server rendering.
const Base = (typeof HTMLElement === 'undefined' ? class {} : HTMLElement) as typeof HTMLElement;

export const DEFAULT_NAME = 'aditus-nav';

/**
 * Attributes: `no-current` to leave `aria-current` to the markup alone,
 * `collapse` (`auto`, `never`, or a width in CSS pixels to collapse below)
 * and `label` (the menu button's text).
 */
export class AditusNav extends Base {
  static readonly observedAttributes = ['no-current', 'collapse', 'label'];

  #controller: NavController | null = null;

  /** The options built from the current attributes. */
  get options(): NavOptions {
    const options: NavOptions = {};
    if (this.hasAttribute('no-current')) options.markCurrent = false;
    const collapse = this.getAttribute('collapse')?.trim();
    if (collapse === 'auto' || collapse === 'never') options.collapse = collapse;
    else if (collapse) {
      const width = Number(collapse);
      if (Number.isFinite(width) && width > 0) options.collapse = width;
    }
    const label = this.getAttribute('label')?.trim();
    if (label) options.label = label;
    return options;
  }

  /** Whether the shade is open. */
  get expanded(): boolean {
    return this.#controller?.expanded ?? false;
  }

  /** The layout right now: `'full'`, `'compact'` or `'collapsed'`. */
  get layout(): Layout {
    return this.#controller?.layout ?? 'full';
  }

  /** Measure again and pick the layout that fits (with `collapse="auto"`). */
  refit(): void {
    this.#controller?.refit();
  }

  /** The nav's own links, once connected. */
  get links(): readonly HTMLAnchorElement[] {
    return this.#controller?.links ?? [];
  }

  connectedCallback(): void {
    this.#build();
  }

  disconnectedCallback(): void {
    this.#controller?.destroy();
    this.#controller = null;
  }

  attributeChangedCallback(_name: string, previous: string | null, value: string | null): void {
    if (this.#controller && previous !== value) this.#build();
  }

  /** Open the shade, when the menu is collapsed. */
  open(): void {
    this.#controller?.open();
  }

  /** Close the shade. With `returnFocus`, move focus back to the menu button. */
  close(returnFocus?: boolean): void {
    this.#controller?.close(returnFocus);
  }

  /** Match the links against the page URL again, after a page change without a full load. */
  update(url?: string): void {
    this.#controller?.update(url);
  }

  #build(): void {
    this.#controller?.destroy();
    this.#controller = createNav(this, this.options);
  }
}

export interface DefineNavOptions {
  /** Tag name to register. Default `aditus-nav`. */
  name?: string;
  /** Registry to use. Default the global `customElements`. */
  registry?: CustomElementRegistry;
}

/**
 * Register the element. Safe to call more than once. Returns the registered
 * class, or `undefined` where there is no custom element registry.
 */
export function defineNav(options: DefineNavOptions = {}): typeof AditusNav | undefined {
  const registry = options.registry ?? globalThis.customElements;
  if (!registry) return undefined;
  const name = options.name ?? DEFAULT_NAME;
  const existing = registry.get(name);
  if (existing) return existing as typeof AditusNav;
  // A second name needs its own subclass: a class can only be registered once.
  const Element = registry.getName?.(AditusNav) ? class extends AditusNav {} : AditusNav;
  registry.define(name, Element);
  return Element;
}

declare global {
  interface HTMLElementTagNameMap {
    'aditus-nav': AditusNav;
  }
}
