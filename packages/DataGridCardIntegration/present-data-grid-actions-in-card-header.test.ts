import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type Card } from '@3mo/card'
import { type EntityDataGrid } from '@3mo/entity-data-grid'
import { type DataGrid } from '@3mo/data-grid'
import './index.js'
import '../EntityDataGrid/index.js'
import '../CollapsibleCard/index.js'
import '../IconButton/index.js'

type Person = { id: number, name: string }

/** The padding of an icon button's native button, also through an element wrapping one, such as the refetch button */
const buttonPadding = (element: Element | null | undefined) => {
	const iconButton = element?.tagName === 'MO-ICON-BUTTON' ? element : element?.shadowRoot?.querySelector('mo-icon-button')
	const button = iconButton?.shadowRoot?.querySelector('md-icon-button')?.shadowRoot?.querySelector('button')
	return button ? getComputedStyle(button).paddingTop : undefined
}

describe('present-data-grid-actions-in-card-header', () => {
	const entityDataGridTemplate = html`
		<mo-entity-data-grid
			.fetch=${() => Promise.resolve([{ id: 1, name: 'John' }] as Array<Person>)}
			.create=${() => Promise.resolve()}
		></mo-entity-data-grid>
	`

	const actionsOf = (card: Card) => card.renderRoot.querySelector('mo-data-grid-actions') ?? undefined
	const presented = (card: Card, selector: string) => actionsOf(card)?.renderRoot.querySelector<HTMLElement>(selector) ?? undefined

	const settled = async (card: Card) => {
		for (let i = 0; i < 20 && !presented(card, 'mo-icon-button[icon=add]'); ++i) {
			await new Promise(r => setTimeout(r, 0))
		}
		await card.updateComplete
		await actionsOf(card)?.updateComplete
	}

	const dataGridOf = (card: Card) => card.querySelector('mo-entity-data-grid') as EntityDataGrid<Person>

	describe('a data grid as the card\'s only child', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card heading='People'>${entityDataGridTemplate}</mo-card>`)

		it('should present the generated create button in the card header', async () => {
			await settled(fixture.component)

			expect(!!dataGridOf(fixture.component).actions.value).toBe(true)
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})

		it('should not render the actions in the data grid itself anymore', async () => {
			await settled(fixture.component)

			const dataGrid = dataGridOf(fixture.component)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')).toBeNull()
			expect(dataGrid.renderRoot.querySelector('#actions')).toBeNull()
			expect(dataGrid.renderRoot.querySelector('#toolbar')).toBeNull()
		})

		it('should keep the create action functional', async () => {
			await settled(fixture.component)
			const dataGrid = dataGridOf(fixture.component)
			const spy = vi.spyOn(dataGrid, 'createAndRefetch').mockResolvedValue(undefined)

			presented(fixture.component, 'mo-icon-button[icon=add]')?.click()

			expect(spy).toHaveBeenCalled()
		})

		// Regression: the header grows its direct "mo-flex" children, which took half the header from the heading.
		it('should render the presented icon buttons dense, like the card\'s own header actions', async () => {
			await settled(fixture.component)

			expect(buttonPadding(presented(fixture.component, 'mo-icon-button[icon=add]'))).toBe('4px')
			expect(buttonPadding(presented(fixture.component, 'mo-fetchable-data-grid-refetch-icon-button'))).toBe('4px')
		})

		it('should leave the free header space to the heading', async () => {
			await settled(fixture.component)

			expect(getComputedStyle(actionsOf(fixture.component)!).flexGrow).toBe('0')
		})
	})

	describe('a card without a heading', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card>${entityDataGridTemplate}</mo-card>`)

		const gridSettled = async () => {
			for (let i = 0; i < 20 && !dataGridOf(fixture.component).renderRoot.querySelector('mo-icon-button[icon=add]'); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}
		}

		// Regression: revealing the empty header for the actions added a row above a toolbar that had room for them.
		it('should keep the actions in the data grid\'s toolbar', async () => {
			await gridSettled()

			const dataGrid = dataGridOf(fixture.component)
			expect(!!dataGrid.actions.value).toBe(false)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
			expect((fixture.component.renderRoot.querySelector('slot[name=header]') as HTMLElement).checkVisibility()).toBe(false)
		})

		it('should present the actions once the card gains a heading, and take them back once it loses it', async () => {
			await gridSettled()
			const dataGrid = dataGridOf(fixture.component)

			fixture.component.heading = 'People'
			await settled(fixture.component)

			expect(!!dataGrid.actions.value).toBe(true)
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)

			fixture.component.heading = ''
			await fixture.component.updateComplete
			await dataGrid.updateComplete
			await fixture.component.updateComplete

			expect(!!dataGrid.actions.value).toBe(false)
			expect(actionsOf(fixture.component)).toBeUndefined()
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a collapsible card', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-collapsible-card heading='People'>${entityDataGridTemplate}</mo-collapsible-card>`)

		it('should present the actions alongside the card\'s own collapse toggle', async () => {
			await settled(fixture.component)

			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
			expect(fixture.component.renderRoot.querySelector('mo-expand-collapse-icon-button')?.checkVisibility()).toBe(true)
		})

		it('should keep the collapse toggle at the card\'s edge, after the presented actions', async () => {
			await settled(fixture.component)

			const toggle = fixture.component.renderRoot.querySelector('mo-expand-collapse-icon-button')!
			expect(actionsOf(fixture.component)!.getBoundingClientRect().right).toBeLessThanOrEqual(toggle.getBoundingClientRect().left)
		})

		it('should keep presenting the actions while the card collapses and expands', async () => {
			await settled(fixture.component)
			const actions = actionsOf(fixture.component)

			fixture.component.setAttribute('collapsed', '')
			await fixture.component.updateComplete
			fixture.component.removeAttribute('collapsed')
			await fixture.component.updateComplete

			expect(actionsOf(fixture.component)).toBe(actions)
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a card re-rendering its header', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card heading='People'>${entityDataGridTemplate}</mo-card>`)

		// The presented actions live in the card's shadow root, which the card's own renders must leave alone.
		it('should keep the presented actions in place', async () => {
			await settled(fixture.component)
			const actions = actionsOf(fixture.component)

			fixture.component.heading = 'Persons'
			fixture.component.subHeading = 'All of them'
			await fixture.component.updateComplete

			expect(actionsOf(fixture.component)).toBe(actions)
			expect(actions?.nextElementSibling).toBe(fixture.component.renderRoot.querySelector('slot[name=action]'))
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a card with a slotted header', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<div slot='header'>Custom header</div>
				${entityDataGridTemplate}
			</mo-card>
		`)

		// The default header, and with it the "action" slot, is not rendered then.
		it('should keep the actions in the data grid\'s toolbar', async () => {
			const dataGrid = dataGridOf(fixture.component)
			for (let i = 0; i < 20 && !dataGrid.renderRoot.querySelector('mo-icon-button[icon=add]'); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}
			await fixture.component.updateComplete

			expect(!!dataGrid.actions.value).toBe(false)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a data grid gaining a slotted primary action later', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card heading='People'>${entityDataGridTemplate}</mo-card>`)

		it('should take the actions back into its toolbar', async () => {
			await settled(fixture.component)
			const dataGrid = dataGridOf(fixture.component)

			const slotted = document.createElement('button')
			slotted.slot = 'primary-action'
			dataGrid.appendChild(slotted)
			for (let i = 0; i < 20 && actionsOf(fixture.component); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}
			await dataGrid.updateComplete

			expect(!!dataGrid.actions.value).toBe(false)
			expect(actionsOf(fixture.component)).toBeUndefined()
			expect(slotted.checkVisibility()).toBe(true)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a card with actions of its own', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-icon-button slot='action' icon='upload'></mo-icon-button>
				${entityDataGridTemplate}
			</mo-card>
		`)

		it('should present the data grid\'s actions beside them', async () => {
			await settled(fixture.component)

			const slottedAction = fixture.component.querySelector('mo-icon-button')
			expect(slottedAction?.assignedSlot?.name).toBe('action')
			expect(slottedAction?.checkVisibility()).toBe(true)
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})

		it('should keep the card\'s own actions next to the card\'s edge, after the presented ones', async () => {
			await settled(fixture.component)

			const slottedAction = fixture.component.querySelector('mo-icon-button[slot=action]')!
			expect(actionsOf(fixture.component)!.getBoundingClientRect().right).toBeLessThanOrEqual(slottedAction.getBoundingClientRect().left)
		})
	})

	describe('a data grid with filters but no toolbar content', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-entity-data-grid
					.fetch=${() => Promise.resolve([{ id: 1, name: 'John' }] as Array<Person>)}
					.create=${() => Promise.resolve()}
				>
					<div slot='filter'>Filter</div>
				</mo-entity-data-grid>
			</mo-card>
		`)

		// Regression: the toolbar slot reserved its row height even though the presented
		// actions no longer occupied it, leaving an empty band below the card header.
		it('should not leave an empty toolbar band behind', async () => {
			await settled(fixture.component)
			const dataGrid = dataGridOf(fixture.component)

			const toolbarSlot = dataGrid.renderRoot.querySelector<HTMLSlotElement>('slot[name=toolbar]')
			expect(toolbarSlot?.checkVisibility()).toBe(false)
			expect(dataGrid.renderRoot.querySelector('#toolbar')!.clientHeight).toBe(0)
		})

		it('should operate the filters from the presented toggle', async () => {
			await settled(fixture.component)
			const dataGrid = dataGridOf(fixture.component)
			const filterToggle = presented(fixture.component, 'mo-icon-button[icon=filter_list]')

			expect(dataGrid.renderRoot.querySelector('slot[name=filter]')?.hasAttribute('data-collapsed')).toBe(true)

			filterToggle!.click()
			await dataGrid.updateComplete

			expect(dataGrid.filtersOpen).toBe(true)
			expect(dataGrid.renderRoot.querySelector('slot[name=filter]')?.hasAttribute('data-collapsed')).toBe(false)
		})
	})

	describe('a fetchable data grid without toolbar content or a create action', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-fetchable-data-grid .fetch=${() => Promise.resolve([{ id: 1, name: 'John' }])}></mo-fetchable-data-grid>
			</mo-card>
		`)

		// Regression: the refetch button, hidden along with the empty toolbar before, appeared in the header.
		it('should not present actions the data grid does not show either', async () => {
			await new Promise(r => setTimeout(r, 0))
			await fixture.component.updateComplete

			expect(!!(fixture.component.querySelector('mo-fetchable-data-grid') as DataGrid<unknown>).actions.value).toBe(false)
			expect(actionsOf(fixture.component)).toBeUndefined()
		})
	})

	describe('a data grid with toolbar content', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-entity-data-grid
					.fetch=${() => Promise.resolve([{ id: 1, name: 'John' }] as Array<Person>)}
					.create=${() => Promise.resolve()}
				>
					<input slot='toolbar' placeholder='Search'>
				</mo-entity-data-grid>
			</mo-card>
		`)

		// The toolbar's row stays anyway, and the actions belong beside its content.
		it('should keep the actions beside the toolbar\'s content', async () => {
			const dataGrid = dataGridOf(fixture.component)
			for (let i = 0; i < 20 && !dataGrid.renderRoot.querySelector('mo-icon-button[icon=add]'); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}
			await fixture.component.updateComplete

			expect(!!dataGrid.actions.value).toBe(false)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('#actions mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
			expect(actionsOf(fixture.component)).toBeUndefined()
		})
	})

	describe('a data grid with slotted toolbar actions', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-entity-data-grid
					.fetch=${() => Promise.resolve([{ id: 1, name: 'John' }] as Array<Person>)}
					.create=${() => Promise.resolve()}
				>
					<mo-icon-button slot='toolbar-action' icon='upload'></mo-icon-button>
				</mo-entity-data-grid>
			</mo-card>
		`)

		// Regression: slotted actions cannot travel into the card and vanished while the generated ones were presented.
		it('should keep all actions in the data grid\'s toolbar', async () => {
			const dataGrid = dataGridOf(fixture.component)
			for (let i = 0; i < 20 && !dataGrid.renderRoot.querySelector('mo-icon-button[icon=add]'); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}

			expect(!!dataGrid.actions.value).toBe(false)
			expect(dataGrid.querySelector<HTMLElement>('[slot=toolbar-action]')?.checkVisibility()).toBe(true)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a data grid gaining its create action later', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-entity-data-grid .fetch=${() => Promise.resolve([{ id: 1, name: 'John' }] as Array<Person>)}></mo-entity-data-grid>
			</mo-card>
		`)

		it('should present the actions once there are some', async () => {
			await new Promise(r => setTimeout(r, 0))
			const dataGrid = dataGridOf(fixture.component)
			expect(!!dataGrid.actions.value).toBe(false)

			dataGrid.create = () => Promise.resolve()
			await settled(fixture.component)

			expect(!!dataGrid.actions.value).toBe(true)
			expect(presented(fixture.component, 'mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
		})
	})

	describe('a data grid nested deeper inside the card', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card heading='People'>
				<div>${entityDataGridTemplate}</div>
			</mo-card>`)

		it('should keep the actions in the data grid\'s own toolbar', async () => {
			const dataGrid = fixture.component.querySelector('mo-entity-data-grid') as EntityDataGrid<Person>
			for (let i = 0; i < 20 && !dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]'); ++i) {
				await new Promise(r => setTimeout(r, 0))
			}

			expect(!!dataGrid.actions.value).toBe(false)
			expect(dataGrid.renderRoot.querySelector<HTMLElement>('mo-icon-button[icon=add]')?.checkVisibility()).toBe(true)
			expect(actionsOf(fixture.component)).toBeUndefined()
		})
	})

	describe('multiple data grids inside the card', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				${entityDataGridTemplate}
				${entityDataGridTemplate}
			</mo-card>
		`)

		it('should not present any, as the actions would be ambiguous', async () => {
			await new Promise(r => setTimeout(r, 0))
			await new Promise(r => setTimeout(r, 0))
			await fixture.component.updateComplete

			expect([...fixture.component.querySelectorAll('mo-entity-data-grid')].every(g => !!(g as EntityDataGrid<Person>).actions.value === false)).toBe(true)
			expect(actionsOf(fixture.component)).toBeUndefined()
		})
	})

	describe('a disconnecting data grid', () => {
		const fixture = new ComponentTestFixture<Card>(html`<mo-card heading='People'>${entityDataGridTemplate}</mo-card>`)

		it('should withdraw the presented actions', async () => {
			await settled(fixture.component)
			const dataGrid = dataGridOf(fixture.component)

			dataGrid.remove()
			await fixture.component.updateComplete

			expect(!!dataGrid.actions.value).toBe(false)
			expect(actionsOf(fixture.component)).toBeUndefined()
		})
	})
})
