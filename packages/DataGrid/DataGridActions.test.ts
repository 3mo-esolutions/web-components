import { html, type LitElement } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { DataGrid } from './index.js'

type Person = { id: number, name: string }

class TestDataGrid extends DataGrid<any> {
	override data: Array<Person> = [{ id: 1, name: 'John' }]
}

customElements.define('test-data-grid-actions', TestDataGrid)

/** The padding of an icon button's native button, also through an element wrapping one, such as the refetch button */
const buttonPadding = (element: Element | null | undefined) => {
	const iconButton = element?.tagName === 'MO-ICON-BUTTON' ? element : element?.shadowRoot?.querySelector('mo-icon-button')
	const button = iconButton?.shadowRoot?.querySelector('md-icon-button')?.shadowRoot?.querySelector('button')
	return button ? getComputedStyle(button).paddingTop : undefined
}

describe('DataGridActions', () => {
	const fixture = new ComponentTestFixture<HTMLDivElement & LitElement>(html`
		<div>
			<test-data-grid-actions>
				<div slot='filter'>Filter</div>
			</test-data-grid-actions>
		</div>
	`)

	const dataGrid = () => fixture.component.querySelector('test-data-grid-actions') as TestDataGrid

	const present = async () => {
		const actions = document.createElement('mo-data-grid-actions')
		actions.dataGrid = dataGrid()
		fixture.component.prepend(actions)
		await actions.updateComplete
		await dataGrid().updateComplete
		return actions
	}

	describe('Presentation', () => {
		it('should render the data grid\'s generated actions', async () => {
			const actions = await present()

			expect(actions.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=filter_list]')?.checkVisibility()).toBe(true)
		})

		it('should register as the data grid\'s actions presenter while connected', async () => {
			const actions = await present()
			expect(dataGrid().actions.value).toBe(actions)

			actions.remove()

			expect(dataGrid().actions.value).toBeUndefined()
		})

		it('should keep the data grid from rendering the actions in its own toolbar', async () => {
			const actions = await present()

			expect(dataGrid().renderRoot.querySelector('#actions')).toBeNull()

			actions.remove()
			await dataGrid().updateComplete

			expect(dataGrid().renderRoot.querySelector<HTMLElement>('#actions mo-icon-button[icon=filter_list]')?.checkVisibility()).toBe(true)
		})

		it('should render the presented icon buttons as dense as the header actions beside them', async () => {
			const actions = await present()
			const filterToggle = actions.renderRoot.querySelector('mo-icon-button[icon=filter_list]')
			await (filterToggle as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete

			expect(buttonPadding(filterToggle)).toBe('4px')
		})
	})

	describe('Interaction', () => {
		it('should operate the data grid and follow its state', async () => {
			const actions = await present()
			const filterToggle = () => actions.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=filter_list]')!

			filterToggle().click()
			await dataGrid().updateComplete
			await actions.updateComplete

			expect(dataGrid().filtersOpen).toBe(true)
			expect(filterToggle().hasAttribute('data-selected')).toBe(true)
		})
	})
})
