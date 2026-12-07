# Content Visibility

A Lit controller for letting the browser skip rendering items away from the viewport, built on CSS content-visibility.

[![npm](https://img.shields.io/npm/v/@3mo/content-visibility?style=flat-square&color=0077c8)](https://www.npmjs.com/package/@3mo/content-visibility) [![Documentation](https://img.shields.io/badge/docs-storybook-ff4785?style=flat-square&logo=storybook&logoColor=white)](https://3mo-esolutions.github.io/web-components/?path=/docs/utilities-content-visibility--overview)

## Installation

```sh
npm install @3mo/content-visibility
```

```ts
import { ContentVisibilityController } from '@3mo/content-visibility'
```

## Examples

- [Long List](https://3mo-esolutions.github.io/web-components/?path=/story/utilities-content-visibility--long-list) — Three thousand items, all of them in the DOM.
- [Heavy Items](https://3mo-esolutions.github.io/web-components/?path=/story/utilities-content-visibility--heavy-items) — The same list with a dozen more elements per item.
- [Varying Sizes](https://3mo-esolutions.github.io/web-components/?path=/story/utilities-content-visibility--varying-sizes) — Items between 48 and 560 pixels tall, so no single estimate can be right.
- [Horizontal Strip](https://3mo-esolutions.github.io/web-components/?path=/story/utilities-content-visibility--horizontal-strip) — Three thousand cards scrolled sideways.
- [Gallery](https://3mo-esolutions.github.io/web-components/?path=/story/utilities-content-visibility--gallery) — Wrapping cards, content-sized in both axes, so both estimates are given.

## API

### Exports

| Name | Kind | Description |
| --- | --- | --- |
| `ContentVisibilityController` | class | Lets the engine skip style, layout and paint of the items away from the viewport, while every item stays in the DOM and keeps its place. |

## Links

- [Documentation](https://3mo-esolutions.github.io/web-components/?path=/docs/utilities-content-visibility--overview)
- [Changelog](https://3mo-esolutions.github.io/web-components/?path=/docs/utilities-content-visibility--overview)
- [Source](https://github.com/3mo-esolutions/web-components/tree/main/packages/ContentVisibility)

## License

MIT © 3MO GmbH
