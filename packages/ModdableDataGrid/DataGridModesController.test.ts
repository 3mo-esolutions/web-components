import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { DataGridSortingStrategy } from '@3mo/data-grid'
import { ModdableDataGrid, ModdableDataGridMode, ModdableDataGridModeColumn, type ModdableDataGridModesAdapter } from './index.js'

type Person = { name: string, age: number }
type Parameters = { date?: Date }
type Mode = ModdableDataGridMode<Person, Parameters>

class ModesAdapter implements ModdableDataGridModesAdapter<Person, Parameters> {
	modes = new Array<Mode>()
	writing = 0
	overlappingWrites = 0

	getAll = () => Promise.resolve(this.modes)
	get = () => Promise.resolve(undefined)
	save = async (_: string, mode: Mode) => {
		this.overlappingWrites += this.writing
		this.writing++
		await new Promise(resolve => setTimeout(resolve))
		this.writing--
		return mode
	}
	delete = () => Promise.resolve()
	getSelectedId = () => Promise.resolve(undefined)
	setSelectedId = () => Promise.resolve()
}

class TestModesControllerDataGrid extends ModdableDataGrid<Person, Parameters> {
	override fetch = () => Promise.resolve([{ name: 'Ada', age: 36 }])
	override modesAdapter = new ModesAdapter()
	override parameters = {}

	protected override get columnsTemplate() {
		return html`
			<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
			<mo-data-grid-column-number heading='Age' dataSelector='age'></mo-data-grid-column-number>
		`
	}
}

customElements.define('test-modes-controller-data-grid', TestModesControllerDataGrid)

describe('DataGridModesController', () => {
	const fixture = new ComponentTestFixture(() => new TestModesControllerDataGrid())

	beforeEach(() => new Promise(resolve => setTimeout(resolve)))

	const mode = (init?: Partial<Mode>) => new ModdableDataGridMode<Person, Parameters>({ name: 'Test', ...init })

	describe('apply', () => {
		it('should apply the sorting, pagination, parameters and columns of the mode', () => {
			const sort = vi.spyOn(fixture.component, 'sort')
			const setPagination = vi.spyOn(fixture.component, 'setPagination')

			fixture.component.modesController.apply(mode({
				parameters: { date: '2021-01-01T00:00:00.000Z' as never },
				sorting: [{ selector: 'name', strategy: DataGridSortingStrategy.Ascending }],
				pagination: 100 as never,
				columns: [new ModdableDataGridModeColumn({ dataSelector: 'age', width: '100px', hidden: true, sticky: 'start' })],
			}))

			expect(fixture.component.parameters).toEqual({ date: new Date('2021-01-01') })
			expect(sort).toHaveBeenCalledWith([{ selector: 'name', strategy: DataGridSortingStrategy.Ascending }])
			expect(setPagination).toHaveBeenCalledWith('100')
			expect([...fixture.component.controller.columns.columns.modifications]).toEqual([{ dataSelector: 'age', width: '100px', hidden: true, sticky: 'start' }])
		})

		it('should not hand the parameters or the columns of the mode to the data grid by reference', () => {
			const applied = mode({
				parameters: { date: new Date('2021-01-01') },
				columns: [new ModdableDataGridModeColumn({ dataSelector: 'age', width: '100px' })],
			})

			fixture.component.modesController.apply(applied)

			expect(fixture.component.parameters).not.toBe(applied.parameters)
			expect(fixture.component.controller.columns.columns.modifications[0]).not.toBe(applied.columns![0])
		})

		it('should clear the column modifications when the mode has no columns', () => {
			fixture.component.controller.columns.columns.modify('age', { hidden: true })

			fixture.component.modesController.apply(mode())

			expect(fixture.component.controller.columns.columns.modifications.length).toBe(0)
		})
	})

	describe('read', () => {
		it('should read the state of the data grid as a new mode while none is selected', () => {
			fixture.component.controller.columns.columns.modify('age', { width: '200px' })

			const read = fixture.component.modesController.read()

			expect(read).toBeInstanceOf(ModdableDataGridMode)
			expect(read.name).toBeUndefined()
			expect(read.columns).toEqual([{ dataSelector: 'name' }, { dataSelector: 'age', width: '200px' }])
			expect(read.columns![0]).toBeInstanceOf(ModdableDataGridModeColumn)
		})

		it('should read no columns while none are modified', () => {
			expect(fixture.component.modesController.read().columns).toBeUndefined()
		})

		it('should read the selected mode with what its user has changed', async () => {
			const selected = mode({ id: 'view', name: 'View', index: 2 })
			await fixture.component.modesController.set(selected)
			fixture.component.controller.columns.columns.modify('age', { hidden: true })

			const read = fixture.component.modesController.read()

			expect(read).toMatchObject({ id: 'view', name: 'View', index: 2 })
			expect(read.columns?.find(c => c.dataSelector === 'age')?.hidden).toBe(true)
		})
	})

	describe('move', () => {
		const fixture = new ComponentTestFixture(() => {
			const dataGrid = new TestModesControllerDataGrid()
			dataGrid.modesAdapter.modes = ['a', 'b', 'c'].map(id => mode({ id, name: id }))
			return dataGrid
		})

		beforeEach(() => new Promise(resolve => setTimeout(resolve)))

		it('should save the modes whose index changed one at a time', async () => {
			const save = vi.spyOn(fixture.component.modesAdapter, 'save')
			const { modesController } = fixture.component

			await modesController.move(modesController.modes[0]!, 2)

			expect(save.mock.calls.map(([, mode]) => `${mode.id}:${mode.index}`)).toEqual(['b:0', 'c:1', 'a:2'])
			expect(fixture.component.modesAdapter.overlappingWrites).toBe(0)
		})
	})

	describe('saving', () => {
		it('should not save a selected mode by itself, however its columns change', async () => {
			const save = vi.spyOn(fixture.component.modesAdapter, 'save')
			await fixture.component.modesController.set(mode({ id: 'view' }))

			fixture.component.controller.columns.columns.modify('age', { hidden: true })
			fixture.component.remove()
			await new Promise(resolve => setTimeout(resolve))

			expect(fixture.component.hasUnsavedChanges).toBe(true)
			expect(save).not.toHaveBeenCalled()
		})
	})
})
