import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import localForage from 'localforage'
import { DataGrid, DataGridPersistenceController, type DataGridPersistedState, type DataGridPersistenceAdapter } from './index.js'

type Person = { id: number, name: string, age: number }
type State = DataGridPersistedState<Person>

/** Hands out and keeps copies, as an adapter storing the states elsewhere does. */
class Adapter implements DataGridPersistenceAdapter<Person> {
	states = new Array<State>()
	writes = 0

	get = (_: string, id: string) => Promise.resolve(structuredClone(this.states.find(s => s.id === id)))
	save = (_: string, state: State) => {
		this.writes++
		this.states = [...this.states.filter(s => s.id !== state.id), structuredClone(state)]
		return Promise.resolve()
	}
	delete = (_: string, state: State) => {
		this.writes++
		this.states = this.states.filter(s => s.id !== state.id)
		return Promise.resolve()
	}
}

class TestPersistenceDataGrid extends DataGrid<Person> {
	readonly adapter = new Adapter()
	readonly persistence = new DataGridPersistenceController<Person>(this, { adapter: this.adapter })

	override data = [{ id: 1, name: 'Ada', age: 36 }]

	protected override get columnsTemplate() {
		return html`
			<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>
			<mo-data-grid-column-number heading='Age' dataSelector='age'></mo-data-grid-column-number>
		`
	}
}

customElements.define('test-persistence-data-grid', TestPersistenceDataGrid)

class TestLocalPersistenceDataGrid extends DataGrid<Person> {
	readonly persistence = new DataGridPersistenceController<Person>(this)

	protected override get columnsTemplate() {
		return html`<mo-data-grid-column-text heading='Name' dataSelector='name'></mo-data-grid-column-text>`
	}
}

customElements.define('test-local-persistence-data-grid', TestLocalPersistenceDataGrid)

const storedColumns = (): State => ({
	id: DataGridPersistenceController.defaultId,
	columns: [{ dataSelector: 'age', width: '200px' }, { dataSelector: 'name' }],
})

const settle = () => new Promise(resolve => setTimeout(resolve))

const fixtureWith = (states = new Array<State>()) => {
	const fixture = new ComponentTestFixture(() => {
		const dataGrid = new TestPersistenceDataGrid()
		dataGrid.adapter.states = states
		return dataGrid
	})
	beforeEach(settle)
	return fixture
}

const column = (dataGrid: DataGrid<Person>, dataSelector: KeyPath.Of<Person>) => dataGrid.columns.find(c => c.dataSelector === dataSelector)!

describe('DataGridPersistenceController', () => {
	describe('with nothing stored', () => {
		const fixture = fixtureWith()

		it('should store nothing while the columns stay as defined', async () => {
			fixture.component.controller.columns.columns.update()

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.writes).toBe(0)
		})

		it('should save a change by itself', async () => {
			column(fixture.component, 'age').modify({ width: '200px' })

			await vi.waitFor(() => expect(fixture.component.adapter.states).toHaveLength(1))

			const [state] = fixture.component.adapter.states
			expect(state!.id).toBe(DataGridPersistenceController.defaultId)
			expect(state!.columns?.find(c => c.dataSelector === 'age')?.width).toBe('200px')
		})

		it('should save the last of several changes by itself', async () => {
			column(fixture.component, 'age').modify({ width: '200px' })
			await settle()
			column(fixture.component, 'age').modify({ width: '300px' })

			await vi.waitFor(() => expect(fixture.component.adapter.states[0]?.columns?.find(c => c.dataSelector === 'age')?.width).toBe('300px'), { timeout: 2000 })
		})

		it('should save a pending change when the data grid is disconnected', async () => {
			column(fixture.component, 'age').modify({ width: '200px' })
			await settle()
			column(fixture.component, 'age').modify({ hidden: true })

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.states[0]!.columns?.find(c => c.dataSelector === 'age')?.hidden).toBe(true)
		})

		it('should save several changes in a row only once', async () => {
			column(fixture.component, 'age').modify({ width: '200px' })
			column(fixture.component, 'age').modify({ width: '300px' })

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.writes).toBe(1)
			expect(fixture.component.adapter.states[0]!.columns?.find(c => c.dataSelector === 'age')?.width).toBe('300px')
		})
	})

	describe('with stored columns', () => {
		const fixture = fixtureWith([storedColumns()])

		it('should apply them', () => {
			expect(fixture.component.columns.map(({ dataSelector, width }) => ({ dataSelector, width }))).toEqual([
				{ dataSelector: 'age', width: '200px' },
				{ dataSelector: 'name', width: 'max-content' },
			])
		})

		it('should not save them again while the columns stay as stored', async () => {
			fixture.component.controller.columns.columns.update()

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.writes).toBe(0)
		})

		it('should save a further change', async () => {
			column(fixture.component, 'name').modify({ hidden: true })

			fixture.component.remove()
			await settle()

			const [state] = fixture.component.adapter.states
			expect(fixture.component.adapter.writes).toBe(1)
			expect(fixture.component.adapter.states).toHaveLength(1)
			expect(state!.columns?.find(c => c.dataSelector === 'name')?.hidden).toBe(true)
			expect(state!.columns?.find(c => c.dataSelector === 'age')?.width).toBe('200px')
		})

		it('should delete them once the columns are back as defined', async () => {
			fixture.component.controller.columns.columns.modifications.set()

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.states).toEqual([])
		})
	})

	describe('with an adapter which takes its time', () => {
		const fixture = fixtureWith()

		it('should write one change after the other', async () => {
			let writing = 0
			let overlappingWrites = 0
			const { save } = fixture.component.adapter
			fixture.component.adapter.save = async (...parameters) => {
				overlappingWrites += writing
				writing++
				await settle()
				writing--
				return save(...parameters)
			}

			column(fixture.component, 'age').modify({ width: '200px' })
			fixture.component.remove()
			document.body.append(fixture.component)
			column(fixture.component, 'age').modify({ width: '300px' })
			fixture.component.remove()

			await vi.waitFor(() => expect(fixture.component.adapter.writes).toBe(2))
			expect(overlappingWrites).toBe(0)
			expect(fixture.component.adapter.states[0]!.columns?.find(c => c.dataSelector === 'age')?.width).toBe('300px')
		})
	})

	describe('while the stored columns are on their way', () => {
		const fixture = new ComponentTestFixture(() => {
			const dataGrid = new TestPersistenceDataGrid()
			dataGrid.adapter.get = () => new Promise(() => undefined)
			return dataGrid
		})

		beforeEach(settle)

		it('should not save over them', async () => {
			column(fixture.component, 'age').modify({ hidden: true })

			fixture.component.remove()
			await settle()

			expect(fixture.component.adapter.writes).toBe(0)
		})
	})

	describe('without an adapter', () => {
		const storageKey = 'DataGrid.test-local-persistence-data-grid.default'
		const fixture = new ComponentTestFixture(() => new TestLocalPersistenceDataGrid())

		beforeEach(settle)
		afterEach(() => localForage.removeItem(storageKey))

		it('should keep the columns in IndexedDB under the tag of the data grid', async () => {
			column(fixture.component, 'name').modify({ width: '200px' })
			fixture.component.remove()

			await vi.waitFor(async () => expect(await localForage.getItem(storageKey)).toEqual({
				id: DataGridPersistenceController.defaultId,
				columns: [{ dataSelector: 'name', width: '200px' }],
			}))
		})

		it('should delete them from there once the columns are back as defined', async () => {
			column(fixture.component, 'name').modify({ width: '200px' })
			fixture.component.remove()
			await vi.waitFor(async () => expect(await localForage.getItem(storageKey)).not.toBeNull())

			document.body.append(fixture.component)
			await vi.waitFor(() => expect(column(fixture.component, 'name').width).toBe('200px'))
			await settle()
			fixture.component.controller.columns.columns.modifications.set()
			fixture.component.remove()

			await vi.waitFor(async () => expect(await localForage.getItem(storageKey)).toBeNull())
		})
	})
})
