import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNav, type NavController } from '../src/index.js';
import { mockMedia } from './helpers.js';

/**
 * A fake layout, since happy-dom does none. The menu needs 600px as pills and
 * 400px as the compact bar; with less, its last links wrap onto a second row.
 */
const NEED = { full: 600, compact: 400 };
let available = 1000;

const box = (top: number, left = 0) =>
  ({ top, bottom: top + 40, left, right: left + 80, width: 80, height: 40, x: left, y: top }) as DOMRect;

let controllers: NavController[] = [];

function mount() {
  const header = document.createElement('header');
  const logo = document.createElement('a');
  logo.href = '/';
  logo.textContent = 'Logo';
  const root = document.createElement('div');
  root.innerHTML = `<nav><ul>
    <li><a href="/a">A</a></li><li><a href="/b">B</a></li><li><a href="/c">C</a></li>
  </ul></nav>`;
  header.append(logo, root);
  document.body.append(header);

  const fits = () => available >= (root.hasAttribute('data-aditus-compact') ? NEED.compact : NEED.full);
  [...root.querySelectorAll('li')].forEach((li, i) => {
    li.getBoundingClientRect = () => box(fits() || i < 2 ? 0 : 50, i * 90);
  });
  logo.getBoundingClientRect = () => box(0);
  root.getBoundingClientRect = () => box(0, 100);

  const controller = createNav(root, { collapse: 'auto' });
  controllers.push(controller);
  return { header, logo, root, controller };
}

beforeEach(() => {
  available = 1000;
  mockMedia({ reduce: true });
});

afterEach(() => {
  for (const controller of controllers) controller.destroy();
  controllers = [];
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("collapse: 'auto'", () => {
  it('shows the pills while they fit on one row', () => {
    const { root, controller } = mount();
    expect(controller.layout).toBe('full');
    expect(root.hasAttribute('data-aditus-compact')).toBe(false);
    expect(controller.button?.hidden).toBe(true);
  });

  it('switches to the compact bar when the pills would wrap', () => {
    available = 500;
    const { root, controller } = mount();
    expect(controller.layout).toBe('compact');
    expect(root.hasAttribute('data-aditus-compact')).toBe(true);
    expect(root.hidden).toBe(false);
    expect(controller.button?.hidden).toBe(true);
  });

  it('collapses behind the button only when the compact bar would wrap too', () => {
    available = 300;
    const { root, controller } = mount();
    expect(controller.layout).toBe('collapsed');
    expect(root.hasAttribute('data-aditus-compact')).toBe(false);
    expect(root.hasAttribute('data-aditus-collapsed')).toBe(true);
    expect(root.hidden).toBe(true);
    expect(controller.button?.hidden).toBe(false);
  });

  it('counts dropping below the logo as not fitting', () => {
    const { root, controller } = mount();
    // The pills fit on one row, but only on a row of their own.
    root.getBoundingClientRect = () => (root.hasAttribute('data-aditus-compact') ? box(0, 100) : box(50));
    controller.refit();
    expect(controller.layout).toBe('compact');
  });

  it('moves between layouts as the space changes, and back', () => {
    const { controller } = mount();
    for (const [width, expected] of [
      [500, 'compact'],
      [300, 'collapsed'],
      [500, 'compact'],
      [1000, 'full'],
    ] as const) {
      available = width;
      controller.refit();
      expect(controller.layout).toBe(expected);
    }
  });

  it('keeps an open shade open when the space changes but it still has to collapse', () => {
    available = 300;
    const { root, controller } = mount();
    controller.open();
    available = 320;
    controller.refit();
    expect(controller.expanded).toBe(true);
    expect(root.hidden).toBe(false);
  });

  it('closes the shade when there is room for the links again', () => {
    available = 300;
    const { root, controller } = mount();
    controller.open();
    available = 500;
    controller.refit();
    expect(controller.layout).toBe('compact');
    expect(controller.expanded).toBe(false);
    expect(root.hasAttribute('data-aditus-open')).toBe(false);
    expect(controller.button?.getAttribute('aria-expanded')).toBe('false');
  });

  it('takes extras with a compact property along with the compact bar, measuring them that way', () => {
    // A theme switch that is only narrow enough when compact.
    class Switch extends HTMLElement {
      compact = false;
    }
    if (!customElements.get('test-switch')) customElements.define('test-switch', Switch);
    const header = document.createElement('header');
    const root = document.createElement('div');
    root.innerHTML = '<ul><li><a href="/a">A</a></li></ul><test-switch></test-switch><span>note</span>';
    header.append(root);
    document.body.append(header);
    const toggle = root.querySelector('test-switch') as Switch;
    const note = root.querySelector('span') as HTMLElement & { compact?: unknown };
    root.querySelector('li')!.getBoundingClientRect = () => box(0);
    toggle.getBoundingClientRect = () => (toggle.compact && available >= 300 ? box(0, 100) : box(50));
    note.getBoundingClientRect = () => box(0, 200);

    available = 500;
    const controller = createNav(root);
    controllers.push(controller);
    expect(controller.layout).toBe('compact');
    expect(toggle.compact).toBe(true);
    expect(note.compact).toBeUndefined();

    available = 200;
    controller.refit();
    expect(controller.layout).toBe('collapsed');
    expect(toggle.compact).toBe(false); // the shade has room for it

    available = 500;
    controller.refit();
    controller.destroy();
    expect(toggle.compact).toBe(false); // its own setting again
  });

  it('counts as fitting when there is no layout to measure', () => {
    const header = document.createElement('header');
    const root = document.createElement('div');
    root.innerHTML = '<ul><li><a href="/a">A</a></li></ul>';
    header.append(root);
    document.body.append(header);
    const controller = createNav(root);
    controllers.push(controller);
    expect(controller.layout).toBe('full');
  });
});

describe('watching for changes', () => {
  function mockResizeObserver() {
    const observers: { callback: ResizeObserverCallback; targets: Element[]; disconnected: boolean }[] = [];
    class FakeResizeObserver {
      record: { callback: ResizeObserverCallback; targets: Element[]; disconnected: boolean };
      constructor(callback: ResizeObserverCallback) {
        this.record = { callback, targets: [], disconnected: false };
        observers.push(this.record);
      }
      observe(el: Element) {
        this.record.targets.push(el);
      }
      unobserve() {}
      disconnect() {
        this.record.disconnected = true;
      }
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const resize = (target: Element, width: number) =>
      observers.at(-1)!.callback(
        [{ target, contentRect: { width } } as unknown as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    return { observers, resize };
  }

  it('watches the space around the menu, what comes before it, and its own pieces', () => {
    const ro = mockResizeObserver();
    const { header, logo, root } = mount();
    const targets = ro.observers.at(-1)!.targets;
    expect(targets).toContain(header);
    expect(targets).toContain(logo);
    expect(targets).toContain(root.querySelector('nav'));
  });

  it('measures again on the next frame when a width changes', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
    const ro = mockResizeObserver();
    const { header, controller } = mount();
    ro.resize(header, 1000);
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('full');

    available = 500;
    ro.resize(header, 500);
    expect(controller.layout).toBe('full'); // not until the frame
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('compact');
  });

  it('measures again when the space changes by less than a pixel', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
    const ro = mockResizeObserver();
    const { header, controller } = mount();
    ro.resize(header, 671.4);
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('full');
    available = 500; // the last fraction of room is gone
    ro.resize(header, 670.6);
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('compact');
  });

  it('ignores a resize that leaves the width as it was', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
    const ro = mockResizeObserver();
    const { header, controller } = mount();
    ro.resize(header, 1000);
    vi.advanceTimersByTime(20);
    const refit = vi.spyOn(controller, 'refit');
    available = 500;
    ro.resize(header, 1000);
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('full');
    expect(refit).not.toHaveBeenCalled();
  });

  it('measures again once web fonts load', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    const { controller } = mount();
    available = 500;
    fonts.dispatchEvent(new Event('loadingdone'));
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('compact');
    controller.destroy();
    available = 1000;
    fonts.dispatchEvent(new Event('loadingdone'));
    vi.advanceTimersByTime(20);
    expect(controller.layout).toBe('compact');
    Reflect.deleteProperty(document, 'fonts');
  });

  it('stops watching on destroy, and removes the compact attribute', () => {
    const ro = mockResizeObserver();
    available = 500;
    const { root, controller } = mount();
    controller.destroy();
    expect(ro.observers.at(-1)!.disconnected).toBe(true);
    expect(root.hasAttribute('data-aditus-compact')).toBe(false);
  });
});
