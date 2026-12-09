import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNav, shadeEdge, type NavController, type NavOptions } from '../src/index.js';
import { mockAnimate, mockMedia } from './helpers.js';

const MENU = `
  <nav aria-label="Main">
    <ul>
      <li><a href="/#work">Work</a></li>
      <li><a href="/resume">Resume</a></li>
      <li><a href="/#contact">Contact</a></li>
    </ul>
  </nav>
  <button class="extra" type="button">Theme</button>`;

let media: ReturnType<typeof mockMedia>;
let controllers: NavController[] = [];

function mount(options: NavOptions = {}) {
  const header = document.createElement('header');
  const outside = document.createElement('a');
  outside.href = '/';
  outside.textContent = 'Home';
  const root = document.createElement('div');
  root.innerHTML = MENU;
  header.append(outside, root);
  document.body.append(header);
  // A breakpoint, so the shade tests don't depend on layout; 'auto' has its own tests.
  const controller = createNav(root, { url: 'https://pmcintosh.com/', collapse: 640, ...options });
  controllers.push(controller);
  const button = controller.button!;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('li > a')];
  return { header, outside, root, controller, button, links };
}

/** Points of the clip polygon at progress t, as [x, y] numbers. */
function points(t: number, origin = 50): [number, number][] {
  return shadeEdge(t, origin)
    .replace(/^polygon\(|\)$/g, '')
    .split(', ')
    .map((p) => p.split(' ').map(parseFloat) as [number, number]);
}

beforeEach(() => {
  media = mockMedia({ narrow: true });
});

afterEach(() => {
  for (const controller of controllers) controller.destroy();
  controllers = [];
  document.body.replaceChildren();
});

describe('collapsing', () => {
  it('collapses behind a menu button below the breakpoint', () => {
    const { root, button, controller } = mount();
    expect(controller.collapsed).toBe(true);
    expect(root.hasAttribute('data-aditus-collapsed')).toBe(true);
    expect(root.hidden).toBe(true);
    expect(button.hidden).toBe(false);
    expect(button.nextElementSibling).toBe(root);
  });

  it('asks for the breakpoint it was given', () => {
    mount({ collapse: 760 });
    expect(media.matchMedia).toHaveBeenCalledWith('(max-width: 759.98px)');
  });

  it('stays inline above the breakpoint, with the button hidden', () => {
    media = mockMedia({ narrow: false });
    const { root, button, controller } = mount();
    expect(controller.collapsed).toBe(false);
    expect(root.hidden).toBe(false);
    expect(button.hidden).toBe(true);
  });

  it("never collapses with collapse: 'never'", () => {
    const { root, controller } = mount({ collapse: 'never' });
    expect(controller.button).toBeNull();
    expect(controller.collapsed).toBe(false);
    expect(root.hidden).toBe(false);
    expect(media.widthListeners()).toBe(0);
  });

  it('follows the width as it changes, starting closed each time', () => {
    const { root, button, controller } = mount();
    controller.open();
    media.setNarrow(false);
    expect(controller.collapsed).toBe(false);
    expect(controller.expanded).toBe(false);
    expect(root.hidden).toBe(false);
    expect(root.hasAttribute('data-aditus-open')).toBe(false);
    expect(button.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');

    media.setNarrow(true);
    expect(controller.collapsed).toBe(true);
    expect(root.hidden).toBe(true);
    expect(button.hidden).toBe(false);
  });
});

describe('menu button', () => {
  it('is a real button that controls the shade', () => {
    const { root, button } = mount();
    expect(button.localName).toBe('button');
    expect(button.type).toBe('button');
    expect(root.id).not.toBe('');
    expect(button.getAttribute('aria-controls')).toBe(root.id);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('is named by its visible label, with a decorative icon', () => {
    const { button } = mount({ label: 'Pages' });
    expect(button.textContent).toBe('Pages');
    expect(button.querySelector('.aditus-icon')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps an id the root already has', () => {
    const header = document.createElement('header');
    const root = document.createElement('div');
    root.id = 'site-nav';
    root.innerHTML = MENU;
    header.append(root);
    document.body.append(header);
    const controller = createNav(root, { collapse: 640 });
    controllers.push(controller);
    expect(controller.button?.getAttribute('aria-controls')).toBe('site-nav');
    controller.destroy();
    expect(root.id).toBe('site-nav');
  });
});

describe('opening and closing (no animation)', () => {
  beforeEach(() => media.setReduce(true));

  it('opens on click and moves focus to the first link', () => {
    const { root, button, links, controller } = mount();
    button.click();
    expect(controller.expanded).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(root.hidden).toBe(false);
    expect(root.hasAttribute('data-aditus-open')).toBe(true);
    expect(document.activeElement).toBe(links[0]);
  });

  it('closes on a second click, leaving focus on the button', () => {
    const { root, button } = mount();
    button.click();
    button.focus();
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it('closes on Escape and returns focus to the button', () => {
    const { root, button } = mount();
    button.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(root.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it('ignores Escape while closed', () => {
    const { button, outside } = mount();
    outside.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(outside);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when a link is chosen', () => {
    const { root, button, links } = mount();
    button.click();
    links[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(root.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('stays open for other content in the shade', () => {
    const { root, button } = mount();
    button.click();
    root.querySelector<HTMLButtonElement>('.extra')!.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('closes on a press outside, but not inside or on the button', () => {
    const { root, button, outside } = mount();
    button.click();
    root.querySelector('a')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.hidden).toBe(true);
  });

  it('stays open for a press on <html> that lands within the shade, as during a view transition', () => {
    const { root, button } = mount();
    button.click();
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 300));
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(320, 10, 60, 40));
    const press = (x: number, y: number) =>
      document.documentElement.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
    press(200, 150);
    press(340, 20);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    press(200, 450);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when focus leaves the shade, but not when it moves to the button', () => {
    const { root, button, links, outside } = mount();
    button.click();
    links[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: button }));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    links[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.hidden).toBe(true);
  });

  it('does nothing with open() while the menu is inline', () => {
    media = mockMedia({ narrow: false });
    const { root, controller } = mount();
    controller.open();
    expect(controller.expanded).toBe(false);
    expect(root.hasAttribute('data-aditus-open')).toBe(false);
  });
});

describe('unroll animation', () => {
  it('unrolls with a clip-path from the button, then removes it', () => {
    const { root, button } = mount();
    const fake = mockAnimate(root);
    button.click();
    expect(root.hidden).toBe(false);
    const animation = fake.last();
    expect(animation.options.direction ?? 'normal').toBe('normal');
    expect(animation.keyframes[0]!.clipPath).toMatch(/^polygon\(/);
    animation.finish();
    expect(animation.cancelled).toBe(true);
  });

  it('rolls up before hiding the shade', () => {
    const { root, button } = mount();
    const fake = mockAnimate(root);
    button.click();
    fake.last().finish();
    button.click();
    const rollUp = fake.last();
    expect(rollUp.options.direction).toBe('reverse');
    expect(root.hidden).toBe(false);
    rollUp.finish();
    expect(root.hidden).toBe(true);
  });

  it('turns round mid-way instead of starting over', () => {
    const { root, button } = mount();
    const fake = mockAnimate(root);
    button.click();
    button.click();
    expect(fake.animations).toHaveLength(1);
    expect(fake.last().reversed).toBe(1);
    button.click();
    expect(fake.animations).toHaveLength(1);
    expect(fake.last().reversed).toBe(2);
    fake.last().finish();
    expect(root.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('does not animate under reduced motion', () => {
    media.setReduce(true);
    const { root, button } = mount();
    const fake = mockAnimate(root);
    button.click();
    button.click();
    expect(fake.animations).toHaveLength(0);
    expect(root.hidden).toBe(true);
  });

  it('snaps closed when the width changes mid-animation', () => {
    const { root, button } = mount();
    const fake = mockAnimate(root);
    button.click();
    media.setNarrow(false);
    expect(fake.last().cancelled).toBe(true);
    expect(root.hidden).toBe(false);
    expect(root.hasAttribute('data-aditus-open')).toBe(false);
  });
});

describe('shade edge', () => {
  it('starts wholly above the shade and ends wholly below it', () => {
    const wave = (t: number) => points(t).slice(2);
    for (const [, y] of wave(0)) expect(y).toBeLessThanOrEqual(0);
    for (const [, y] of wave(1)) expect(y).toBeGreaterThanOrEqual(100);
  });

  it('leads at the button while it falls', () => {
    const wave = points(0.5, 100).slice(2);
    const right = wave.find(([x]) => x === 100)![1];
    const left = wave.find(([x]) => x === 0)![1];
    expect(right).toBeGreaterThan(left);
  });

  it('keeps the same number of points in every frame, so they interpolate', () => {
    const counts = new Set([0, 0.25, 0.5, 0.75, 1].map((t) => points(t).length));
    expect(counts.size).toBe(1);
  });
});

describe('destroy', () => {
  it('removes the button, its listeners and every attribute Aditus added', () => {
    const docRemove = vi.spyOn(document, 'removeEventListener');
    const { root, button, controller } = mount();
    button.click();
    controller.destroy();
    expect(button.isConnected).toBe(false);
    expect(root.hidden).toBe(false);
    expect(root.hasAttribute('id')).toBe(false);
    for (const name of ['data-aditus', 'data-aditus-collapsed', 'data-aditus-open']) {
      expect(root.hasAttribute(name)).toBe(false);
    }
    expect(docRemove).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(docRemove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(media.widthListeners()).toBe(0);
  });

  it('cancels a running animation', () => {
    const { root, button, controller } = mount();
    const fake = mockAnimate(root);
    button.click();
    controller.destroy();
    expect(fake.last().cancelled).toBe(true);
  });

  it('ignores Escape after destroy', () => {
    const { button, controller } = mount();
    controller.destroy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
