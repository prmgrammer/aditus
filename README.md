# Aditus

Accessible site navigation. Your links stay plain HTML, drawn as pills that work with or without JavaScript. As space runs out, a small custom element first draws them as a compact bar, then folds them behind a menu button, and they open in a shade that unrolls from the top of the page with a wavy edge.

**Live demo:** [pmcintosh.com](https://pmcintosh.com), in the header. Narrow the window to see the compact bar, then the shade.

- Pills from a stylesheet, so the menu looks right before the script runs and with JavaScript off.
- Measures instead of guessing a breakpoint: pills while they fit on one row beside your logo, a compact bar when they don't, and the shade only when that doesn't fit either.
- A shade on phones: a real button with `aria-expanded`, Escape to close, focus that goes where you expect, and no animation under reduced motion.
- Marks the link to the current page with `aria-current="page"` when your markup doesn't.
- Room for extras beside a link, such as a note or a download, without them turning into pills, and for other controls, such as a theme switch, that travel into the shade with the links.
- Styled with CSS custom properties. Defaults use system colours, so it works unstyled in light and dark themes, and in forced-colours mode.
- Zero dependencies, ESM, typed, and each part is its own export.

## Install

```sh
npm install aditus
```

## Usage

Wrap a list of links in `<aditus-nav>`. The first link in each list item is a nav link; anything after it in the item is left alone. Anything else in the element, such as a theme switch, sits after the links and goes into the shade with them.

```html
<aditus-nav>
  <nav aria-label="Main">
    <ul>
      <li><a href="/">Home</a></li>
      <li>
        <a href="/resume">Resume</a>
        <a class="note" href="/resume.pdf">PDF</a>
      </li>
      <li><a href="/contact">Contact</a></li>
    </ul>
  </nav>
  <theme-switch></theme-switch>
</aditus-nav>
```

Load the stylesheet, and register the element:

```js
import 'aditus/aditus.css';
import { defineNav } from 'aditus/element';

defineNav();
```

In Astro, import both in the layout: the stylesheet in the frontmatter, and `defineNav()` in a `<script>`.

Aditus adds a menu button just before the element and picks a layout by measuring. While the pills fit on one row, on the same line as whatever comes before the element (such as your logo), it shows them. When they would wrap, it joins them into a compact bar: one rounded track of shorter links. Extras that can go compact themselves, meaning any element in `<aditus-nav>` with a boolean `compact` property such as [torreo](https://github.com/prmgrammer/torreo)'s theme toggle, go compact with the bar and back with the pills, and are measured that way. Aditus puts back their own setting when it is destroyed. When that would wrap too, it hides the element until the button opens it as a shade across the top of the page. It measures again when the space around the menu changes, when the menu's own pieces change size, and when web fonts load. With `collapse="760"` it uses a breakpoint instead, with no compact step, and `collapse="never"` keeps the pills.

The layouts it tries are drawn and measured within one task, so the page never shows the ones that don't fit. For the measuring to work, the element's parent should let it wrap below the logo (for example a `flex-wrap: wrap` header) rather than squeeze it. The shade is part of the page rather than fixed to the screen, so it scrolls with your header and the button never moves: it stays above the shade and closes it too. Give the shade enough top padding (`--aditus-shade-padding`) to clear your header, and give anything else in the header that should show over the shade, such as your logo, a `z-index` above `--aditus-shade-z`.

The shade is positioned against the page itself, so keep `aditus-nav`'s ancestors unpositioned (or position the one the shade should cover). To fix it to the screen instead, set `--aditus-shade-position: fixed` and `--aditus-shade-max-height: 100dvh`. Without JavaScript nothing collapses: the pills wrap onto more lines instead.

If your markup already sets `aria-current` on a link, Aditus leaves it alone. Otherwise it marks the link whose address matches the page, ignoring a trailing slash, `index.html` and the query. Links with a `#` fragment never count as the current page, so `/#about` is not the home page.

To work without the element, call the core function on any element that holds the list:

```js
import { createNav } from 'aditus/nav';

const nav = createNav(document.querySelector('.site-nav'));
```

## API

### `aditus/nav`

| Export | Description |
| --- | --- |
| `createNav(root, options?)` | Enhances the menu inside `root` and returns a controller. While active, `root` carries a `data-aditus` attribute, plus `data-aditus-compact` while drawn as the compact bar, `data-aditus-collapsed` while collapsed and `data-aditus-open` while the shade is open. `root` needs a parent, for the menu button. |
| `controller.links` | The nav's own links: the first link in each list item. |
| `controller.button` | The menu button Aditus added, or `null` if the menu never collapses. |
| `controller.layout` | The layout right now: `'full'`, `'compact'` or `'collapsed'`. |
| `controller.collapsed` | Whether the menu is collapsed behind its button right now. |
| `controller.expanded` | Whether the shade is open or opening. |
| `controller.open()` | Opens the shade (when collapsed) and moves focus to the first link. |
| `controller.close(returnFocus?)` | Closes the shade. With `returnFocus`, moves focus back to the menu button. |
| `controller.update(url?)` | Matches the links against the page URL again (or against `url`), for sites that change page without a full load. |
| `controller.refit()` | Measures again and picks the layout that fits, for changes Aditus can't see, such as new content. |
| `controller.destroy()` | Undoes everything Aditus added. The markup is left as it was served. |
| `normalizePath(path)` | The path without `index.html` or a trailing slash. |
| `isCurrentLink(link, url)` | Whether `link` leads to the page at `url` (a `URL`). |
| `shadeEdge(t, origin)` | The shade's clip-path at progress `t` (0 to 1), for a button `origin` percent across. |

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `markCurrent` | `boolean` | `true` | Mark the link to the current page with `aria-current="page"`, unless the markup already marks one. |
| `url` | `string` | `location.href` | The page URL to match links against. |
| `collapse` | `'auto' \| 'never' \| number` | `'auto'` | `'auto'` measures: pills, then the compact bar, then the menu button. A number collapses below that viewport width in CSS pixels, with no compact step. `'never'` always shows the pills. |
| `label` | `string` | `'Menu'` | Text of the menu button. |

### `aditus/element`

| Export | Description |
| --- | --- |
| `defineNav({ name?, registry? })` | Registers the element (as `<aditus-nav>` unless `name` is given) and returns its class. Safe to call more than once. |
| `AditusNav` | The element class. It builds the nav when connected, undoes it when disconnected, and rebuilds when an attribute changes. |

| Attribute | Option | Description |
| --- | --- | --- |
| `no-current` | `markCurrent: false` | Leave `aria-current` to the markup. |
| `collapse` | `collapse` | `auto`, `never`, or a width in CSS pixels. |
| `label` | `label` | Text of the menu button. |

| Member | Description |
| --- | --- |
| `links` | The nav's own links, once connected. |
| `expanded` | Whether the shade is open. |
| `layout` | `'full'`, `'compact'` or `'collapsed'`. |
| `refit()` | Measures again and picks the layout that fits. |
| `open()`, `close(returnFocus?)` | Open or close the shade. |
| `update(url?)` | Matches the links against the page URL again. |

Everything is also exported from `aditus`.

## Styling

`aditus/aditus.css` lays the links out in a wrapping row and draws each as a pill at least 40px tall, styles the menu button, and lays out the shade. Set these custom properties on an ancestor of both `aditus-nav` and its button, such as your header:

| Property | Default | Use |
| --- | --- | --- |
| `--aditus-gap` | `6px` | Space between pills |
| `--aditus-height` | `40px` | Minimum pill height |
| `--aditus-padding` | `0 1em` | Pill padding |
| `--aditus-radius` | `999px` | Pill corners |
| `--aditus-border-width` | `1px` | Pill border |
| `--aditus-border-color` | `transparent` | Pill border |
| `--aditus-background` | `transparent` | Pill fill |
| `--aditus-shadow` | `none` | Pill shadow |
| `--aditus-color` | `inherit` | Link text |
| `--aditus-font-weight` | `inherit` | Link text |
| `--aditus-hover-border-color` | `currentColor` at 45% | Border on hover |
| `--aditus-hover-background` | `currentColor` at 8% | Fill on hover |
| `--aditus-hover-shadow` | `none` | Shadow on hover, such as a glow |
| `--aditus-hover-color` | `--aditus-color` | Text on hover |
| `--aditus-current-border-color` | `transparent` | Border of the current page's pill |
| `--aditus-current-background` | `CanvasText` | Fill of the current page's pill |
| `--aditus-current-shadow` | `none` | Shadow of the current page's pill |
| `--aditus-current-color` | `Canvas` | Text of the current page's pill |
| `--aditus-current-font-weight` | `--aditus-font-weight` | Text of the current page's pill |
| `--aditus-focus-color` | `currentColor` | Keyboard focus ring |
| `--aditus-focus-width` | `2px` | Keyboard focus ring |
| `--aditus-focus-offset` | `2px` | Keyboard focus ring |
| `--aditus-extras-gap` | `12px 24px` | Space between the links and other content in the element |
| `--aditus-compact-height` | `32px` | Minimum link height in the compact bar |
| `--aditus-compact-padding` | `0 0.75em` | Link padding in the compact bar |
| `--aditus-compact-font-size` | `0.9em` | Link text in the compact bar |
| `--aditus-compact-gap` | `2px` | Space between links in the compact bar |
| `--aditus-compact-inset` | `3px` | Space between the bar's edge and its links |
| `--aditus-compact-border-color` | `currentColor` at 35% | The bar's border |
| `--aditus-compact-background` | `transparent` | The bar's fill |
| `--aditus-compact-shadow` | `none` | The bar's shadow |
| `--aditus-compact-current-shadow` | `--aditus-current-shadow` | Shadow of the current page's link in the bar |
| `--aditus-compact-extras-gap` | `8px 12px` | Space between the bar and other content in the element |
| `--aditus-button-padding` | `0 1em` | Menu button padding |
| `--aditus-button-border-color` | `currentColor` at 45% | Menu button border |
| `--aditus-button-background` | `transparent` | Menu button fill |
| `--aditus-button-shadow` | `none` | Menu button shadow |
| `--aditus-button-color` | `--aditus-color` | Menu button text and icon |
| `--aditus-button-open-border-color` | the button border | Menu button border while open |
| `--aditus-button-open-shadow` | the button shadow | Menu button shadow while open |
| `--aditus-shade-position` | `absolute` | `absolute` scrolls with the page; `fixed` pins the shade to the screen |
| `--aditus-shade-max-height` | `none` | Cap on the shade's height (it scrolls past it); use `100dvh` with `fixed` |
| `--aditus-shade-z` | `100` | Shade stacking order (the button sits one above) |
| `--aditus-shade-padding` | `76px 20px 28px` | Shade padding; the top clears your header |
| `--aditus-shade-gap` | `20px` | Space between the links and other content in the shade |
| `--aditus-shade-height` | `48px` | Minimum pill height in the shade |
| `--aditus-shade-background` | `Canvas` | Shade fill |
| `--aditus-shade-shadow` | a soft drop shadow | Shade shadow |
| `--aditus-shade-color` | `inherit` | Shade text |

Each list item is `position: relative`, so an extra in it can be positioned against its pill, for example as a tooltip-style note.

## Accessibility

- **Plain markup.** The links stay ordinary links in a `<nav>` list, so screen readers announce the landmark and the number of items. Aditus adds no roles.
- **Current page.** The current page's link carries `aria-current="page"`, and its pill is filled, so the state is never shown by colour alone.
- **Keyboard.** Every pill and the menu button show a focus ring for keyboard focus.
- **Menu button.** A real `<button>` with `aria-expanded` and `aria-controls`, named by its visible label; its icon is `aria-hidden`.
- **Shade.** Opening moves focus to the first link. Escape closes it and returns focus to the button. Choosing a link, pressing outside, or tabbing out of the shade closes it. During a view transition (such as a theme switch started from the shade) the browser sends every press to `<html>`, so Aditus goes by where those presses land. While closed it is `hidden`, so its links are out of the tab order.
- **Motion.** The shade's unroll animates only its clip-path. With `prefers-reduced-motion: reduce` it opens and closes at once.
- **Target size.** Pills are at least 40px tall, and 32px in the compact bar, above the 24px WCAG 2.5.8 asks for.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, the hover and icon transitions are off too.
- **Forced colours.** In Windows high-contrast mode the pills use system colours, and the current page uses the selected-item colours.
- **No JavaScript.** The menu still works: nothing collapses, and the pills wrap. Only the compact bar, the shade and the automatic `aria-current` need the script.

## License

[MIT](LICENSE)
