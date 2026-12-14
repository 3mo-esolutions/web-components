import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type Checkbox } from '@3mo/checkbox'
import { type IconButton } from '@3mo/icon-button'
import '@3mo/select-field'
import { type DataGrid, DataGridSelectability, type DataGridHeader } from './index.js'

type Person = { id: number, name: string, age: number }

const testData: Array<Person> = [
	{ id: 1, name: 'Alice', age: 30 },
	{ id: 2, name: 'Bob', age: 25 },
]

describe('DataGridHeader', () => {
	const fixture = new ComponentTestFixture<DataGrid<Person>>(html`
		<mo-data-grid .data=${testData} selectability=${DataGridSelectability.Multiple}>
			<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
			<mo-data-grid-column-number heading='Age' dataSelector='age'></mo-data-grid-column-number>
		</mo-data-grid>
	`)

	const getHeader = () => fixture.component.renderRoot.querySelector('mo-data-grid-header') as DataGridHeader<Person>

	const settle = async () => {
		await fixture.updateComplete
		await new Promise(r => setTimeout(r, 30))
		const header = getHeader()
		header.requestUpdate()
		await header.updateComplete
		return header
	}

	describe('Selection checkbox', () => {
		const checkboxOf = (header: DataGridHeader<Person>) => header.renderRoot.querySelector<Checkbox>('.selection mo-checkbox')

		it('should render only for multiple selectability', async () => {
			expect(checkboxOf(await settle())).not.toBeNull()

			fixture.component.selectability = DataGridSelectability.Single
			expect(checkboxOf(await settle())).toBeNull()
			expect((await settle()).renderRoot.querySelector('.selection')).not.toBeNull()

			fixture.component.selectability = DataGridSelectability.Multiple
			expect(checkboxOf(await settle())).not.toBeNull()
		})

		it('should be indeterminate while only part of the data is selected', async () => {
			expect(checkboxOf(await settle())?.selected).toBe(false)

			fixture.component.select([testData[0]!])
			expect(checkboxOf(await settle())?.selected).toBe('indeterminate')

			fixture.component.selectAll()
			expect(checkboxOf(await settle())?.selected).toBe(true)
		})

		it('should select all data when checked and deselect all from the indeterminate state', async () => {
			checkboxOf(await settle())!.change.dispatch(true)
			await settle()
			expect(fixture.component.selectedData).toEqual(testData)

			checkboxOf(await settle())!.change.dispatch(false)
			await settle()
			expect(fixture.component.selectedData).toEqual([])

			fixture.component.select([testData[0]!])
			await settle()
			checkboxOf(await settle())!.change.dispatch(true)
			await settle()

			expect(fixture.component.selectedData).toEqual([])
		})
	})

	describe('Details expander', () => {
		const expanderOf = (header: DataGridHeader<Person>) => header.renderRoot.querySelector<IconButton>('.details mo-icon-button')

		it('should render the toggle-all button only with multipleDetails', async () => {
			fixture.component.getRowDetailsTemplate = () => html`<div>Details</div>`
			const header = await settle()

			expect(fixture.component.hasDetails).toBe(true)
			expect(header.renderRoot.querySelector('.details')).not.toBeNull()
			expect(expanderOf(header)).toBeNull()

			fixture.component.multipleDetails = true

			expect(expanderOf(await settle())).not.toBeNull()
		})

		it('should toggle all details and switch its icon between unfold_more and unfold_less', async () => {
			fixture.component.getRowDetailsTemplate = () => html`<div>Details</div>`
			fixture.component.multipleDetails = true
			let header = await settle()
			expect(expanderOf(header)?.getAttribute('icon')).toBe('unfold_more')

			expanderOf(header)!.click()
			header = await settle()

			expect(fixture.component.allRowDetailsOpen).toBe(true)
			expect(fixture.component.rows.every(row => row.detailsOpen)).toBe(true)
			expect(expanderOf(header)?.getAttribute('icon')).toBe('unfold_less')

			expanderOf(header)!.click()
			header = await settle()

			expect(fixture.component.rows.some(row => row.detailsOpen)).toBe(false)
			expect(expanderOf(header)?.getAttribute('icon')).toBe('unfold_more')
		})
	})

	describe('Actions', () => {
		it('should show the column-settings button by default', async () => {
			const header = await settle()

			expect(header.renderRoot.querySelector('.actions mo-icon-button')).not.toBeNull()
			expect(header.renderRoot.querySelector('.actions mo-icon[icon=view_column]')).not.toBeNull()
			expect(header.renderRoot.querySelector('.context-menu')).toBeNull()
		})

		it('should replace it with the selection context menu while more than one row is selected and the grid has a context menu', async () => {
			fixture.component.getRowContextMenuTemplate = () => html`<mo-context-menu-item>Action</mo-context-menu-item>`
			fixture.component.select([testData[0]!])
			expect((await settle()).renderRoot.querySelector('.context-menu')).toBeNull()

			fixture.component.selectAll()
			const header = await settle()

			expect(header.renderRoot.querySelector('.context-menu mo-icon-button')).not.toBeNull()
			expect(header.renderRoot.querySelector('.actions')).toBeNull()
		})
	})

	describe('Column settings menu', () => {
		const columnCheckboxesOf = (header: DataGridHeader<Person>) => [...header.renderRoot.querySelectorAll<Checkbox>('mo-popover mo-checkbox')]

		it('should list every column with the visible ones checked', async () => {
			const header = await settle()

			expect(columnCheckboxesOf(header).map(c => c.label)).toEqual(['Name', 'Age'])
			expect(columnCheckboxesOf(header).map(c => c.selected)).toEqual([true, true])

			fixture.component.columns.find(c => c.dataSelector === 'age')!.hide()

			expect(columnCheckboxesOf(await settle()).map(c => c.selected)).toEqual([true, false])
		})

		it('should record hiding and re-showing a column as a modification', async () => {
			const header = await settle()
			const ageCheckbox = columnCheckboxesOf(header)[1]!

			ageCheckbox.change.dispatch(false)
			await settle()

			expect(fixture.component.columns.find(c => c.dataSelector === 'age')?.hidden).toBe(true)
			expect(fixture.component.columnsController.columns.modifications.get('age')?.hidden).toBe(true)
			expect(fixture.component.visibleColumns.map(c => c.dataSelector)).toEqual(['name'])

			columnCheckboxesOf(await settle())[1]!.change.dispatch(true)
			await settle()

			expect(fixture.component.columns.find(c => c.dataSelector === 'age')?.hidden).toBe(false)
			expect(fixture.component.columnsController.columns.modifications.get('age')?.hidden).toBe(false)
		})

		describe('when the columns are modified', () => {
			const resetButtonOf = (header: DataGridHeader<Person>) => header.renderRoot.querySelector<IconButton>('mo-icon-button[data-test-id=reset-columns]')

			it('should offer no reset while the columns follow their definitions', async () => {
				expect(resetButtonOf(await settle())).toBeNull()
			})

			it('should reset the columns to their definitions', async () => {
				fixture.component.columns.find(c => c.dataSelector === 'age')!.modify({ hidden: true, width: '200px' })

				resetButtonOf(await settle())!.click()

				expect(fixture.component.columnsController.columns.modifications.length).toBe(0)
				expect(fixture.component.visibleColumns.map(c => c.dataSelector)).toEqual(['name', 'age'])
				expect(resetButtonOf(await settle())).toBeNull()
			})
		})

		it('should bind font size and row height to the grid', async () => {
			const header = await settle()
			const [fontSizeField, rowHeightField] = [...header.renderRoot.querySelectorAll('mo-field-select')]

			fontSizeField!.dispatchEvent(new CustomEvent('change', { detail: 1.1 }))
			rowHeightField!.dispatchEvent(new CustomEvent('change', { detail: 45 }))
			await settle()

			expect(fixture.component.cellFontSize).toBe(1.1)
			expect(fixture.component.rowHeight).toBe(45)
			expect(fixture.component.style.getPropertyValue('--mo-data-grid-cell-font-size')).toBe('1.1rem')
			expect(fixture.component.style.getPropertyValue('--mo-data-grid-row-height')).toBe('45px')
		})
	})

	describe('Column reordering', () => {
		it('should move the dragged column to the drop position as a column modification', async () => {
			expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['name', 'age'])

			fixture.component.controller.columns.reorderability.options.handleReorder!(0, 1)
			await settle()

			expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['age', 'name'])
			expect(fixture.component.columnsController.columns.modifications.map(m => m.dataSelector)).toEqual(['age', 'name'])
		})

		it('should not offer dragging for sticky columns', async () => {
			fixture.component.querySelector('mo-data-grid-column-text')!.sticky = 'start'
			await settle()

			const items = fixture.component.controller.columns.reorderability.indexability.items

			expect(items.length).toBe(2)
			expect(items[0]?.options.disabled).toBe(true)
			expect(items[1]?.options.disabled).toBe(false)
			expect(items[0]?.options.handle).toBe('#reorderable-area')
		})
	})

	describe('Lifecycle', () => {
		it('should re-render on the grid\'s dataChange and unsubscribe when disconnected, as a leaked subscription would update a dead header', async () => {
			const header = await settle()
			const requestUpdate = vi.spyOn(header, 'requestUpdate').mockReturnValue(undefined)

			fixture.component.dataChange.dispatch(testData)
			expect(requestUpdate).toHaveBeenCalled()

			requestUpdate.mockClear()
			header.remove()
			fixture.component.dataChange.dispatch(testData)

			expect(requestUpdate).not.toHaveBeenCalled()
		})
	})
})
