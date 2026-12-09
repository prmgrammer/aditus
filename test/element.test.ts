import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { defineNav, AditusNav } from '../src/index.js';
import { mockMedia } from './helpers.js';

const here = location.pathname;
const MENU = `<aditus-nav><nav aria-label="Main"><ul>
  <li><a href="${here}">Here</a></li>
  <li><a href="/elsewhere">There</a></li>
</ul></nav></aditus-nav>`;

defineNav();

function render(html = MENU): AditusNav {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.querySelector('aditus-nav')!;
}

const current = (el: Element) => [...el.querySelectorAll('[aria-current]')].map((a) => a.textContent);

afterEach(() => {
  document.body.replaceChildren();
});

describe('registration', () => {
  it('registers <aditus-nav>', () => {
    expect(customElements.get('aditus-nav')).toBe(AditusNav);
    expect(document.createElement('aditus-nav')).toBeInstanceOf(AditusNav);
  });

  it('is safe to call again', () => {
    expect(defineNav()).toBe(AditusNav);
  });

  it('can register under another name too', () => {
    const Other = defineNav({ name: 'site-nav' });
    expect(Other).toBeDefined();
    expect(customElements.get('site-nav')).toBe(Other);
    expect(document.createElement('site-nav')).toBeInstanceOf(AditusNav);
  });
});

describe('<aditus-nav>', () => {
  it('enhances its menu when connected', () => {
    const el = render();
    expect(el.hasAttribute('data-aditus')).toBe(true);
    expect(el.links.map((a) => a.textContent)).toEqual(['Here', 'There']);
    expect(current(el)).toEqual(['Here']);
  });

  it('does nothing until it is connected', () => {
    const el = document.createElement('aditus-nav');
    el.innerHTML = `<ul><li><a href="${here}">Here</a></li></ul>`;
    expect(el.links).toEqual([]);
    expect(current(el)).toEqual([]);
  });

  it('leaves aria-current to the markup with `no-current`', () => {
    const el = render(MENU.replace('<aditus-nav>', '<aditus-nav no-current>'));
    expect(el.options).toEqual({ markCurrent: false });
    expect(current(el)).toEqual([]);
  });

  it('rebuilds when an option attribute changes', () => {
    const el = render();
    el.setAttribute('no-current', '');
    expect(current(el)).toEqual([]);
    el.removeAttribute('no-current');
    expect(current(el)).toEqual(['Here']);
  });

  it('forwards update()', () => {
    const el = render();
    el.update('https://example.com/elsewhere');
    expect(current(el)).toEqual(['There']);
  });

  it('undoes everything when disconnected, and redoes it when reconnected', () => {
    const el = render();
    el.remove();
    expect(el.hasAttribute('data-aditus')).toBe(false);
    expect(current(el)).toEqual([]);
    document.body.append(el);
    expect(current(el)).toEqual(['Here']);
  });
});

describe('<aditus-nav> shade', () => {
  it('maps collapse and label', () => {
    const el = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="760" label="Pages">'));
    expect(el.options).toEqual({ collapse: 760, label: 'Pages' });
  });

  it('takes collapse="auto" and collapse="never", and ignores nonsense', () => {
    const auto = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="auto">'));
    expect(auto.options).toEqual({ collapse: 'auto' });
    document.body.replaceChildren();
    const never = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="never">'));
    expect(never.options).toEqual({ collapse: 'never' });
    document.body.replaceChildren();
    const bad = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="wide" label="  ">'));
    expect(bad.options).toEqual({});
  });

  it('opens and closes through the element', () => {
    mockMedia({ narrow: true, reduce: true });
    const el = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="640">'));
    const button = el.previousElementSibling as HTMLButtonElement;
    expect(button.className).toBe('aditus-button');
    el.open();
    expect(el.expanded).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    el.close(true);
    expect(el.expanded).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('reports its layout', () => {
    const el = render();
    expect(el.layout).toBe('full');
    expect(() => el.refit()).not.toThrow();
  });

  it('removes its button when disconnected', () => {
    mockMedia({ narrow: true, reduce: true });
    const el = render(MENU.replace('<aditus-nav>', '<aditus-nav collapse="640">'));
    el.remove();
    expect(document.querySelector('.aditus-button')).toBeNull();
  });
});

describe('package', () => {
  it('exports the stylesheet', () => {
    // happy-dom replaces the global URL, so work from a file path.
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(pkg.exports['./aditus.css']).toBe('./aditus.css');
    expect(pkg.files).toContain('aditus.css');
    const css = readFileSync(join(root, 'aditus.css'), 'utf8');
    expect(css).toContain('aditus-nav li > a:first-child');
  });
});
