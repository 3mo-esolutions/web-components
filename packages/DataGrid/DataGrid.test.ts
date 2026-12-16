/* eslint-disable max-lines */
import { component, css, html, render, state, type HTMLTemplateResult } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import '@3mo/localization'
import { DataGrid, DataGridPagination, type DataGridPaginationLike, type DataGridRow, DataGridColumn, type DataGridColumnComponent, DataRecord, DataGridSelectability, DataGridSelectionBehaviorOnDataChange, DataGridSortingStrategy, DataGridEditability } from './index.js'

type Person = { id: number, name: string, birthDate: DateTime, children?: Array<Person>, balance: number }

const testData: Array<Person> = [
	{ id: 1, name: 'John', birthDate: new DateTime(2000, 0, 0), balance: 100 },
	{ id: 2, name: 'Jane', birthDate: new DateTime(2000, 0, 0), balance: -50 },
	{ id: 3, name: 'Joe', birthDate: new DateTime(2000, 0, 0), balance: 0 },
]

class TestDataGrid extends DataGrid<Person> {
	override data: Array<Person> = [...testData]

	get headerSelectionCheckbox() { return this['header']?.renderRoot.querySelector('.selection mo-checkbox') ?? undefined }
	get rowsSelectionCheckboxes() { return this.rows.map(row => row.renderRoot.querySelector('mo-checkbox') ?? undefined).filter(Boolean) }

	isRowSelected(row: DataGridRow<Person>, skipCheckboxCheck = false) {
		const checkboxSelected = row.renderRoot.querySelector('mo-checkbox')?.selected ?? false
		return row.selected && (skipCheckboxCheck || checkboxSelected)
	}
}

const getRowContextMenuTemplate = () => html`
	<mo-menu-item>Item1</mo-menu-item>
	<mo-menu-item>Item2</mo-menu-item>
`

customElements.define('test-data-grid', TestDataGrid)

/**
 * Mimics the composition of ModdableDataGrid, whose modebar renders a decorative scroller
 * before the grid's own content scroller.
 */
class TestDataGridWithLeadingScroller extends TestDataGrid {
	protected override get template() {
		return html`
			<mo-scroller id='modebar'>modebar</mo-scroller>
			${super.template}
		`
	}
}

customElements.define('test-data-grid-with-leading-scroller', TestDataGridWithLeadingScroller)

describe('DataGrid', () => {
	describe('Data', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		it('should extract records out of data', () => {
			const [first, second, third] = fixture.component.data

			expect(fixture.component.dataRecords).toEqual([
				new DataRecord(fixture.component.controller, { index: 0, level: 0, data: first }),
				new DataRecord(fixture.component.controller, { index: 1, level: 0, data: second }),
				new DataRecord(fixture.component.controller, { index: 2, level: 0, data: third }),
			])
		})

		it('should update records when data changes', async () => {
			fixture.component.data = [
				{ id: 4, name: 'John', birthDate: new DateTime(2000, 0, 0), balance: 200 },
				{ id: 5, name: 'Jane', birthDate: new DateTime(2000, 0, 0), balance: -100 },
			]
			await fixture.updateComplete

			const [first, second] = fixture.component.data

			expect(fixture.component.dataRecords).toEqual([
				new DataRecord(fixture.component.controller, { index: 0, level: 0, data: first }),
				new DataRecord(fixture.component.controller, { index: 1, level: 0, data: second }),
			])
		})

		it('should extract records out of nested data', async () => {
			const [first, second, third] = fixture.component.data
			fixture.component.subDataGridDataSelector = 'children'
			fixture.component.data = [{ ...first!, children: [third!] }, second!]
			const firstWithChildren = fixture.component.data[0]

			await fixture.updateComplete

			const [firstRecord, secondRecord, thirdRecord] = fixture.component.dataRecords

			expect(firstRecord?.index).toBe(0)
			expect(firstRecord?.level).toBe(0)
			expect(firstRecord?.data).toBe(firstWithChildren)
			expect(firstRecord?.subDataRecords?.length).toBe(1)
			expect(firstRecord?.subDataRecords?.[0]?.index).toBe(1)
			expect(firstRecord?.subDataRecords?.[0]?.level).toBe(1)
			expect(firstRecord?.subDataRecords?.[0]?.data).toBe(third)

			expect(secondRecord?.index).toBe(1)
			expect(secondRecord?.level).toBe(1)
			expect(secondRecord?.data).toBe(third)

			expect(thirdRecord?.index).toBe(2)
			expect(thirdRecord?.level).toBe(0)
			expect(thirdRecord?.data).toBe(second)
		})

		it('should sort sub-records by the grid\'s sorting on every nesting level', async () => {
			const [first, second, third] = fixture.component.data
			fixture.component.subDataGridDataSelector = 'children'
			fixture.component.data = [{ ...first!, children: [third!, second!] }]
			fixture.component.sort({ selector: 'name', strategy: DataGridSortingStrategy.Ascending })
			await fixture.updateComplete

			const [rootRecord] = fixture.component.dataRecords

			expect(rootRecord?.subDataRecords?.map(r => r.data.name)).toEqual(['Jane', 'Joe'])

			fixture.component.sort({ selector: 'name', strategy: DataGridSortingStrategy.Descending })
			await fixture.updateComplete

			expect(fixture.component.dataRecords[0]?.subDataRecords?.map(r => r.data.name)).toEqual(['Joe', 'Jane'])
		})

		describe('when the data is mutated in place', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)
			const added: Person = { id: 4, name: 'Jill', birthDate: new DateTime(2000, 0, 0), balance: 10 }
			const renderedNames = () => fixture.component.rows.map(row => row.data.name)

			it('should render data pushed into the array once the grid updates for whatever reason', async () => {
				fixture.component.data.push(added)
				fixture.component.selectability = DataGridSelectability.Multiple
				await fixture.updateComplete

				expect(renderedNames()).toEqual(['John', 'Jane', 'Joe', 'Jill'])
			})

			it('should render data spliced out of the array once the grid updates for whatever reason', async () => {
				fixture.component.data.splice(1, 1)
				fixture.component.selectability = DataGridSelectability.Multiple
				await fixture.updateComplete

				expect(renderedNames()).toEqual(['John', 'Joe'])
			})

			it('should render data replaced within the array once the grid is asked to update', async () => {
				fixture.component.data[0] = added
				fixture.component.requestUpdate()
				await fixture.updateComplete

				expect(renderedNames()).toEqual(['Jill', 'Jane', 'Joe'])
			})

			it('should keep the records while only the selection changes', async () => {
				fixture.component.selectability = DataGridSelectability.Multiple
				await fixture.updateComplete
				const records = fixture.component.dataRecords

				fixture.component.select([fixture.component.data[0]!])
				await fixture.updateComplete

				expect(fixture.component.dataRecords).toBe(records)
			})
		})

		describe('setData', () => {
			const replacementData = () => [{ id: 9, name: 'Jack', birthDate: new DateTime(2000, 0, 0), balance: 1 }]

			it('should dispatch dataChange with the new data', () => {
				const dataChange = vi.spyOn(fixture.component.dataChange, 'dispatch').mockReturnValue(undefined)
				const data = replacementData()

				fixture.component.setData(data)

				expect(fixture.component.data).toBe(data)
				expect(dataChange).toHaveBeenCalledExactlyOnceWith(data)
			})

			it('should not dispatch dataChange when the data property is assigned directly, as programmatic changes stay silent', async () => {
				const dataChange = vi.spyOn(fixture.component.dataChange, 'dispatch').mockReturnValue(undefined)

				fixture.component.data = replacementData()
				await fixture.updateComplete

				expect(fixture.component.dataRecords.map(r => r.data.name)).toEqual(['Jack'])
				expect(dataChange).not.toHaveBeenCalled()
			})

			it('should apply an explicitly passed selection behavior over the configured one', async () => {
				fixture.component.selectability = DataGridSelectability.Multiple
				await fixture.updateComplete
				const [selected] = fixture.component.data
				fixture.component.select([selected!])
				await fixture.updateComplete
				expect(fixture.component.selectedData).toEqual([selected!])

				fixture.component.selectionBehaviorOnDataChange = DataGridSelectionBehaviorOnDataChange.Reset
				fixture.component.setData(replacementData(), DataGridSelectionBehaviorOnDataChange.Prevent)
				await fixture.updateComplete

				expect(fixture.component.selectedData).toEqual([selected!])

				fixture.component.setData(replacementData())
				await fixture.updateComplete

				expect(fixture.component.selectedData).toEqual([])
			})
		})
	})

	describe('Columns', () => {
		describe('auto-generated', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should keep the generated columns while new data has the same shape', async () => {
				const columns = fixture.component.columns
				const columnsChange = vi.fn()
				fixture.component.addEventListener('columnsChange', columnsChange)

				fixture.component.data = [...fixture.component.data]
				await fixture.updateComplete

				expect(columnsChange).not.toHaveBeenCalled()
				expect(fixture.component.columns).toEqual(columns)
			})

			it('should auto-generate columns', () => {
				const [firstColumn, secondColumn, thirdColumn] = fixture.component.columns

				expect(firstColumn?.dataSelector).toEqual('id')
				expect(firstColumn).toBeInstanceOf(DataGridColumn)
				expect(firstColumn?.heading).toEqual('Id')
				expect(firstColumn?.width).toEqual('max-content')
				expect(firstColumn?.hidden).toEqual(false)

				expect(secondColumn?.dataSelector).toEqual('name')
				expect(secondColumn).toBeInstanceOf(DataGridColumn)
				expect(secondColumn?.heading).toEqual('Name')
				expect(secondColumn?.width).toEqual('max-content')
				expect(secondColumn?.hidden).toEqual(false)

				expect(thirdColumn?.dataSelector).toEqual('birthDate')
				expect(thirdColumn).toBeInstanceOf(DataGridColumn)
				expect(thirdColumn?.heading).toEqual('Birth Date')
				expect(thirdColumn?.width).toEqual('max-content')
				expect(thirdColumn?.hidden).toEqual(false)
			})

			describe('with data arriving after the first render', () => {
				const lateFixture = new ComponentTestFixture<DataGrid<{ name: string }>>(html`<mo-data-grid></mo-data-grid>`)

				it('should generate the columns of the data', async () => {
					lateFixture.component.data = [{ name: 'Ada' }]
					await lateFixture.updateComplete

					expect(lateFixture.component.columns.map(column => column.dataSelector)).toEqual(['name'])
				})
			})

			it('should attach the controller of the grid to its columns', () => {
				const [firstColumn, secondColumn] = fixture.component.columns
				expect(firstColumn?.controller).toBe(fixture.component.controller)
				expect(secondColumn?.controller).toBe(fixture.component.controller)
			})

			describe('with keys of every shape', () => {
				const sampleData = [{ _secret: 'hidden', count: 42, flag: true, label: 'Label' }] as any
				const sampleFixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid .data=${sampleData}></test-data-grid>`)

				const container = document.createElement('div')
				afterEach(() => render(html.nothing, container))

				const columnOf = (dataSelector: string) =>
					sampleFixture.component.columns.find(c => c.dataSelector === dataSelector as any)

				const contentOf = (column: DataGridColumn<Person>, value: unknown) => {
					render(column.getContentTemplate!(value, sampleData[0]), container)
					return container
				}

				it('should skip keys starting with an underscore', () => {
					expect(sampleFixture.component.columns.map(c => c.dataSelector)).toEqual(['count', 'flag', 'label'] as any)
					expect(columnOf('_secret')).toBeUndefined()
				})

				it('should derive the column type from the sample value', () => {
					const number = columnOf('count')!
					expect(number.alignment).toBe('end')
					expect(number.getSumTemplate).toBeDefined()
					expect(contentOf(number, 42).textContent?.trim()).toBe((42).format())

					const boolean = columnOf('flag')!
					expect(boolean.getSumTemplate).toBeUndefined()
					expect(contentOf(boolean, true).querySelector('span')?.title).toBe('Yes')
					expect(contentOf(boolean, false).querySelector('span')?.title).toBe('No')

					const text = columnOf('label')!
					expect(text.alignment).toBe('start')
					expect(text.getSumTemplate).toBeUndefined()
					expect(contentOf(text, 'Label').textContent?.trim()).toBe('Label')
					expect(contentOf(text, 'Label').querySelector('mo-icon')).toBeNull()
				})
			})
		})

		describe('explicit', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should attach the controller of the grid to its columns', async () => {
				fixture.component.columns = [
					new DataGridColumn({ heading: 'Id', dataSelector: 'id' }),
					new DataGridColumn({ heading: 'Name', dataSelector: 'name' }),
				]

				await fixture.updateComplete

				const [firstColumn, secondColumn] = fixture.component.columns
				expect(firstColumn?.controller).toBe(fixture.component.controller)
				expect(secondColumn?.controller).toBe(fixture.component.controller)
			})

			it('should take precedence over auto-generated columns', async () => {
				fixture.component.columns = [
					new DataGridColumn({ heading: 'Name', dataSelector: 'name' }),
				]

				await fixture.updateComplete

				expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['name'])
				expect(fixture.component.columnDefinitions.programmatic.length).toBe(1)
				expect(fixture.component.columnDefinitions.generated.length).toBe(0)
			})

			it('should take effect at once, before the next update', () => {
				fixture.component.columns = [new DataGridColumn({ heading: 'Name', dataSelector: 'name' })]

				expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['name'])
			})

			it('should be providable through the deprecated setColumns as well', async () => {
				fixture.component.setColumns([
					new DataGridColumn({ heading: 'Name', dataSelector: 'name' }),
				])

				await fixture.updateComplete

				expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['name'])
			})
		})

		describe('extracted from slotted elements', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<mo-data-grid-column-number heading='Id' dataSelector='id'></mo-data-grid-column-number>
					<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
				</test-data-grid>
			`)

			it('should extract columns from elements', () => {
				const [firstColumn, secondColumn] = fixture.component.columns

				expect(firstColumn?.dataSelector).toEqual('id')
				expect(firstColumn?.heading).toEqual('Id')

				expect(secondColumn?.dataSelector).toEqual('name')
				expect(secondColumn?.heading).toEqual('Name')
			})

			it('should attach the controller of the grid to its columns', () => {
				const [firstColumn, secondColumn] = fixture.component.columns
				expect(firstColumn?.controller).toBe(fixture.component.controller)
				expect(secondColumn?.controller).toBe(fixture.component.controller)
			})

			it('should update columns when columns change', async () => {
				const col = fixture.component.querySelector('mo-data-grid-column-number')!
				col.heading = 'Identifier'
				await col.updateComplete
				fixture.component.extractColumns()
				await fixture.updateComplete
				expect(fixture.component.columns.find(c => c.dataSelector === 'id')?.heading).toEqual('Identifier')
			})

			it('should update columns when columns connect or disconnect', async () => {
				const column = fixture.component.querySelector('mo-data-grid-column-number')
				column?.remove()
				fixture.component.extractColumns()
				await fixture.updateComplete
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('name')

				const newCol = document.createElement('mo-data-grid-column-number') as any
				newCol.slot = 'column'
				newCol.heading = 'Id'
				newCol.dataSelector = 'id'
				fixture.component.appendChild(newCol)
				await new Promise(r => setTimeout(r, 20))
				await newCol.updateComplete
				fixture.component.extractColumns()
				await fixture.updateComplete
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('id')
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('name')
			})

			it('should expose the definition sources with extracted definitions winning', () => {
				fixture.component.extractColumns()
				const definitions = fixture.component.columnDefinitions

				expect(definitions.extracted.map(c => c.dataSelector)).toContain('id')
				expect(definitions.extracted.map(c => c.dataSelector)).toContain('name')
				expect(definitions.programmatic.length).toBe(0)
			})

			it('should be iterable and array-like over the effective definitions', () => {
				const definitions = fixture.component.columnDefinitions

				expect(definitions.length).toBeGreaterThanOrEqual(2)
				expect(definitions.find(c => c.dataSelector === 'name')?.heading).toBe('Name')
				expect(definitions.filter(c => c.dataSelector === 'id').length).toBe(1)
			})

			it('should compose anew and update the data grid when a source is assigned', async () => {
				const definitions = fixture.component.columnDefinitions
				const columnsChange = vi.fn()
				fixture.component.addEventListener('columnsChange', columnsChange)

				definitions.extracted = [new DataGridColumn({ heading: 'Balance', dataSelector: 'balance' })]
				await fixture.updateComplete

				expect(columnsChange).toHaveBeenCalled()
				expect(definitions.length).toBe(1)
				expect(definitions[0]?.dataSelector).toBe('balance')
				expect(definitions[1]).toBeUndefined()
				expect([...definitions].map(c => c.dataSelector)).toEqual(['balance'])
				expect(fixture.component.columns.map(c => c.dataSelector)).toEqual(['balance'])
			})
		})

		describe('extracted from non-slotted elements', () => {
			@component('test-data-grid-with-columns')
			class TestDataGridWithColumns extends TestDataGrid {
				@state() disconnectId = false
				protected override get columnsTemplate() {
					return html`
						${this.disconnectId ? html.nothing : html`
							<mo-data-grid-column-number heading='Id' dataSelector='id'></mo-data-grid-column-number>
						`}
						<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
					`
				}
			}
			const fixture = new ComponentTestFixture(() => new TestDataGridWithColumns())

			it('should extract columns from elements', () => {
				const [firstColumn, secondColumn] = fixture.component.columns

				expect(firstColumn?.dataSelector).toEqual('id')
				expect(firstColumn?.heading).toEqual('Id')

				expect(secondColumn?.dataSelector).toEqual('name')
				expect(secondColumn?.heading).toEqual('Name')
			})

			it('should update columns when the template changes', async () => {
				fixture.component.disconnectId = true
				await fixture.updateComplete
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('name')

				fixture.component.disconnectId = false
				await fixture.updateComplete
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('id')
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('name')
			})
		})

		describe('modifications', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<mo-data-grid-column-number heading='Id' dataSelector='id'></mo-data-grid-column-number>
					<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
				</test-data-grid>
			`)

			it('should apply modifications to known columns by order and presentation and append unknown ones as defined', async () => {
				fixture.component.columnsController.columns.modifications.set([{ dataSelector: 'name', width: '200px', hidden: true }])
				await fixture.updateComplete

				expect(fixture.component.columns[0]?.dataSelector).toBe('name')
				expect(fixture.component.columns[0]?.width).toBe('200px')
				expect(fixture.component.columns[0]?.hidden).toBe(true)
			})

			it('should keep the modifications when a definition changes', async () => {
				fixture.component.columnsController.columns.modifications.set([{ dataSelector: 'name', width: '200px' }, { dataSelector: 'id' }])

				const colText = fixture.component.querySelector('mo-data-grid-column-text')!
				colText.heading = 'Full Name'
				await fixture.updateComplete
				await colText.updateComplete
				fixture.component.extractColumns()
				await fixture.updateComplete

				expect(fixture.component.columns.find(c => c.dataSelector === 'name')?.heading).toBe('Full Name')
				expect(fixture.component.columns.find(c => c.dataSelector === 'name')?.width).toBe('200px')
			})

			it('should omit modifications without a definition and apply them once their column element renders', async () => {
				fixture.component.columnsController.columns.modifications.set([{ dataSelector: 'birthDate', width: '321px' }, { dataSelector: 'name' }, { dataSelector: 'id' }])
				await fixture.updateComplete
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('name')
				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('id')

				const column = document.createElement('mo-data-grid-column-text') as any
				column.heading = 'Birth Date'
				column.dataSelector = 'birthDate'
				fixture.component.appendChild(column)
				await new Promise(r => setTimeout(r))
				await fixture.updateComplete

				expect(fixture.component.columns.map(c => c.dataSelector)).toContain('birthDate')
				expect(fixture.component.columns.find(c => c.dataSelector === 'birthDate')?.width).toBe('321px')
			})

			it('should record hiding a column in the modifications', async () => {
				fixture.component.columns.find(c => c.dataSelector === 'id')!.hide()
				await fixture.updateComplete

				expect(fixture.component.columns.find(c => c.dataSelector === 'id')?.hidden).toBe(true)
				expect(fixture.component.columnsController.columns.modifications.find(e => e.dataSelector === 'id')?.hidden).toBe(true)
			})

			it('should record the placement of a moved column', async () => {
				fixture.component.columnsController.columns.move('name', 0)
				await fixture.updateComplete

				expect(fixture.component.columns[0]?.dataSelector).toBe('name')
				expect(fixture.component.columnsController.columns.modifications.map(e => e.dataSelector)).toContain('name')
			})
		})
	})

	describe('Selection', () => {
		const shouldAutoSelectTheRightClickedRow = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			const row = fixture.component.rows[0] as DataGridRow<Person>
			await row.openContextMenu()
			expect(fixture.component.isRowSelected(row)).toBe(true)
		}

		const shouldOpenContextMenuWithTheRightClickedRowData = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			const row0 = fixture.component.rows[0] as DataGridRow<Person>
			const row1 = fixture.component.rows[1] as DataGridRow<Person>

			fixture.component.select([row0.data])
			await fixture.updateComplete

			const receivedDataSets = new Array<Array<Person>>()
			const originalTemplate = fixture.component.getRowContextMenuTemplate!
			fixture.component.getRowContextMenuTemplate = (data: Array<Person>) => {
				receivedDataSets.push(data)
				return originalTemplate(data)
			}
			await fixture.updateComplete

			await row1.openContextMenu()

			expect(fixture.component.selectedData).toEqual([row1.data])
			expect(fixture.component.selectedData).not.toEqual([row0.data])
			expect(receivedDataSets).toContainEqual([row1.data])

			await row1.closeContextMenu()
			fixture.component.getRowContextMenuTemplate = originalTemplate
		}

		const expectCellFocusLeadsToRowSelectionWhenSelectOnClick = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			const shouldPreservePreviousSelection = fixture.component.selectability === DataGridSelectability.Multiple

			fixture.component.selectOnClick = true
			await fixture.updateComplete

			fixture.component.rows.at(0)!.cells.at(0)!
				.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'ArrowDown', shiftKey: false }))
			await fixture.updateComplete

			expect(fixture.component.isRowSelected(fixture.component.rows.at(1)!)).toBe(true)

			fixture.component.rows.at(1)!.cells.at(0)!
				.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'ArrowDown', shiftKey: true }))
			await fixture.updateComplete

			expect(fixture.component.isRowSelected(fixture.component.rows.at(1)!)).toBe(shouldPreservePreviousSelection)
			expect(fixture.component.isRowSelected(fixture.component.rows.at(2)!)).toBe(true)
		}

		const expectClickingTheRowLeadsToSelection = async (fixture: ComponentTestFixture<TestDataGrid>, selection = true, skipCheckboxCheck = false) => {
			const row = fixture.component.rows[0] as DataGridRow<Person>
			row.renderRoot.querySelector('#contentContainer')?.dispatchEvent(new MouseEvent('click'))
			await fixture.updateComplete
			expect(fixture.component.isRowSelected(row, skipCheckboxCheck)).toBe(selection)
		}

		const shouldSelectTheRowWhenSelectOnClick = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			fixture.component.selectOnClick = true
			await fixture.updateComplete
			await expectClickingTheRowLeadsToSelection(fixture)
		}

		const shouldNotSelectTheRowWhenIsDataSelectableReturnsFalse = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			fixture.component.selectOnClick = true
			fixture.component.isDataSelectable = () => false
			await fixture.updateComplete
			await expectClickingTheRowLeadsToSelection(fixture, false)
		}

		const shouldDispatchSelectionChange = async (
			fixture: ComponentTestFixture<TestDataGrid>,
			peopleToClick: Array<Person>,
			shouldDispatch: boolean,
		) => {
			fixture.component.selectOnClick = true
			vi.spyOn(fixture.component.selectionChange, 'dispatch').mockReturnValue(undefined)

			for (const person of peopleToClick) {
				const row = fixture.component.rows.find(row => row.data === person) as DataGridRow<Person>
				row.renderRoot.querySelector('mo-checkbox')?.change.dispatch(true)
				await fixture.updateComplete
			}

			if (!shouldDispatch) {
				expect(fixture.component.selectionChange.dispatch).toHaveBeenCalledTimes(0)
			} else {
				expect(fixture.component.selectionChange.dispatch).toHaveBeenCalledTimes(peopleToClick.length)
				expect(fixture.component.selectionChange.dispatch).toHaveBeenCalledWith(peopleToClick)
			}
		}

		describe('Row context menu laziness', () => {
			// The template is the consumer's code and may do anything — fetch, construct dialogs, resolve
			// translations — so the grid must not evaluate it speculatively for rows nobody has right-clicked.
			const template = vi.fn<(data: Array<Person>) => HTMLTemplateResult>(getRowContextMenuTemplate)

			beforeEach(() => { template.mockClear() })

			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid .getRowContextMenuTemplate=${template}></test-data-grid>
			`)

			const settle = () => new Promise(resolve => setTimeout(resolve, 50))

			it('should not evaluate the template while no row has been right-clicked', async () => {
				await fixture.updateComplete
				await settle()

				expect(fixture.component.rows.length).toBeGreaterThan(0)
				expect(template).not.toHaveBeenCalled()
			})

			it('should offer the context menu button and the right-click trigger without evaluating the template', async () => {
				await fixture.updateComplete
				await settle()
				const row = fixture.component.rows[0] as DataGridRow<Person>

				expect(row.renderRoot.querySelector('#contextMenuIconButton')).not.toBeNull()
				expect(template).not.toHaveBeenCalled()
			})

			it('should evaluate the template first when a row is right-clicked, with that row\'s data', async () => {
				await fixture.updateComplete
				await settle()
				const row = fixture.component.rows[0] as DataGridRow<Person>

				await row.openContextMenu()

				expect(template).toHaveBeenCalled()
				expect(template.mock.calls.at(0)![0]).toEqual([row.data])

				await row.closeContextMenu()
			})
		})

		describe('Defaulting from a row context menu', () => {
			const plain = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)
			const withMenu = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid .getRowContextMenuTemplate=${getRowContextMenuTemplate}></test-data-grid>
			`)
			const withMenuAndSelectability = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid selectability=${DataGridSelectability.Multiple} .getRowContextMenuTemplate=${getRowContextMenuTemplate}></test-data-grid>
			`)

			it('should stay undefined without one', () => expect(plain.component.selectability).toBe(undefined))
			it('should become single with one', () => expect(withMenu.component.selectability).toBe(DataGridSelectability.Single))
			it('should leave an explicit selectability alone', () => expect(withMenuAndSelectability.component.selectability).toBe(DataGridSelectability.Multiple))
		})

		describe('None', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid></test-data-grid>
			`)

			it('should not render checkboxes', () => {
				expect(fixture.component.headerSelectionCheckbox).not.toBeDefined()
				expect(fixture.component.rowsSelectionCheckboxes.length).toBe(0)
			})

			it('should not dispatch the "selectionChange" event when a row is clicked', () => shouldDispatchSelectionChange(fixture, [fixture.component.data[0]!], false))
		})

		describe('Single', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid selectability=${DataGridSelectability.Single} .getRowContextMenuTemplate=${getRowContextMenuTemplate}></test-data-grid>
			`)

			it('should render checkboxes only for rows', () => {
				expect(fixture.component.headerSelectionCheckbox).not.toBeDefined()
				expect(fixture.component.rowsSelectionCheckboxes.length).toBe(fixture.component.data.length)
			})

			it('should auto-select the right-clicked row', () => shouldAutoSelectTheRightClickedRow(fixture))
			it('should open context menu with the right-clicked row data when another row is selected', () => shouldOpenContextMenuWithTheRightClickedRowData(fixture))

			it('should not select the row when clicked', () => expectClickingTheRowLeadsToSelection(fixture, false))
			it('should not select the row when isDataSelectable returns false', () => shouldNotSelectTheRowWhenIsDataSelectableReturnsFalse(fixture))
			it('should select the row when clicked and selectOnClick is true', () => shouldSelectTheRowWhenSelectOnClick(fixture))
			it('should select the row when focused with the keyboard', () => expectCellFocusLeadsToRowSelectionWhenSelectOnClick(fixture))
			it('should dispatch the "selectionChange" event when a row is clicked', () => shouldDispatchSelectionChange(fixture, [fixture.component.data[0]!], true))
		})

		describe('Multiple', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid selectability=${DataGridSelectability.Multiple} .getRowContextMenuTemplate=${getRowContextMenuTemplate}></test-data-grid>
			`)

			it('should render checkboxes for header and rows', () => {
				expect(fixture.component.headerSelectionCheckbox).toBeDefined()
				expect(fixture.component.rowsSelectionCheckboxes.length).toBe(fixture.component.data.length)
			})

			it('should auto-select the right-clicked row', () => shouldAutoSelectTheRightClickedRow(fixture))
			it('should open context menu with the right-clicked row data when another row is selected', () => shouldOpenContextMenuWithTheRightClickedRowData(fixture))

			it('should not select the row when clicked', () => expectClickingTheRowLeadsToSelection(fixture, false))
			it('should not select the row when isDataSelectable returns false', () => shouldNotSelectTheRowWhenIsDataSelectableReturnsFalse(fixture))
			it('should select the row when clicked and selectOnClick is true', () => shouldSelectTheRowWhenSelectOnClick(fixture))
			it('should select the row when focused with the keyboard', () => expectCellFocusLeadsToRowSelectionWhenSelectOnClick(fixture))
			it('should dispatch the "selectionChange" event when a row is clicked', () => shouldDispatchSelectionChange(fixture, fixture.component.data, true))
		})

		describe('when the data changes', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid selectability=${DataGridSelectability.Multiple}></test-data-grid>
			`)

			it('should reset, maintain or prevent the selection per selectionBehaviorOnDataChange through setData', async () => {
				const changeDataWith = async (behavior: DataGridSelectionBehaviorOnDataChange) => {
					const [selected] = fixture.component.data
					fixture.component.select([selected!])
					await fixture.updateComplete
					expect(fixture.component.selectedData).toEqual([selected!])

					const replacement = fixture.component.data.map(data => ({ ...data }))
					fixture.component.selectionBehaviorOnDataChange = behavior
					fixture.component.setData(replacement)
					await fixture.updateComplete

					return { previous: selected!, replacement }
				}

				await changeDataWith(DataGridSelectionBehaviorOnDataChange.Reset)
				expect(fixture.component.selectedData).toEqual([])

				const maintained = await changeDataWith(DataGridSelectionBehaviorOnDataChange.Maintain)
				expect(fixture.component.selectedData.length).toBe(1)
				expect(fixture.component.selectedData[0]).toBe(maintained.replacement[0])
				expect(fixture.component.selectedData[0]).not.toBe(maintained.previous)

				const prevented = await changeDataWith(DataGridSelectionBehaviorOnDataChange.Prevent)
				expect(fixture.component.selectedData.length).toBe(1)
				expect(fixture.component.selectedData[0]).toBe(prevented.previous)
			})
		})
	})

	describe('DetailElements', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`
			<test-data-grid .getRowDetailsTemplate=${() => html`
				<div>Details</div>
			`}></test-data-grid>
		`)

		it('should open the detail element on row-click only when detailsOnClick is true and there is defined row-details-template', () => {
			const expectClickingLeadsTo = (open: boolean) => {
				const row = fixture.component.rows[0] as DataGridRow<Person>
				row.renderRoot.querySelector('#contentContainer')?.dispatchEvent(new MouseEvent('click'))
				expect(row.detailsOpen).toBe(open)
			}
			expectClickingLeadsTo(false)

			fixture.component.getRowDetailsTemplate = () => html`Something`
			expectClickingLeadsTo(false)

			fixture.component.getRowDetailsTemplate = undefined
			fixture.component.detailsOnClick = true
			expectClickingLeadsTo(false)

			fixture.component.getRowDetailsTemplate = () => html`Something`
			expectClickingLeadsTo(true)
		})

		it('should dispatch rowDetailsOpen and rowDetailsClose when a row\'s details are toggled', async () => {
			const row = fixture.component.rows[0] as DataGridRow<Person>
			vi.spyOn(fixture.component.rowDetailsOpen, 'dispatch').mockReturnValue(undefined)
			vi.spyOn(fixture.component.rowDetailsClose, 'dispatch').mockReturnValue(undefined)

			row.renderRoot.querySelector('#detailsExpanderIconButton')?.dispatchEvent(new MouseEvent('click'))
			await fixture.updateComplete
			expect(fixture.component.rowDetailsOpen.dispatch).toHaveBeenCalledTimes(1)
			expect(fixture.component.rowDetailsOpen.dispatch).toHaveBeenCalledWith(row)

			row.renderRoot.querySelector('#detailsExpanderIconButton')?.dispatchEvent(new MouseEvent('click'))
			await fixture.updateComplete
			expect(fixture.component.rowDetailsClose.dispatch).toHaveBeenCalledTimes(1)
			expect(fixture.component.rowDetailsClose.dispatch).toHaveBeenCalledWith(row)
		})

		describe('details lifecycle', () => {
			const row = () => fixture.component.rows[0] as DataGridRow<Person>
			const detailsContainer = () => row().renderRoot.querySelector('#detailsContainer')!
			const toggle = async () => {
				row().renderRoot.querySelector('#detailsExpanderIconButton')?.dispatchEvent(new MouseEvent('click'))
				await fixture.updateComplete
				await row().updateComplete
			}

			it('should keep the details rendered in the DOM after closing', async () => {
				expect(detailsContainer().children.length).toBe(0)

				await toggle()
				expect(row().detailsOpen).toBe(true)
				expect(detailsContainer().children.length).toBe(1)
				expect(detailsContainer().hasAttribute('data-collapsed')).toBe(false)

				await toggle()
				expect(row().detailsOpen).toBe(false)
				// Remains rendered in the DOM, collapsed via CSS
				expect(detailsContainer().children.length).toBe(1)
				expect(detailsContainer().hasAttribute('data-collapsed')).toBe(true)
			})

			it('should drop details when the row is recycled for un-opened data', async () => {
				await toggle()
				expect(detailsContainer().children.length).toBe(1)

				await toggle()
				expect(row().detailsOpen).toBe(false)
				expect(detailsContainer().children.length).toBe(1)

				row().dataRecord = new DataRecord(fixture.component.controller, {
					index: 0,
					level: 0,
					data: { id: 999, name: 'Recycled Person', birthDate: new DateTime(2000, 0, 0), balance: 0 },
				})
				await row().updateComplete

				expect(detailsContainer().children.length).toBe(0)
			})
		})

		it('should not dispatch rowDetailsOpen when details are opened programmatically via openRowDetails, as only interactions announce themselves', async () => {
			fixture.component.multipleDetails = true
			await fixture.updateComplete
			vi.spyOn(fixture.component.rowDetailsOpen, 'dispatch').mockReturnValue(undefined)

			fixture.component.openRowDetails()
			await fixture.updateComplete

			expect(fixture.component.rows.every(row => row.detailsOpen)).toBe(true)
			expect(fixture.component.rowDetailsOpen.dispatch).not.toHaveBeenCalled()
		})

		describe('with multi-level data', () => {
			const [first, second, third] = [...testData]
			const data = [{ ...first, children: [{ ...second, children: [{ ...third }] }] }]
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid detailsOnClick subDataGridDataSelector='children' .data=${data}></test-data-grid>
			`)

			it('should not include sub-rows of different levels in the details', async () => {
				const firstRow = fixture.component.rows[0]!
				firstRow.renderRoot.querySelector('#contentContainer')?.dispatchEvent(new MouseEvent('click'))

				await fixture.updateComplete

				const subRows = firstRow.renderRoot.querySelector('#detailsContainer')?.children.length ?? 0

				expect(firstRow.detailsOpen).toBe(true)
				expect(subRows).toBe(1)
			})
		})

		describe('with details opening as rows arrive', () => {
			const person = (id: number, children?: Array<Person>): Person => ({ id, name: `Person ${id}`, birthDate: new DateTime(2000, 0, 0), balance: 0, children })
			const families = () => [person(1, [person(11, [person(111)])]), person(2)]
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid multipleDetails detailsOpen subDataGridDataSelector='children' .data=${families()}></test-data-grid>
			`)

			const settle = async () => {
				await fixture.updateComplete
				for (let pass = 0; pass < 3; pass++) {
					await Promise.all(fixture.component.rows.map(row => row.updateComplete))
				}
			}
			const levels = () => fixture.component.rows.map(row => row.level)
			const rowOf = (id: number) => fixture.component.rows.find(row => row.data.id === id)!
			const open = () => fixture.component.rows.filter(row => row.detailsOpen).map(row => row.data.id)

			beforeEach(settle)

			it('should open the details of every row, sub rows included', () => {
				expect(levels()).toEqual([0, 1, 2, 0])
				expect(open()).toEqual([1, 11])
			})

			it('should open the rows of new data, set through setData or assigned', async () => {
				fixture.component.setData([...families(), person(3, [person(31)])])
				await settle()
				expect(levels()).toEqual([0, 1, 2, 0, 0, 1])

				fixture.component.data = [person(4, [person(41)])]
				await settle()
				expect(levels()).toEqual([0, 1])
			})

			it('should keep a row the user closed closed across new data, while opening the new rows', async () => {
				rowOf(11).toggleDetails()
				await settle()
				expect(open()).toEqual([1])

				fixture.component.setData([...families(), person(3, [person(31)])])
				await settle()

				expect(open()).toEqual([1, 3])
				expect(fixture.component.detailsOpen).toBe(true)
			})

			it('should leave the rows as they are once turned off, and open every row once turned on again', async () => {
				fixture.component.detailsOpen = false
				await settle()
				fixture.component.setData([...families(), person(3, [person(31)])])
				await settle()
				expect(open()).toEqual([1, 11])

				fixture.component.detailsOpen = true
				await settle()
				expect(open()).toEqual([1, 11, 3])
			})

			it('should not open a new row while details are single', async () => {
				fixture.component.multipleDetails = false
				await settle()
				fixture.component.setData([...families(), person(3, [person(31)])])
				await settle()

				expect(open()).toEqual([1, 11])
			})

			it('should hold while no row has details, as data to come may have them', async () => {
				fixture.component.setData([])
				await settle()

				fixture.component.setData(families())
				await settle()
				expect(levels()).toEqual([0, 1, 2, 0])
			})
		})
	})

	describe('Editability', () => {
		const expectCellToBeEditable = (fixture: ComponentTestFixture<TestDataGrid>, editable: boolean, alsoWithoutDoubleClick = false) => {
			const cell = fixture.component.rows[0]?.cells[0]
			if (alsoWithoutDoubleClick === false) {
				cell?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, composed: true }))
			}
			expect(cell?.isEditing).toBe(editable)
		}

		const shouldApplyTheEditedValueWhenChanged = async (fixture: ComponentTestFixture<TestDataGrid>, alsoWithoutKeyDown = false) => {
			const row = fixture.component.rows[0]
			const cell = row?.cells[1] // name

			if (alsoWithoutKeyDown === false) {
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				await fixture.updateComplete
			}
			cell?.renderRoot.querySelector('mo-field-text')?.change.dispatch('Not John!')

			expect(fixture.component.data[0]?.name).toBe('Not John!')
		}

		describe('Never', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should not be editable', () => expectCellToBeEditable(fixture, false))
		})

		describe('Cell', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid editability='cell'></test-data-grid>`)

			it('should switch to edit mode on double-click', () => expectCellToBeEditable(fixture, true))

			it('should switch to edit mode on enter', () => {
				const cell = fixture.component.rows[0]?.cells[0]
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				expect(cell?.isEditing).toBe(true)
			})

			it('should switch out of edit mode on Escape', () => {
				const cell = fixture.component.rows[0]?.cells[0]
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Escape' }))
				expect(cell?.isEditing).toBe(false)
			})

			it('should leave Escape to the window while no cell is being edited, where a dialog closes on it', () => {
				const cell = fixture.component.rows[0]!.cells[0]!
				const escapes = new Array<KeyboardEvent>()
				const listener = (event: KeyboardEvent) => escapes.push(event)
				window.addEventListener('keydown', listener)

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, key: 'Escape' }))
				window.removeEventListener('keydown', listener)

				expect(escapes.length).toBe(1)
				expect(escapes[0]!.defaultPrevented).toBe(false)
			})

			it('should keep Escape from the window while a cell is being edited, as it ends the edit only', () => {
				const cell = fixture.component.rows[0]!.cells[0]!
				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				const listener = vi.fn()
				window.addEventListener('keydown', listener)

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, key: 'Escape' }))
				window.removeEventListener('keydown', listener)

				expect(cell.isEditing).toBe(false)
				expect(listener).not.toHaveBeenCalled()
			})

			it('should switch out of edit mode on a pointerdown event anywhere where the composedPath does not include the cell', () => {
				const cell = fixture.component.rows[0]?.cells[0]
				const anotherCell = fixture.component.rows[0]?.cells[1]
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				anotherCell?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
				expect(cell?.isEditing).toBe(false)
			})

			it('should leave a press anywhere alone while no cell is being edited', () => {
				const rows = vi.spyOn(fixture.component, 'rows', 'get')

				document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))

				expect(rows).not.toHaveBeenCalled()
			})

			it('should listen for a press outside only while a cell is being edited', () => {
				const cell = fixture.component.rows[0]!.cells[0]!
				const controller = fixture.component.controller.editability
				const add = vi.spyOn(document, 'addEventListener')
				const remove = vi.spyOn(document, 'removeEventListener')

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				expect(add).toHaveBeenCalledWith('pointerdown', controller)

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Escape' }))
				expect(remove).toHaveBeenCalledWith('pointerdown', controller)
			})

			it('should leave the tab order to the editor while editing, and put the cell back afterwards', () => {
				const cell = fixture.component.rows[0]!.cells[0]!
				expect(cell.getAttribute('tabindex')).toBe('0')

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				expect(cell.hasAttribute('tabindex')).toBe(false)

				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Escape' }))
				expect(cell.getAttribute('tabindex')).toBe('0')
			})

			it('should edit one cell at a time', () => {
				const [first, second] = fixture.component.rows[0]!.cells

				first!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				second!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))

				expect(first!.isEditing).toBe(false)
				expect(second!.isEditing).toBe(true)
			})

			it('should not stop propagation of Enter key when already editing', () => {
				const cell = fixture.component.rows[0]?.cells[0]
				cell?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				expect(cell?.isEditing).toBe(true)

				const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
				vi.spyOn(event, 'stopPropagation').mockReturnValue(undefined)
				cell?.dispatchEvent(event)
				expect(event.stopPropagation).not.toHaveBeenCalled()
			})

			it('should apply the edited value when changed', () => shouldApplyTheEditedValueWhenChanged(fixture))

			it('should dispatch cellEdit with the edited cell when the value changes', async () => {
				const cell = fixture.component.rows[0]!.cells[1]! // name
				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				await fixture.updateComplete
				vi.spyOn(fixture.component.cellEdit, 'dispatch').mockReturnValue(undefined)
				const editedValue = `${cell.value}!`

				cell.renderRoot.querySelector('mo-field-text')?.change.dispatch(editedValue)

				expect(fixture.component.data[0]?.name).toBe(editedValue)
				expect(fixture.component.cellEdit.dispatch).toHaveBeenCalledExactlyOnceWith(cell)
			})

			it('should not apply the edit nor dispatch cellEdit when the value did not change', async () => {
				const cell = fixture.component.rows[0]!.cells[1]! // name
				cell.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: 'Enter' }))
				await fixture.updateComplete
				vi.spyOn(fixture.component.cellEdit, 'dispatch').mockReturnValue(undefined)
				const unchangedValue = `${cell.value}`

				cell.renderRoot.querySelector('mo-field-text')?.change.dispatch(unchangedValue)

				expect(fixture.component.data[0]?.name).toBe(unchangedValue)
				expect(fixture.component.cellEdit.dispatch).not.toHaveBeenCalled()
			})
		})

		describe('Always', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid editability='always'></test-data-grid>`)

			it('should be always editable', () => expectCellToBeEditable(fixture, true, true))

			it('should apply the edited value when changed', () => shouldApplyTheEditedValueWhenChanged(fixture, true))

			it('should not auto-focus on any cell', async () => {
				const spy = vi.spyOn(HTMLElement.prototype, 'focus').mockReturnValue(undefined)
				await fixture.initialize()
				expect(spy).not.toHaveBeenCalled()
			})
		})
	})

	describe('Toolbar', () => {
		describe('without', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)
			it('should not have toolbar by default', () => expect(fixture.component.hasToolbar).toBe(false))
		})

		describe('with slotted toolbar content', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<div slot='toolbar'>Toolbar</div>
				</test-data-grid>
			`)
			it('should have toolbar', () => expect(fixture.component.hasToolbar).toBe(true))
		})

		describe('with toolbarDefaultTemplate', () => {
			@component('test-data-grid-with-toolbar')
			class DataGridWithToolbar extends TestDataGrid {
				override get toolbarDefaultTemplate() { return html`<div>Toolbar</div>` }
			}

			const fixture = new ComponentTestFixture(() => new DataGridWithToolbar())

			it('should have toolbar', () => expect(fixture.component.hasToolbar).toBe(true))
		})
	})

	describe('Filters', () => {
		describe('without', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)
			it('should not have filters by default', () => expect(fixture.component.hasFilters).toBe(false))
		})

		describe('with slotted filter content', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<div slot='filter'>Filter</div>
				</test-data-grid>
			`)
			it('should have filters', () => expect(fixture.component.hasFilters).toBe(true))
		})

		describe('with filterDefaultTemplate', () => {
			@component('test-data-grid-with-filter')
			class DataGridWithFilters extends TestDataGrid {
				override get filtersDefaultTemplate() { return html`<div>Filter</div>` }
			}

			const fixture = new ComponentTestFixture(() => new DataGridWithFilters())

			it('should have filters', () => expect(fixture.component.hasFilters).toBe(true))
		})

		describe('expansion', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<div slot='filter'>Filter</div>
				</test-data-grid>
			`)

			const filterSlotOf = (component: TestDataGrid) => component.renderRoot.querySelector<HTMLSlotElement>('slot[name=filter]')
			const filterButtonOf = (component: TestDataGrid) => component.renderRoot.querySelector<HTMLElement>('#actions mo-icon-button[icon=filter_list]')

			it('should collapse the filter slot while filtersOpen is false', async () => {
				expect(fixture.component.filtersOpen).toBe(false)
				expect(filterSlotOf(fixture.component)?.hasAttribute('data-collapsed')).toBe(true)

				fixture.component.filtersOpen = true
				await fixture.updateComplete

				expect(filterSlotOf(fixture.component)?.hasAttribute('data-collapsed')).toBe(false)
			})

			it('should toggle filtersOpen through the filter icon-button and mark it selected', async () => {
				filterButtonOf(fixture.component)!.click()
				await fixture.updateComplete

				expect(fixture.component.filtersOpen).toBe(true)
				expect(filterButtonOf(fixture.component)?.hasAttribute('data-selected')).toBe(true)

				filterButtonOf(fixture.component)!.click()
				await fixture.updateComplete

				expect(fixture.component.filtersOpen).toBe(false)
				expect(filterButtonOf(fixture.component)?.hasAttribute('data-selected')).toBe(false)
			})
		})
	})

	describe('Toolbar', () => {
		const toolbarSlotOf = (component: TestDataGrid) => component.renderRoot.querySelector<HTMLSlotElement>('slot[name=toolbar]') ?? undefined

		// The slot reserves a row height, which shall not apply while it has nothing to lay out.
		describe('without toolbar content', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<div slot='filter'>Filter</div>
				</test-data-grid>
			`)

			it('should render the toolbar for the filters', () => {
				expect(fixture.component.hasToolbar).toBe(false)
				expect(fixture.component.renderRoot.querySelector('#toolbar')).not.toBeNull()
			})

			it('should not reserve a row for the empty toolbar slot', () => {
				expect(toolbarSlotOf(fixture.component)?.hasAttribute('data-empty')).toBe(true)
				expect(toolbarSlotOf(fixture.component)?.checkVisibility()).toBe(false)
			})
		})

		describe('with slotted toolbar content', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<div slot='toolbar'>Toolbar</div>
				</test-data-grid>
			`)

			it('should lay the toolbar slot out', () => {
				expect(fixture.component.hasToolbar).toBe(true)
				expect(toolbarSlotOf(fixture.component)?.hasAttribute('data-empty')).toBe(false)
				expect(toolbarSlotOf(fixture.component)?.checkVisibility()).toBe(true)
			})
		})
	})

	describe('Primary Action', () => {
		const getPrimaryActionSlot = (component: TestDataGrid) => component.renderRoot.querySelector<HTMLSlotElement>('slot[name=primary-action]') ?? undefined

		describe('without', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should not have a primary action by default', () => expect(fixture.component.hasPrimaryAction).toBe(false))

			it('should not render the toolbar', () => expect(fixture.component.renderRoot.querySelector('#toolbar')).toBeNull())
		})

		describe('with slotted primary action', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid>
					<button slot='primary-action'>Create</button>
				</test-data-grid>
			`)

			it('should have a primary action', () => expect(fixture.component.hasPrimaryAction).toBe(true))

			it('should render the slotted element', () => {
				expect(fixture.component.primaryActionElements.length).toBe(1)
				expect(getPrimaryActionSlot(fixture.component)?.assignedElements().length).toBe(1)
			})
		})

		describe('with primaryActionDefaultTemplate', () => {
			@component('test-data-grid-with-primary-action')
			class DataGridWithPrimaryAction extends TestDataGrid {
				@state() primaryActionHidden = false
				protected override get primaryActionDefaultTemplate() {
					return this.primaryActionHidden ? html.nothing : html`<button id='create'>Create</button>`
				}
			}

			const fixture = new ComponentTestFixture(() => new DataGridWithPrimaryAction())

			it('should have a primary action without overriding "hasPrimaryAction"', () => expect(fixture.component.hasPrimaryAction).toBe(true))

			it('should render the toolbar', () => expect(fixture.component.renderRoot.querySelector('#toolbar')).not.toBeNull())

			it('should render the primary action as the slot\'s default content', () => {
				const button = fixture.component.renderRoot.querySelector('#create')
				expect(button).not.toBeNull()
				expect(getPrimaryActionSlot(fixture.component)?.assignedElements().length).toBe(0)
			})

			it('should render the primary action visibly', () => {
				const button = fixture.component.renderRoot.querySelector('#create') as HTMLElement
				expect(button.checkVisibility()).toBe(true)
				expect(button.getBoundingClientRect().width).toBeGreaterThan(0)
				expect(button.getBoundingClientRect().height).toBeGreaterThan(0)
			})

			it('should be replaced by slotted primary actions like any other default slot content', async () => {
				const slotted = document.createElement('button')
				slotted.id = 'slotted'
				slotted.slot = 'primary-action'
				fixture.component.appendChild(slotted)
				await fixture.updateComplete

				expect(getPrimaryActionSlot(fixture.component)?.assignedElements()).toEqual([slotted])
				expect((fixture.component.renderRoot.querySelector('#create') as HTMLElement).checkVisibility()).toBe(false)

				slotted.remove()
				await fixture.updateComplete
				expect((fixture.component.renderRoot.querySelector('#create') as HTMLElement).checkVisibility()).toBe(true)
			})

			it('should hide the toolbar again when the template becomes empty', async () => {
				fixture.component.primaryActionHidden = true
				await fixture.updateComplete

				expect(fixture.component.hasPrimaryAction).toBe(false)
				expect(fixture.component.renderRoot.querySelector('#toolbar')).toBeNull()

				fixture.component.primaryActionHidden = false
				await fixture.updateComplete

				expect(fixture.component.hasPrimaryAction).toBe(true)
				expect(fixture.component.renderRoot.querySelector('#create')).not.toBeNull()
			})
		})
	})

	describe('Cell Styling', () => {
		const fixture = new class extends ComponentTestFixture<DataGrid<Person>> {
			constructor() {
				super(html`
					<test-data-grid>
						<mo-data-grid-column-number heading='Balance' dataSelector='balance'></mo-data-grid-column-number>
					</test-data-grid>
				`)
			}

			get balanceColumnElement() {
				return this.component.querySelector('mo-data-grid-column-number') as DataGridColumnComponent<Person, number>
			}

			getBalanceCell(rowIndex: number) {
				return this.component.rows[rowIndex]?.cells?.find(cell => cell.column.dataSelector === 'balance')
			}

			get updateCompleted() {
				return (async () => {
					await this.balanceColumnElement.updateComplete
					this.component.extractColumns()
					this.component.requestUpdate()
					await this.component.updateComplete
					for (const row of this.component.rows) {
						row.requestUpdate()
						await row.updateComplete
						for (const cell of row.cells) {
							cell.requestUpdate()
							await cell.updateComplete
						}
					}
					await new Promise(r => setTimeout(r, 30))
				})()
			}
		}()

		describe('no contentStyle', () => {
			it('should not render style tag when contentStyle is undefined', async () => {
				fixture.balanceColumnElement.contentStyle = undefined
				await fixture.updateCompleted

				const cell = fixture.getBalanceCell(0)
				expect(cell?.renderRoot.querySelector('style')).toBeFalsy()
			})

			it('should not modify styles when function returns undefined', async () => {
				fixture.balanceColumnElement.contentStyle = () => undefined
				await fixture.updateCompleted

				const cell = fixture.getBalanceCell(0)
				expect(cell?.renderRoot.querySelector('style')).toBeFalsy()
			})
		})

		describe('string contentStyle', () => {
			it('should apply function returning string as host style based on value', async () => {
				fixture.balanceColumnElement.contentStyle = value => value < 0 ? 'color: red' : 'color: green'
				await fixture.updateCompleted

				const positiveCell = fixture.getBalanceCell(0) // balance: 100
				const negativeCell = fixture.getBalanceCell(1) // balance: -50

				expect(getComputedStyle(positiveCell!).color).toBe('rgb(0, 128, 0)')
				expect(getComputedStyle(negativeCell!).color).toBe('rgb(255, 0, 0)')
			})

			it('should have access to data object in contentStyle function', async () => {
				fixture.balanceColumnElement.contentStyle = (_, person) => person.balance > 0 ? 'font-weight: bold' : 'font-weight: normal'
				await fixture.updateCompleted

				const johnCell = fixture.getBalanceCell(0) // balance: 100
				const janeCell = fixture.getBalanceCell(1) // balance: -50

				expect(getComputedStyle(johnCell!).fontWeight).toBe('700') // bold
				expect(getComputedStyle(janeCell!).fontWeight).toBe('400') // normal
			})

			it('should override the styles of the cell itself', async () => {
				fixture.balanceColumnElement.sticky = 'end'
				fixture.balanceColumnElement.contentStyle = 'background: red; text-align: center'
				await fixture.updateCompleted

				const cell = fixture.getBalanceCell(0)!
				expect(cell.dataset.sticky).toBe('end')
				expect(getComputedStyle(cell).backgroundColor).toBe('rgb(255, 0, 0)')
				expect(getComputedStyle(cell).textAlign).toBe('center')
			})

			describe('when a cell renders another value', () => {
				const makeBalancesPositive = () => fixture.component.data = fixture.component.data.map(person => ({ ...person, balance: Math.abs(person.balance) }))

				it('should remove the style the previous value applied', async () => {
					fixture.balanceColumnElement.contentStyle = value => value < 0 ? 'color: red' : undefined
					await fixture.updateCompleted
					const cell = fixture.getBalanceCell(1)! // balance: -50
					const unstyledColor = getComputedStyle(fixture.getBalanceCell(0)!).color
					expect(getComputedStyle(cell).color).toBe('rgb(255, 0, 0)')

					makeBalancesPositive()
					await fixture.updateCompleted

					expect(fixture.getBalanceCell(1)).toBe(cell)
					expect(getComputedStyle(cell).color).toBe(unstyledColor)
				})

				it('should replace the declarations of the previous style', async () => {
					fixture.balanceColumnElement.contentStyle = value => value < 0 ? 'color: red; font-weight: bold' : 'color: green'
					await fixture.updateCompleted
					const cell = fixture.getBalanceCell(1)! // balance: -50

					makeBalancesPositive()
					await fixture.updateCompleted

					expect(getComputedStyle(cell).color).toBe('rgb(0, 128, 0)')
					expect(getComputedStyle(cell).fontWeight).toBe('400')
				})
			})
		})

		describe('CSSResult contentStyle', () => {
			it('should render static CSSResult as style tag in shadow DOM', async () => {
				fixture.balanceColumnElement.contentStyle = css`:host { color: blue }`
				await fixture.updateCompleted

				const cell = fixture.getBalanceCell(0)
				const styleTag = cell?.renderRoot.querySelector('style')

				expect(styleTag).toBeTruthy()
				expect(styleTag?.textContent).toContain(':host')
				expect(getComputedStyle(cell!).color).toBe('rgb(0, 0, 255)')
			})

			it('should render function returning CSSResult with different styles per cell', async () => {
				fixture.balanceColumnElement.contentStyle = value => value < 0 ? css`:host { color: red }` : css`:host { color: green }`
				await fixture.updateCompleted

				const positiveCell = fixture.getBalanceCell(0) // balance: 100
				const negativeCell = fixture.getBalanceCell(1) // balance: -50

				const positiveStyle = positiveCell?.renderRoot.querySelector('style')?.textContent
				const negativeStyle = negativeCell?.renderRoot.querySelector('style')?.textContent

				expect(positiveStyle).toContain('green')
				expect(negativeStyle).toContain('red')
				expect(getComputedStyle(positiveCell!).color).toBe('rgb(0, 128, 0)')
			})
		})
	})

	describe('Sums', () => {
		const withSumHeading = new ComponentTestFixture<TestDataGrid>(html`
			<test-data-grid>
				<mo-data-grid-column-number heading='Balance' dataSelector='balance' sumHeading='Total'></mo-data-grid-column-number>
			</test-data-grid>
		`)
		const withSlottedSum = new ComponentTestFixture<TestDataGrid>(html`
			<test-data-grid><span slot='sum'>Slotted Sum</span></test-data-grid>
		`)
		const without = new ComponentTestFixture<TestDataGrid>(html`
			<test-data-grid>
				<mo-data-grid-column-number heading='Balance' dataSelector='balance'></mo-data-grid-column-number>
			</test-data-grid>
		`)

		const settle = async (fixture: ComponentTestFixture<TestDataGrid>) => {
			await fixture.updateComplete
			const footer = fixture.component.renderRoot.querySelector('mo-data-grid-footer')
			footer?.requestUpdate()
			await footer?.updateComplete
			await new Promise(r => setTimeout(r, 30))
			return footer
		}

		const sumElementOf = async (fixture: ComponentTestFixture<TestDataGrid>) =>
			(await settle(fixture))?.renderRoot.querySelector<HTMLElement>('mo-data-grid-footer-sum') ?? undefined

		it('should have sums only when a column defines a sumHeading or sum content is slotted', async () => {
			await settle(without)
			expect(without.component.hasSums).toBe(false)

			await settle(withSumHeading)
			expect(withSumHeading.component.hasSums).toBe(true)

			await settle(withSlottedSum)
			expect(withSlottedSum.component.hasSums).toBe(true)
			expect(withSlottedSum.component.renderRoot.querySelector<HTMLSlotElement>('slot[name=sum]')?.assignedElements().length).toBe(1)
		})

		it('should render the column\'s sum of the rendered records in the footer', async () => {
			const sum = await sumElementOf(withSumHeading)

			expect(sum?.getAttribute('heading')).toBe('Total')
			expect(sum?.textContent?.trim()).toContain((50).format())
		})

		it('should ignore non-numeric values in the sum', async () => {
			withSumHeading.component.data = [
				{ ...testData[0]!, balance: 'not a number' as unknown as number },
				{ ...testData[1]!, balance: 100 },
			]

			const sum = await sumElementOf(withSumHeading)

			expect(sum?.textContent?.trim()).toContain((100).format())
		})

		it('should sum only the selected data while a selection exists, marking the sum with the accent color', async () => {
			withSumHeading.component.selectability = DataGridSelectability.Multiple
			await settle(withSumHeading)
			expect((await sumElementOf(withSumHeading))?.style.color.toLowerCase()).toContain('currentcolor')

			withSumHeading.component.select([withSumHeading.component.data[0]!]) // balance: 100
			const sum = await sumElementOf(withSumHeading)

			expect(sum?.textContent?.trim()).toContain((100).format())
			expect(sum?.style.color).toContain('--mo-color-accent')
		})
	})

	describe('Pagination resolution', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		afterEach(() => DataGrid.defaultPagination = undefined)

		it('should not paginate a grid which specifies none', () => {
			expect(fixture.component.resolvedPagination).toBeUndefined()
			expect(fixture.component.hasPagination).toBe(false)
		})

		it('should revive a pagination which is set as a string, as a mode applies it', () => {
			fixture.component.setPagination('pages 100')

			expect(fixture.component.pagination).toBeInstanceOf(DataGridPagination)
			expect(fixture.component.pagination?.toString()).toBe('pages 100')
		})

		it('should fill the strategy of a size-only pagination', () => {
			fixture.component.setPagination(25)

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 25 })
		})

		it('should fill the size of a strategy-only pagination', () => {
			fixture.component.setPagination('pages')

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 'auto' })
		})

		it('should take an unspecified slot from the class default', () => {
			DataGrid.defaultPagination = 'pages 50'

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 50 })
		})

		it('should prefer the specified slots over the class default', () => {
			DataGrid.defaultPagination = 'pages 50'
			fixture.component.setPagination(100)

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 100 })
		})

		it('should accept a class default depending on the grid it is applied to', () => {
			DataGrid.defaultPagination = dataGrid => dataGrid.data.length > 0 ? 'pages 10' : undefined

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 10 })
		})

		it('should cut the rows into a page only while navigating pages explicitly', () => {
			fixture.component.setPagination('pages 2')
			expect(fixture.component.renderDataRecords.length).toBe(2)

			fixture.component.setPagination('scroll 2')
			expect(fixture.component.renderDataRecords.length).toBe(fixture.component.data.length)
		})

		describe('with an intrinsic pagination', () => {
			@component('test-data-grid-with-intrinsic-pagination')
			class DataGridWithIntrinsicPagination extends TestDataGrid {
				protected override get intrinsicPagination(): DataGridPaginationLike | undefined { return 'scroll 10' }
			}

			const intrinsic = new ComponentTestFixture(() => new DataGridWithIntrinsicPagination())

			it('should fall back to a subclass\'s intrinsic pagination when neither property nor class default specify one', () => {
				expect(intrinsic.component.resolvedPagination).toEqual({ strategy: 'scroll', size: 10 })
			})

			it('should let property and class-default slots override intrinsic ones slot-by-slot', () => {
				intrinsic.component.setPagination('pages')

				expect(intrinsic.component.resolvedPagination).toEqual({ strategy: 'pages', size: 10 })

				intrinsic.component.setPagination(undefined)
				DataGrid.defaultPagination = 5

				expect(intrinsic.component.resolvedPagination).toEqual({ strategy: 'scroll', size: 5 })
			})
		})
	})

	describe('Pagination behavior', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		@component('test-data-grid-without-dynamic-page-size')
		class DataGridWithoutDynamicPageSize extends TestDataGrid {
			override get supportsDynamicPageSize() { return false }
		}

		it('should reflect the pagination to its attribute and revive it from the attribute', async () => {
			fixture.component.setPagination('pages 100')
			await fixture.updateComplete

			expect(fixture.component.getAttribute('pagination')).toBe('pages 100')

			fixture.component.setAttribute('pagination', 'scroll 50')
			await fixture.updateComplete

			expect(fixture.component.pagination).toBeInstanceOf(DataGridPagination)
			expect(fixture.component.pagination?.strategy).toBe('scroll')
			expect(fixture.component.pagination?.size).toBe(50)
		})

		it('should navigate to the last valid page when the data shrinks below the current page', async () => {
			fixture.component.setPagination('pages 1')
			fixture.component.setPage(3)
			await fixture.updateComplete
			expect(fixture.component.page).toBe(3)

			fixture.component.setData([fixture.component.data[0]!])
			await fixture.updateComplete
			await new Promise(r => setTimeout(r, 30))

			expect(fixture.component.maxPage).toBe(1)
			expect(fixture.component.page).toBe(1)
		})

		it('should dispatch pageChange for setPage but not when the page property is assigned', async () => {
			fixture.component.setPagination('pages 1')
			await fixture.updateComplete
			const pageChange = vi.spyOn(fixture.component.pageChange, 'dispatch').mockReturnValue(undefined)

			fixture.component.setPage(2)

			expect(pageChange).toHaveBeenCalledExactlyOnceWith(2)

			pageChange.mockClear()
			fixture.component.page = 3
			await fixture.updateComplete

			expect(fixture.component.page).toBe(3)
			expect(pageChange).not.toHaveBeenCalled()
		})

		it('should dispatch paginationChange for setPagination but not when the pagination property is assigned', async () => {
			const paginationChange = vi.spyOn(fixture.component.paginationChange, 'dispatch').mockReturnValue(undefined)

			fixture.component.setPagination('pages 10')

			expect(paginationChange).toHaveBeenCalledTimes(1)
			expect(paginationChange.mock.lastCall![0]?.toString()).toBe('pages 10')

			paginationChange.mockClear()
			fixture.component.pagination = DataGridPagination.from('pages 20')
			await fixture.updateComplete

			expect(fixture.component.resolvedPagination).toEqual({ strategy: 'pages', size: 20 })
			expect(paginationChange).not.toHaveBeenCalled()
		})

		it('should report maxPage and hasNextPage from the data length and page size', async () => {
			fixture.component.setPagination('pages 2')
			await fixture.updateComplete

			expect(fixture.component.dataLength).toBe(3)
			expect(fixture.component.maxPage).toBe(2)
			expect(fixture.component.hasNextPage).toBe(true)

			fixture.component.setPage(2)
			await fixture.updateComplete

			expect(fixture.component.hasNextPage).toBe(false)

			fixture.component.setPagination('pages 10')
			await fixture.updateComplete

			expect(fixture.component.maxPage).toBe(1)
		})

		it('should compute an \'auto\' page size from the scroller height and row height', async () => {
			fixture.component.style.height = '400px'
			fixture.component.setPagination('pages auto')
			fixture.component.rowHeight = 30

			const expectedPageSize = () => {
				const scroller = fixture.component.renderRoot.querySelector('mo-scroller#scroller')!
				const header = fixture.component.renderRoot.querySelector('mo-data-grid-header')!
				return Math.floor((scroller.clientHeight - header.clientHeight) / (fixture.component.rowHeight + 1)) || 1
			}

			// Measured once the resized rows have been observed, which a loaded machine renders late.
			await vi.waitFor(() => expect(fixture.component.pageSize).toBe(expectedPageSize()))
			const smallRows = expectedPageSize()
			expect(smallRows).toBeGreaterThan(5)

			fixture.component.rowHeight = 60

			await vi.waitFor(() => expect(fixture.component.pageSize).toBe(expectedPageSize()))
			expect(expectedPageSize()).toBeLessThan(smallRows)
		})

		it('should fall back to the static default page size where dynamic page size is unsupported', async () => {
			const grid = new DataGridWithoutDynamicPageSize()
			grid.style.height = '400px'
			document.body.appendChild(grid)
			try {
				grid.setPagination('pages auto')
				await grid.updateComplete
				await new Promise(r => setTimeout(r, 30))

				expect(grid.pageSize).toBe(DataGrid.pageSize.value)
			} finally {
				grid.remove()
			}
		})
	})

	describe('Footer presence', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		const expectFooter = async (present: boolean) => {
			await fixture.updateComplete
			await new Promise(r => setTimeout(r, 30))
			expect(fixture.component.hasFooter).toBe(present)
			expect(!!fixture.component.renderRoot.querySelector('mo-data-grid-footer')).toBe(present)
		}

		it('should render the footer only for pagination, sums or exportability', async () => {
			await expectFooter(false)

			fixture.component.setPagination('pages 10')
			await expectFooter(true)

			fixture.component.setPagination(undefined)
			fixture.component.columns = [new DataGridColumn({ heading: 'Balance', dataSelector: 'balance', sumHeading: 'Total' })]
			await expectFooter(true)

			fixture.component.columns = [new DataGridColumn({ heading: 'Balance', dataSelector: 'balance' })]
			await expectFooter(false)

			fixture.component.exportable = true
			await expectFooter(true)
		})
	})

	describe('Appearance', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		it('should not render the header when headerHidden', async () => {
			expect(fixture.component.renderRoot.querySelector('mo-data-grid-header')).not.toBeNull()

			fixture.component.headerHidden = true
			await fixture.updateComplete

			expect(fixture.component.renderRoot.querySelector('mo-data-grid-header')).toBeNull()
		})

		it('should mark every other rendered row while hasAlternatingBackground', async () => {
			fixture.component.hasAlternatingBackground = false
			await fixture.updateComplete
			expect(fixture.component.rows.map(row => row.hasAttribute('data-has-alternating-background'))).toEqual([false, false, false])

			fixture.component.hasAlternatingBackground = true
			await fixture.updateComplete

			expect(fixture.component.rows.map(row => row.hasAttribute('data-has-alternating-background'))).toEqual([false, true, false])
		})

		it('should clamp cellFontSize into [0.8, 1.2] as the cell font-size custom property', async () => {
			const fontSizeOf = async (cellFontSize: number) => {
				fixture.component.cellFontSize = cellFontSize
				await fixture.updateComplete
				return fixture.component.style.getPropertyValue('--mo-data-grid-cell-font-size')
			}

			expect(await fontSizeOf(0.5)).toBe('0.8rem')
			expect(await fontSizeOf(1)).toBe('1rem')
			expect(await fontSizeOf(2)).toBe('1.2rem')
		})

		it('should clamp rowHeight into [30, 60] as the row-height custom property', async () => {
			const rowHeightOf = async (rowHeight: number) => {
				fixture.component.rowHeight = rowHeight
				await fixture.updateComplete
				return fixture.component.style.getPropertyValue('--mo-data-grid-row-height')
			}

			expect(await rowHeightOf(10)).toBe('30px')
			expect(await rowHeightOf(45)).toBe('45px')
			expect(await rowHeightOf(100)).toBe('60px')
		})
	})

	describe('Scroller', () => {
		const scrollerOf = (dataGrid: DataGrid<Person>) => dataGrid['scroller']

		describe('without other scrollers in the shadow root', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should resolve to the scroller containing the content', () => {
				expect(scrollerOf(fixture.component)?.querySelector('#content')).not.toBeNull()
			})
		})

		describe('with another scroller preceding the content', () => {
			const fixture = new ComponentTestFixture<TestDataGridWithLeadingScroller>(
				html`<test-data-grid-with-leading-scroller></test-data-grid-with-leading-scroller>`,
			)

			it('should resolve to the scroller containing the content', () => {
				expect(scrollerOf(fixture.component)?.querySelector('#content')).not.toBeNull()
			})

			it('should not resolve to the preceding scroller', () => {
				const precedingScroller = fixture.component.renderRoot.querySelector('mo-scroller#modebar')

				expect(precedingScroller).not.toBeNull()
				expect(scrollerOf(fixture.component)).not.toBe(precedingScroller as never)
			})

			it('should scroll the rows and not the preceding scroller', () => {
				const scroller = scrollerOf(fixture.component)

				expect(scroller?.contains(fixture.component.rows[0]!)).toBe(true)
			})
		})
	})

	describe('Sticky columns', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		const rendered = async () => {
			const grid = fixture.component
			await grid.updateComplete
			await Promise.all(grid.rows.map(row => row.updateComplete))
			await Promise.all(grid.rows.flatMap(row => row.cells.map(cell => cell.updateComplete)))
		}

		it('should move the sticky cells and headers as a width changes, without re-rendering a row or a cell', async () => {
			const grid = fixture.component
			grid.columns = [
				new DataGridColumn<Person>({ heading: 'Id', dataSelector: 'id', sticky: 'start' }),
				new DataGridColumn<Person>({ heading: 'Name', dataSelector: 'name', sticky: 'start' }),
				new DataGridColumn<Person>({ heading: 'Balance', dataSelector: 'balance' }),
			]
			await rendered()
			await new Promise(r => setTimeout(r, 100))
			await rendered()
			const updates = grid.rows
				.flatMap(row => [row, ...row.cells])
				.map(element => vi.spyOn(element as unknown as { update(...parameters: Array<unknown>): void }, 'update'))
			const nameHeader = grid.renderRoot.querySelector('mo-data-grid-header')!.renderRoot.querySelectorAll('mo-data-grid-column-header')[1]!

			grid.controller.columns.setWidthInPixels('id', 123)

			expect(grid.rows.map(row => row.cells[1]!.style.insetInline)).toEqual(['123px auto', '123px auto', '123px auto'])
			expect(nameHeader.style.insetInline).toBe('123px auto')
			expect(grid.rows[0]!.cells[1]!.getAttribute('data-sticky')).toBe('start')
			await rendered()
			expect(updates.filter(update => update.mock.calls.length > 0)).toEqual([])
		})

		it('should stamp the roles of the header and its column headers', async () => {
			const header = fixture.component.renderRoot.querySelector('mo-data-grid-header')!
			await header.updateComplete

			expect(header.role).toBe('row')
			expect([...header.renderRoot.querySelectorAll('mo-data-grid-column-header')].every(columnHeader => columnHeader.role === 'columnheader')).toBe(true)
		})
	})

	describe('Size anchor', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`
			<test-data-grid>
				<mo-data-grid-column-date heading='Birth date' dataSelector='birthDate'></mo-data-grid-column-date>
			</test-data-grid>
		`)

		it('should size a column by its own content, not by the column generated from the data before the column elements were read', async () => {
			const grid = fixture.component
			await grid.updateComplete
			await Promise.all(grid.rows.map(row => row.updateComplete))
			const cell = grid.rows[0]!.cells[0]!
			await cell.updateComplete

			const anchor = grid.renderRoot.querySelector('#size-anchor > div')!

			expect(anchor.textContent?.trim()).toBe(cell.renderRoot.textContent?.trim())
		})

		describe('while every cell edits', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`
				<test-data-grid editability='always'>
					<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
				</test-data-grid>
			`)

			it('should render the editor of the longest content, as an editor is wider than the content it edits', async () => {
				const grid = fixture.component
				await grid.updateComplete

				const anchor = grid.renderRoot.querySelector('#size-anchor > div')!

				const longest = grid.data.map(person => person.name).reduce((a, b) => b.length > a.length ? b : a)
				expect(anchor.querySelector('mo-field-text')?.value).toBe(longest)
				expect(anchor.closest('[inert]')).not.toBeNull()
			})
		})

		describe('on a refresh', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

			it('should measure a record again only when its value has changed', async () => {
				const grid = fixture.component
				const getContentTemplate = vi.fn((value: string) => html`${value}`)
				grid.columns = [new DataGridColumn<Person, string>({ dataSelector: 'name', getContentTemplate })]
				await grid.updateComplete
				expect(getContentTemplate).toHaveBeenCalled()

				grid.controller.records.invalidate()
				getContentTemplate.mockClear()
				grid['hiddenSizeAnchorRowTemplate']
				expect(getContentTemplate).not.toHaveBeenCalled()

				const [first] = grid.data
				first!.name = 'Johnathan'
				grid.controller.records.invalidate()
				grid['hiddenSizeAnchorRowTemplate']
				expect(getContentTemplate).toHaveBeenCalledExactlyOnceWith('Johnathan', first)

				first!.name = 'John'
			})
		})
	})

	describe('Controller', () => {
		const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid></test-data-grid>`)

		it('should still reach each controller under the name it had before they were composed into one', () => {
			const { controller } = fixture.component

			expect(fixture.component.columnsController).toBe(controller.columns)
			expect(fixture.component.selectionController).toBe(controller.selection)
			expect(fixture.component.sortingController).toBe(controller.sorting)
			expect(fixture.component.contextMenuController).toBe(controller.contextMenu)
			expect(fixture.component.detailsController).toBe(controller.details)
			expect(fixture.component.csvController).toBe(controller.csv)
			expect(fixture.component.reorderabilityController).toBe(controller.reorderability)
			expect(fixture.component.navigabilityController).toBe(controller.navigability)
			expect(fixture.component.recordsController).toBe(controller.records)
			expect(fixture.component.virtualizationController).toBe(controller.virtualization)
		})
	})

	describe('Column tracks', () => {
		const fixture = new ComponentTestFixture<DataGrid<{ a: number, b: number }>>(html`
			<mo-data-grid .data=${[{ a: 1, b: 2 }]}>
				<mo-data-grid-column-number heading='A' dataSelector='a'></mo-data-grid-column-number>
				<mo-data-grid-column-number heading='B' dataSelector='b' width='50px'></mo-data-grid-column-number>
			</mo-data-grid>
		`)

		const tracks = async () => {
			await fixture.updateComplete
			await new Promise(r => setTimeout(r, 30))
			await fixture.updateComplete
			return fixture.component.renderRoot.querySelector('#content')?.getAttribute('columns') ?? ''
		}

		const dataTrackCount = (value: string) => value.match(/\[data\]/g)?.length ?? 0

		it('should provide a named track per visible column and none for hidden ones, as a zero track would still render a gap', async () => {
			const value = await tracks()

			expect(dataTrackCount(value)).toBe(2)
			expect(value).toContain('[data] max-content')
			expect(value).toContain('[data] 50px')
			expect(value).toContain('[padding] 1fr')
			expect(value).toContain('[actions]')

			fixture.component.columns.find(c => c.dataSelector === 'b')!.hide()
			const hidden = await tracks()

			expect(dataTrackCount(hidden)).toBe(1)
			expect(hidden).not.toContain('50px')
		})

		it('should include the selection, details and reorder tracks only while the corresponding feature is active', async () => {
			const initial = await tracks()
			expect(initial).not.toContain('[selection]')
			expect(initial).not.toContain('[details]')
			expect(initial).not.toContain('[order]')

			fixture.component.selectability = DataGridSelectability.Multiple
			expect(await tracks()).toContain('[selection]')

			fixture.component.getRowDetailsTemplate = () => html`<div>Details</div>`
			expect(await tracks()).toContain('[details]')

			fixture.component.getRowDetailsTemplate = undefined
			fixture.component.reorderability = true
			const reorderable = await tracks()

			expect(reorderable).toContain('[order]')
			expect(reorderable).not.toContain('[details]')
		})

		it('should lay out the tracks of a grid which first rendered outside the flat tree, such as slotted into a host yet to render its slot', async () => {
			const host = document.createElement('div')
			const root = host.attachShadow({ mode: 'open' })
			const grid = document.createElement('mo-data-grid') as DataGrid<{ a: number, b: number }>
			grid.selectability = DataGridSelectability.Multiple
			grid.data = [{ a: 1, b: 2 }]
			const column = document.createElement('mo-data-grid-column-number')
			Object.assign(column, { heading: 'A', dataSelector: 'a', width: '50px' })
			grid.append(column)
			host.append(grid)
			document.body.append(host)
			try {
				await grid.updateComplete
				await new Promise(r => setTimeout(r, 30))
				await grid.updateComplete

				root.append(document.createElement('slot'))
				await new Promise(requestAnimationFrame)

				const tracks = getComputedStyle(grid.renderRoot.querySelector('#content')!).gridTemplateColumns
				expect(tracks).toMatch(/^\[selection\] 40px \[data\] 50px \[padding\] [\d.]+px \[actions\] 28px/)
			} finally {
				host.remove()
			}
		})
	})

	describe('Height', () => {
		const people = (count: number): Array<Person> => Array.from({ length: count }, (_, i) => ({ id: i, name: `Person ${i}`, birthDate: new DateTime(2000, 0, 0), balance: i }))
		const settle = () => new Promise(r => setTimeout(r, 60))
		const scrollerOf = (grid: DataGrid<Person>) => grid.renderRoot.querySelector('mo-scroller#scroller')!
		const rowsHeight = (grid: DataGrid<Person>) => grid.rows.length * (grid.rowHeight + 1)

		describe('as tall as its rows where the container gives it no height', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid .data=${people(20)}></test-data-grid>`)

			it('should not scroll its rows', async () => {
				await settle()
				const scroller = scrollerOf(fixture.component)
				expect(scroller.scrollHeight).toBe(scroller.clientHeight)
				expect(fixture.component.offsetHeight).toBeGreaterThanOrEqual(rowsHeight(fixture.component))
			})

			it('should not scroll its rows by what overhangs the last one, such as a checkbox\'s touch target', async () => {
				const grid = document.createElement('mo-data-grid') as DataGrid<{ active: boolean }>
				render(html`<mo-data-grid-column-boolean heading='Active' dataSelector='active'></mo-data-grid-column-boolean>`, grid)
				grid.editability = DataGridEditability.Always
				grid.data = [{ active: true }, { active: false }]
				document.body.append(grid)
				try {
					await grid.updateComplete
					await settle()
					const scroller = scrollerOf(grid as any)
					expect(grid.rows[0]!.renderRoot.querySelector('mo-data-grid-cell')!.renderRoot.querySelector('mo-checkbox')).not.toBeNull()
					expect(scroller.scrollHeight).toBe(scroller.clientHeight)
				} finally {
					grid.remove()
				}
			})

			it('should grow with its rows', async () => {
				await settle()
				const height = fixture.component.offsetHeight

				fixture.component.setData(people(40))
				await fixture.updateComplete
				await settle()

				expect(fixture.component.offsetHeight).toBeGreaterThanOrEqual(height + 20 * (fixture.component.rowHeight + 1) - 1)
			})

			it('should page as many rows as the static page size, as their space is no measure of how many fit', async () => {
				fixture.component.setPagination('pages auto')
				await fixture.updateComplete
				await settle()
				await fixture.updateComplete

				expect(fixture.component.pageSize).toBe(DataGrid.pageSize.value)
				expect(fixture.component.rows.length).toBe(Math.min(DataGrid.pageSize.value, 20))
			})
		})

		describe('constrained to the height its container gives it', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid .data=${people(50)} style='height: 300px'></test-data-grid>`)

			it('should take that height and scroll its rows', async () => {
				await settle()
				const scroller = scrollerOf(fixture.component)
				expect(fixture.component.offsetHeight).toBe(300)
				expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
			})

			it('should shrink below its rows in a flex container of a definite size', async () => {
				const container = document.createElement('div')
				container.style.cssText = 'display: flex; flex-direction: column; height: 400px'
				const sibling = document.createElement('div')
				sibling.style.cssText = 'height: 100px; flex-shrink: 0'
				container.append(sibling, fixture.component)
				fixture.component.style.height = ''
				document.body.appendChild(container)
				try {
					await fixture.updateComplete
					await settle()
					expect(fixture.component.offsetHeight).toBe(300)
					expect(scrollerOf(fixture.component).scrollHeight).toBeGreaterThan(scrollerOf(fixture.component).clientHeight)
				} finally {
					container.remove()
				}
			})

			it('should page as many rows as fit a maximum height without oscillating', async () => {
				fixture.component.style.height = ''
				fixture.component.style.maxHeight = '400px'
				fixture.component.setPagination('pages auto')
				await fixture.updateComplete
				await settle()
				await fixture.updateComplete
				await settle()

				const pageSize = fixture.component.pageSize
				expect(pageSize).toBeGreaterThan(1)
				expect(pageSize).toBeLessThan(DataGrid.pageSize.value)
				expect(fixture.component.offsetHeight).toBeLessThanOrEqual(400)

				await settle()
				await fixture.updateComplete
				expect(fixture.component.pageSize).toBe(pageSize)
				expect(fixture.component.rows.length).toBe(pageSize)
			})
		})

		describe('automatic page size', () => {
			const fit = (grid: DataGrid<Person>) => {
				const header = grid.renderRoot.querySelector('mo-data-grid-header')!
				return Math.floor((scrollerOf(grid).clientHeight - header.clientHeight) / (grid.rowHeight + 1))
			}

			const connect = async (grid: TestDataGrid, run: (grid: TestDataGrid) => Promise<void>) => {
				document.body.appendChild(grid)
				try {
					await run(grid)
				} finally {
					grid.remove()
				}
			}

			it('should page the static page size until the grid has been measured, and as many rows as fit afterwards', () => connect(new TestDataGrid(), async grid => {
				grid.data = people(50)
				grid.setPagination('pages')
				grid.style.height = '400px'
				await grid.updateComplete

				expect(grid.pageSize).toBe(DataGrid.pageSize.value)

				await settle()
				await grid.updateComplete

				expect(grid.pageSize).toBe(fit(grid))
				expect(grid.pageSize).toBeLessThan(DataGrid.pageSize.value)
			}))

			it('should not measure the layout when the page size is read', () => connect(new TestDataGrid(), async grid => {
				grid.data = people(50)
				grid.setPagination('pages')
				grid.style.height = '400px'
				await grid.updateComplete
				await settle()
				const clientHeight = vi.spyOn(scrollerOf(grid), 'clientHeight', 'get')

				void grid.pageSize
				void grid.pageSize

				expect(clientHeight).not.toHaveBeenCalled()
			}))

			it('should not measure a grid which does not page automatically', () => connect(new TestDataGrid(), async grid => {
				grid.data = people(50)
				grid.style.height = '400px'
				await grid.updateComplete
				await settle()

				expect(grid['pageSizeController'].automatic).toBeUndefined()
			}))

			it('should not take the minimum height of an empty grid for a height its container gives it', () => connect(new TestDataGrid(), async grid => {
				grid.data = []
				grid.setPagination('pages')
				await grid.updateComplete
				await settle()

				grid.setData(people(40))
				await grid.updateComplete
				await settle()
				await grid.updateComplete

				expect(grid.pageSize).toBe(DataGrid.pageSize.value)
				expect(grid.rows.length).toBe(DataGrid.pageSize.value)
			}))
		})

		describe('virtualization where the document scrolls the grid', () => {
			const fixture = new ComponentTestFixture<TestDataGrid>(html`<test-data-grid .data=${people(500)}></test-data-grid>`)

			it('should leave the rows far below the viewport without cells', async () => {
				await settle()
				await settle()
				const rows = fixture.component.rows
				expect(rows.length).toBe(500)
				expect(rows[0]!.renderRoot.querySelector('mo-data-grid-cell')).not.toBeNull()
				expect(rows.at(-1)!.renderRoot.querySelector('mo-data-grid-cell')).toBeNull()
			})

			it('should render the rows scrolled into the viewport', async () => {
				await settle()
				const lastRow = fixture.component.rows.at(-1)!
				expect(lastRow.renderRoot.querySelector('mo-data-grid-cell')).toBeNull()

				lastRow.scrollIntoView()
				await settle()
				await settle()

				expect(lastRow.renderRoot.querySelector('mo-data-grid-cell')).not.toBeNull()
				window.scrollTo(0, 0)
			})
		})
	})
})
