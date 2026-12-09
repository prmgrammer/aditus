# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-08

### Added

- `aditus/aditus.css`: navigation links drawn as pills, styled with `--aditus-*` custom properties. Works without JavaScript, in light and dark themes and in forced-colours mode.
- `createNav(root, options?)`: enhances a menu and marks the link to the current page with `aria-current="page"` when the markup doesn't. Returns a controller with `links`, `update()` and `destroy()`.
- `<aditus-nav>` custom element, registered with `defineNav()`, with `no-current`, `collapse` and `label` attributes.
- Layouts picked by measuring (`collapse: 'auto'`, the default): pills while they fit on one row beside what comes before the menu, then a compact bar of joined, smaller links, then the shade. Extras with a boolean `compact` property, such as a theme toggle, go compact with the bar. `collapse` also takes a breakpoint width or `'never'`.
- A shade for narrow screens: the menu folds behind a menu button and opens as a shade that unrolls from the top of the page with a wavy edge. The shade scrolls with the page, so the button stays in place over it; `--aditus-shade-position: fixed` pins it to the screen instead. Escape, choosing a link, pressing outside or tabbing out closes it (a press during a view transition, which the browser sends to `<html>`, counts by where it lands); focus moves to the first link on open and back to the button on Escape. Instant under reduced motion.
- `open()`, `close()`, `refit()`, `expanded`, `layout`, `collapsed` and `button` on the controller, and `open()`, `close()`, `refit()`, `expanded` and `layout` on the element.

[Unreleased]: https://github.com/prmgrammer/aditus/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/prmgrammer/aditus/releases/tag/v0.1.0
