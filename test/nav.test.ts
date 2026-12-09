import { afterEach, describe, expect, it } from 'vitest';
import { createNav, isCurrentLink, normalizePath, type NavController, type NavOptions } from '../src/index.js';

const MENU = `
  <nav aria-label="Main">
    <ul>
      <li><a href="/#work">Work</a></li>
      <li><a href="/resume">Resume</a><a class="note" href="/resume.pdf">PDF</a></li>
      <li><a href="https://prmgrammer.com">Writing</a></li>
      <li><a href="/#contact">Contact</a></li>
    </ul>
  </nav>`;

let controllers: NavController[] = [];

function mount(options: NavOptions = {}, html = MENU) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  const controller = createNav(root, { url: 'https://pmcintosh.com/', ...options });
  controllers.push(controller);
  const link = (text: string) => [...root.querySelectorAll('a')].find((a) => a.textContent === text)!;
  const current = () => [...root.querySelectorAll('[aria-current]')].map((a) => a.textContent);
  return { root, controller, link, current };
}

afterEach(() => {
  for (const controller of controllers) controller.destroy();
  controllers = [];
  document.body.replaceChildren();
});

describe('links', () => {
  it('takes the first link in each list item, not extras beside it', () => {
    const { controller } = mount();
    expect(controller.links.map((a) => a.textContent)).toEqual(['Work', 'Resume', 'Writing', 'Contact']);
  });

  it('marks the root while active', () => {
    const { root } = mount();
    expect(root.hasAttribute('data-aditus')).toBe(true);
  });

  it('leaves the markup and its ARIA alone apart from aria-current', () => {
    const { root } = mount({ url: 'https://pmcintosh.com/resume' });
    const nav = root.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Main');
    expect(root.querySelector('[role]')).toBeNull();
    expect(root.querySelectorAll('[aria-current]')).toHaveLength(1);
  });
});

describe('current page', () => {
  it('marks the link to the current page', () => {
    const { link } = mount({ url: 'https://pmcintosh.com/resume' });
    expect(link('Resume').getAttribute('aria-current')).toBe('page');
  });

  it('matches with or without a trailing slash, index.html or a query', () => {
    for (const url of ['/resume/', '/resume/index.html', '/resume?from=home']) {
      document.body.replaceChildren();
      const { current } = mount({ url: `https://pmcintosh.com${url}` });
      expect(current()).toEqual(['Resume']);
    }
  });

  it('never treats an in-page anchor as the current page', () => {
    const { current } = mount({ url: 'https://pmcintosh.com/' });
    expect(current()).toEqual([]);
  });

  it('ignores links to other sites', () => {
    const { current } = mount({ url: 'https://example.com/' }, '<ul><li><a href="https://pmcintosh.com/">Home</a></li></ul>');
    expect(current()).toEqual([]);
  });

  it('leaves a page the markup already marks', () => {
    const html = MENU.replace('href="/#work"', 'href="/#work" aria-current="location"');
    const { current, link } = mount({ url: 'https://pmcintosh.com/resume' }, html);
    expect(current()).toEqual(['Work']);
    expect(link('Work').getAttribute('aria-current')).toBe('location');
  });

  it('can be turned off', () => {
    const { current } = mount({ url: 'https://pmcintosh.com/resume', markCurrent: false });
    expect(current()).toEqual([]);
  });

  it('follows the page URL by default', () => {
    const root = document.createElement('div');
    root.innerHTML = `<ul><li><a href="${location.pathname}">Here</a></li><li><a href="/elsewhere">There</a></li></ul>`;
    document.body.append(root);
    controllers.push(createNav(root));
    expect([...root.querySelectorAll('[aria-current]')].map((a) => a.textContent)).toEqual(['Here']);
  });

  it('moves the mark on update()', () => {
    const html = MENU.replace('href="/#work"', 'href="/work"');
    const { controller, current } = mount({ url: 'https://pmcintosh.com/resume' }, html);
    controller.update('https://pmcintosh.com/work');
    expect(current()).toEqual(['Work']);
    controller.update('https://pmcintosh.com/nowhere');
    expect(current()).toEqual([]);
  });

  it('ignores a URL it cannot parse', () => {
    const { controller, current } = mount({ url: 'https://pmcintosh.com/resume' });
    expect(() => controller.update('not a url')).not.toThrow();
    expect(current()).toEqual([]);
  });
});

describe('destroy', () => {
  it('removes only what Aditus added', () => {
    const { root, controller, current } = mount({ url: 'https://pmcintosh.com/resume' });
    controller.destroy();
    expect(current()).toEqual([]);
    expect(root.hasAttribute('data-aditus')).toBe(false);
  });

  it('keeps a mark from the markup', () => {
    const html = MENU.replace('href="/resume"', 'href="/resume" aria-current="page"');
    const { controller, current } = mount({ url: 'https://pmcintosh.com/resume' }, html);
    controller.destroy();
    expect(current()).toEqual(['Resume']);
  });

  it('is safe to call twice, and update() does nothing afterwards', () => {
    const { controller, current } = mount({ url: 'https://pmcintosh.com/resume' });
    controller.destroy();
    controller.destroy();
    controller.update('https://pmcintosh.com/resume');
    expect(current()).toEqual([]);
  });

  it('replaces an earlier instance on the same element', () => {
    const { root, current } = mount({ url: 'https://pmcintosh.com/resume' });
    controllers.push(createNav(root, { url: 'https://pmcintosh.com/resume' }));
    expect(current()).toEqual(['Resume']);
  });
});

describe('helpers', () => {
  it('normalizes paths', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/index.html')).toBe('/');
    expect(normalizePath('/a/b/')).toBe('/a/b');
    expect(normalizePath('/a/b/index.htm')).toBe('/a/b');
  });

  it('rejects links without an href', () => {
    const a = document.createElement('a');
    expect(isCurrentLink(a, new URL('https://pmcintosh.com/'))).toBe(false);
  });
});
