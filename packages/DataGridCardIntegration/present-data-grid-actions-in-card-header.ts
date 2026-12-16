import { DataGrid } from '@3mo/data-grid'
import { Card } from '@3mo/card'
import { addOwnInitializer } from './addOwnInitializer.js'

/** A card without a header of its own, or with a header slotted in, keeps the actions in the data grid's toolbar */
const showsDefaultHeader = (card: Card) => {
	const header = card.renderRoot.querySelector<HTMLSlotElement>('slot[name=header]')
	return !!header && !header.hasAttribute('data-empty') && header.assignedNodes().length === 0
}

addOwnInitializer(DataGrid, async instance => {
	// Belt and braces against foreign instances - @see addOwnInitializer for the leak it prevents.
	if (!(instance instanceof DataGrid)) {
		return
	}

	const dataGrid = instance as DataGrid<unknown>
	await dataGrid.updateComplete

	const card = dataGrid.parentElement

	// The grid only presents its actions when it unambiguously represents the card's content:
	// it is the card's own child and the only data grid therein.
	if (!(card instanceof Card) || [...card.children].filter(child => child instanceof DataGrid).length !== 1) {
		return
	}

	await card.updateComplete

	const actions = document.createElement('mo-data-grid-actions')
	actions.dataGrid = dataGrid

	// In front of the "action" slot, so that the card's own actions, e.g. a collapse toggle, stay at its edge
	const update = () => {
		const actionSlot = card.renderRoot.querySelector('slot[name=action]')
		if (actionSlot && dataGrid.hasPresentableActions && showsDefaultHeader(card)) {
			if (actions.nextElementSibling !== actionSlot) {
				actionSlot.before(actions)
			}
		} else {
			actions.remove()
		}
	}

	const cardController = { hostUpdated: update }
	const dataGridController = {
		hostUpdated: update,
		hostDisconnected: () => {
			dataGrid.removeController(dataGridController)
			card.removeController(cardController)
			actions.remove()
		},
	}

	card.addController(cardController)
	dataGrid.addController(dataGridController)
	update()
})
