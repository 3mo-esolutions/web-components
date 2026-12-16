# Data Grid Card Integration

A utility for data grids inside cards that drops the card's side padding, so the grid spans its full width.

[![npm](https://img.shields.io/npm/v/@3mo/data-grid-card-integration?style=flat-square&color=0077c8)](https://www.npmjs.com/package/@3mo/data-grid-card-integration)

## Installation

```sh
npm install @3mo/data-grid-card-integration
```

```ts
import '@3mo/data-grid-card-integration'
```

## Usage

```html
<mo-card heading='People' style='height: 500px'>
	<mo-entity-data-grid style='height: 100%'
		.fetch=${fetch}
		.parameters=${{ count: 50 }}
		.create=${() => { return new Promise(resolve => setTimeout(() => { alert('Create completed'); resolve(undefined) }, 1000)) }}
	>
		${columnsTemplate}
		<mo-field-select label='City' slot='filter'>
			${['Berlin', 'Hamburg', 'München', 'Köln', 'Frankfurt'].map(city => html`<mo-option value=${city}>${city}</mo-option>`)}
		</mo-field-select>
	</mo-entity-data-grid>
</mo-card>
```

## Examples

- [With Collapsible Card](https://3mo-esolutions.github.io/web-components/?path=/story/data-data-grids-data-grid-card-integration--with-collapsible-card) — The card stays the consumer's element, so every card capability keeps working untouched - here mo-collapsible-card, whose collapse toggle composes right next to the presented create button.
- [Without Heading](https://3mo-esolutions.github.io/web-components/?path=/story/data-data-grids-data-grid-card-integration--without-heading) — A card without a header of its own keeps the actions in the grid's toolbar, where they share a row with the toolbar's content instead of adding a header row.
- [With Custom Card Actions](https://3mo-esolutions.github.io/web-components/?path=/story/data-data-grids-data-grid-card-integration--with-custom-card-actions) — Custom header actions are slotted into the card's "action" slot directly - the card is right there in the consumer's markup, so no tunneling through the grid is needed.

## Links

- [Source](https://github.com/3mo-esolutions/web-components/tree/main/packages/DataGridCardIntegration)

## License

MIT © 3MO GmbH
