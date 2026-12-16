import { Component, component, html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type Card } from '@3mo/card'
import './index.js'
import '../DataGrid/index.js'
import '../CollapsibleCard/index.js'

/**
 * Characterizes the body padding removal of data grid card containers, so that
 * refactorings of the card container detection are provably behavior-preserving.
 */
describe('remove-body-padding-of-data-grid-card-containers', () => {
	const paddingOf = (card: Card) => card.style.getPropertyValue('--mo-card-body-padding')

	// The padding is applied once the data grid has updated, which the fixture does not await.
	const settledPaddingOf = async (card: Card) => {
		for (let i = 0; i < 20 && !paddingOf(card); ++i) {
			await new Promise(r => setTimeout(r, 0))
		}
		return paddingOf(card)
	}

	/** Reconstructs the composition of pages rendering both the card and the data grid in their shadow root e.g. "eb-picklists". */
	@component('test-card-with-data-grid')
	class TestCardWithDataGrid extends Component {
		protected override get template() {
			return html`
				<mo-card heading='People'>
					<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
				</mo-card>
			`
		}
	}

	/** Reconstructs a component rendering a data grid in its shadow root, which pages place inside a card. */
	@component('test-data-grid-wrapper')
	class TestDataGridWrapper extends Component {
		protected override get template() {
			return html`<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>`
		}
	}

	/** Reconstructs a component rendering a card around its slot, into which pages place a data grid. */
	@component('test-card-around-slot')
	class TestCardAroundSlot extends Component {
		protected override get template() {
			return html`
				<mo-card heading='People'>
					<slot></slot>
				</mo-card>
			`
		}
	}

	TestCardWithDataGrid; TestDataGridWrapper; TestCardAroundSlot

	describe('a data grid as the card\'s child', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
			</mo-card>
		`)

		it('should remove the body padding', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')
		})
	})

	describe('a data grid nested deeper inside the card', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<div>
					<div>
						<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
					</div></div>
			</mo-card>
		`)

		it('should remove the body padding as well', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')
		})
	})

	// The card container is only reachable through the composed tree here, which a light DOM
	// traversal e.g. "closest()" does not walk - it stops at the shadow root.
	describe('a data grid inside the shadow root of a component placed in the card', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<test-data-grid-wrapper></test-data-grid-wrapper>
			</mo-card>
		`)

		it('should remove the body padding as well', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')
		})
	})

	describe('a card and a data grid inside the same foreign shadow root', () => {
		const fixture = new ComponentTestFixture<TestCardWithDataGrid>(html`<test-card-with-data-grid></test-card-with-data-grid>`)

		it('should remove the body padding as well', async () => {
			const card = fixture.component.renderRoot.querySelector('mo-card')!
			expect(await settledPaddingOf(card)).toBe('0rem 0 0rem')
		})
	})

	describe('a data grid slotted into a card rendered by another component, inside an outer card', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='Outer'>
				<test-card-around-slot>
					<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
				</test-card-around-slot>
				<div>Other content</div>
			</mo-card>
		`)

		it('should remove the body padding of the card the data grid is slotted into', async () => {
			const inner = fixture.component.querySelector<TestCardAroundSlot>('test-card-around-slot')!.renderRoot.querySelector('mo-card')!
			expect(await settledPaddingOf(inner)).toBe('0rem 0 0rem')
			expect(paddingOf(fixture.component)).toBe('')
		})
	})

	describe('a card with a padding of its own', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People' style='--mo-card-body-padding: 2rem'>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
			</mo-card>
		`)

		it('should preserve the padding', async () => {
			await new Promise(r => setTimeout(r, 0))
			await new Promise(r => setTimeout(r, 0))
			expect(paddingOf(fixture.component)).toBe('2rem')
		})
	})

	describe('a card with content besides the data grid', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
				<div>Footnote</div>
			</mo-card>
		`)

		it('should keep a bottom padding', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 1rem')
		})
	})

	describe('a data grid with only actions in its toolbar in a card without a header', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card>
				<mo-data-grid .data=${[{ id: 1 }]}>
					<button slot='primary-action'>Add</button>
				</mo-data-grid>
			</mo-card>
		`)

		it('should keep a top padding', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('1rem 0 0rem')
		})
	})

	describe('a data grid whose toolbar appears after its first render, in a card without a header', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
			</mo-card>
		`)

		it('should add the top padding once the toolbar appears', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')

			const button = document.createElement('button')
			button.slot = 'primary-action'
			fixture.component.querySelector('mo-data-grid')!.append(button)

			await vi.waitFor(() => expect(paddingOf(fixture.component)).toBe('1rem 0 0rem'))
		})
	})

	describe('a data grid with a toolbar in a card which receives a heading later', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card>
				<mo-data-grid .data=${[{ id: 1 }]}>
					<div slot='toolbar'>Toolbar</div>
				</mo-data-grid>
			</mo-card>
		`)

		it('should drop the top padding, as the header then sits above the toolbar', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('1rem 0 0rem')

			fixture.component.heading = 'People'

			await vi.waitFor(() => expect(paddingOf(fixture.component)).toBe('0rem 0 0rem'))
		})
	})

	describe('a data grid with a toolbar in a card without a header', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card>
				<mo-data-grid .data=${[{ id: 1 }]}>
					<div slot='toolbar'>Toolbar</div>
				</mo-data-grid>
			</mo-card>
		`)

		it('should keep a top padding', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('1rem 0 0rem')
		})
	})

	describe('a data grid with a toolbar in a card with a header', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card heading='People'>
				<mo-data-grid .data=${[{ id: 1 }]}>
					<div slot='toolbar'>Toolbar</div>
				</mo-data-grid>
			</mo-card>
		`)

		it('should not pad the top', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')
		})
	})

	describe('a data grid inside a collapsible card', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-collapsible-card heading='People'>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
			</mo-collapsible-card>
		`)

		it('should remove the body padding of card subclasses as well', async () => {
			expect(await settledPaddingOf(fixture.component)).toBe('0rem 0 0rem')
		})
	})

	describe('a card without a data grid', () => {
		const fixture = new ComponentTestFixture<Card>(html`
			<mo-card>
				<div>Plain content</div>
			</mo-card>
		`)

		it('should change nothing', async () => {
			await new Promise(r => setTimeout(r, 0))
			await new Promise(r => setTimeout(r, 0))
			expect(paddingOf(fixture.component)).toBe('')
		})
	})

	describe('a data grid without a card container', () => {
		const fixture = new ComponentTestFixture(html`
			<div>
				<mo-data-grid .data=${[{ id: 1 }]}></mo-data-grid>
			</div>
		`)

		it('should not throw', async () => {
			await new Promise(r => setTimeout(r, 0))
			await new Promise(r => setTimeout(r, 0))
			expect(fixture.component).not.toBeNull()
		})
	})
})
