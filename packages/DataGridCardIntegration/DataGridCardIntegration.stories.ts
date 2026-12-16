import type { Meta, StoryObj } from '@storybook/web-components-vite'
import { html } from '@a11d/lit'
import './index.js'
import '../EntityDataGrid/index.js'
import '../CollapsibleCard/index.js'
import '../IconButton/index.js'

export default {
	title: 'Data / Data Grids / Data Grid Card Integration',
} as Meta

type Person = { id: number, name: string, age: number, city: string }

const generatePeople = (count: number) => {
	const cities = ['Berlin', 'Hamburg', 'München', 'Köln', 'Frankfurt']
	const names = ['Max', 'Moritz', 'Mia', 'Maja', 'Mika']
	return new Array(count).fill(0).map((_, i) => ({
		id: i + 1,
		name: names[Math.floor(Math.random() * names.length)]!,
		age: Math.floor(Math.random() * 80),
		city: cities[Math.floor(Math.random() * cities.length)]!,
	} satisfies Person))
}

const fetch = async (parameters: { count: number }) => {
	await new Promise(resolve => setTimeout(resolve, 500))
	return generatePeople(parameters.count)
}

const columnsTemplate = html`
	<mo-data-grid-column-number hidden nonEditable heading='ID' dataSelector='id'></mo-data-grid-column-number>
	<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
	<mo-data-grid-column-number heading='Age' dataSelector='age'></mo-data-grid-column-number>
	<mo-data-grid-column-text heading='City' dataSelector='city'></mo-data-grid-column-text>
`

export const ActionDelegation: StoryObj = {
	parameters: {
		docs: {
			description: {
				story: 'A data grid placed inside a card automatically presents its generated actions - here EntityDataGrid\'s create button, FetchableDataGrid\'s refetch button and the filter toggle - into the card\'s header. The templates keep their grid context, so no re-wiring is required; the markup below contains no glue code at all.',
			},
		},
	},
	render: () => html`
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
	`,
}

export const WithCollapsibleCard: StoryObj = {
	parameters: {
		docs: {
			description: {
				story: 'The card stays the consumer\'s element, so every card capability keeps working untouched - here mo-collapsible-card, whose collapse toggle composes right next to the presented create button.',
			},
		},
	},
	render: () => html`
		<mo-collapsible-card heading='People' style='height: 400px'>
			<mo-entity-data-grid style='height: 100%'
				.fetch=${fetch}
				.parameters=${{ count: 10 }}
				.create=${() => alert('Create')}
			>
				${columnsTemplate}
			</mo-entity-data-grid>
		</mo-collapsible-card>
	`,
}

export const WithoutHeading: StoryObj = {
	parameters: {
		docs: {
			description: {
				story: 'A card without a header of its own keeps the actions in the grid\'s toolbar, where they share a row with the toolbar\'s content instead of adding a header row.',
			},
		},
	},
	render: () => html`
		<mo-card style='height: 400px'>
			<mo-entity-data-grid style='height: 100%'
				.fetch=${fetch}
				.parameters=${{ count: 20 }}
				.create=${() => alert('Create')}
			>
				${columnsTemplate}
			</mo-entity-data-grid>
		</mo-card>
	`,
}

export const WithCustomCardActions: StoryObj = {
	parameters: {
		docs: {
			description: {
				story: 'Custom header actions are slotted into the card\'s "action" slot directly - the card is right there in the consumer\'s markup, so no tunneling through the grid is needed. They render alongside the presented generated actions.',
			},
		},
	},
	render: () => html`
		<mo-card heading='People' style='height: 500px'>
			<mo-icon-button slot='action' dense icon='upload' @click=${() => alert('Import')}></mo-icon-button>
			<mo-entity-data-grid style='height: 100%'
				.fetch=${fetch}
				.parameters=${{ count: 50 }}
				.create=${() => alert('Create')}
			>
				${columnsTemplate}
			</mo-entity-data-grid>
		</mo-card>
	`,
}
