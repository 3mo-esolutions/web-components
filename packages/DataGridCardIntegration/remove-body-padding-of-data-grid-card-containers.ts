import { DataGrid } from '@3mo/data-grid'
import { addOwnInitializer } from './addOwnInitializer.js'
import { findCardContainer } from './findCardContainer.js'

addOwnInitializer(DataGrid, async instance => {
	// Belt and braces against foreign instances - @see addOwnInitializer for the leak it prevents.
	if (!(instance instanceof DataGrid)) {
		return
	}

	const dataGrid = instance as DataGrid<unknown>
	await dataGrid.updateComplete

	const card = findCardContainer(dataGrid)
	if (!card || getComputedStyle(card).getPropertyValue('--mo-card-body-padding')) {
		return
	}

	// The toolbar and the card's header may only appear in a later render, so this follows both.
	const update = () => {
		const hasTop = !!dataGrid.renderRoot.querySelector('#toolbar:not([data-empty])') && !!card.renderRoot.querySelector('slot[name=header][data-empty]')
		const hasBottom = card['slotController'].getAssignedElements('').length > 1
		const padding = `${hasTop ? 1 : 0}rem 0 ${hasBottom ? 1 : 0}rem`
		if (card.style.getPropertyValue('--mo-card-body-padding') !== padding) {
			card.style.setProperty('--mo-card-body-padding', padding)
		}
	}

	const cardController = { hostUpdated: update }
	const dataGridController = {
		hostUpdated: update,
		hostDisconnected: () => {
			dataGrid.removeController(dataGridController)
			card.removeController(cardController)
		},
	}

	card.addController(cardController)
	dataGrid.addController(dataGridController)
	update()
})
