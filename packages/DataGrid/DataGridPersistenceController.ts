import { Controller } from '@a11d/lit'
import { Throttler } from '@3mo/throttler'
import localForage from 'localforage'
import { type DataGrid } from './DataGrid.js'
import { type DataGridColumnModification } from './controller/index.js'

/** What a data grid remembers, kept under its id. */
export type DataGridPersistedState<TData> = {
	readonly id: string
	readonly columns?: ReadonlyArray<DataGridColumnModification<TData>>
}

/** Keeps what data grids remember. The modes adapter of the moddable data grids is one as it is. */
export interface DataGridPersistenceAdapter<TData> {
	get(dataGridKey: string, id: string): Promise<DataGridPersistedState<TData> | undefined>
	save(dataGridKey: string, state: DataGridPersistedState<TData>): Promise<unknown>
	delete(dataGridKey: string, state: DataGridPersistedState<TData>): Promise<unknown>
}

class IndexedDbAdapter<TData> implements DataGridPersistenceAdapter<TData> {
	async get(dataGridKey: string, id: string) {
		return await localForage.getItem<DataGridPersistedState<TData>>(`${dataGridKey}.${id}`) ?? undefined
	}

	save(dataGridKey: string, state: DataGridPersistedState<TData>) {
		return localForage.setItem(`${dataGridKey}.${state.id}`, state)
	}

	delete(dataGridKey: string, state: DataGridPersistedState<TData>) {
		return localForage.removeItem(`${dataGridKey}.${state.id}`)
	}
}

/**
 * Remembers the columns a user has changed in a data grid: their order, widths, visibility and stickiness.
 *
 * ```ts
 * readonly persistence = new DataGridPersistenceController<Person>(this)
 * ```
 *
 * The changes are saved as they are made, applied the next time,
 * and deleted once the columns are back to what the code defines.
 */
export class DataGridPersistenceController<TData> extends Controller implements EventListenerObject {
	/** The id the adapter receives the state under. */
	static readonly defaultId = 'default'

	/** Keeps the state in the browser's IndexedDB until replaced. */
	static defaultAdapter: Constructor<DataGridPersistenceAdapter<any>> = IndexedDbAdapter

	readonly dataGridKey: string

	private readonly throttler = new Throttler(500)
	private fallbackAdapter?: DataGridPersistenceAdapter<TData>
	private fetched = false

	/** The state the data grid follows: the one fetched or saved last. */
	protected stored?: DataGridPersistedState<TData>

	constructor(override readonly host: DataGrid<TData, any>, private readonly storage?: {
		/** Identifies the data grid in the adapter. Defaults to the tag of the host. */
		readonly key?: string
		/** Defaults to one of `DataGridPersistenceController.defaultAdapter`. */
		readonly adapter?: DataGridPersistenceAdapter<TData>
	}) {
		super(host)
		this.dataGridKey = `DataGrid.${storage?.key ?? host.tagName.toLowerCase()}`
	}

	protected get adapter(): DataGridPersistenceAdapter<TData> {
		return this.storage?.adapter
			?? (this.fallbackAdapter ??= new DataGridPersistenceController.defaultAdapter() as DataGridPersistenceAdapter<TData>)
	}

	private get columns() {
		return this.host.controller.columns.columns
	}

	/** The state of the data grid as it is. */
	protected read(): DataGridPersistedState<TData> {
		return {
			id: DataGridPersistenceController.defaultId,
			columns: !this.columns.modifications.length ? undefined : this.columns.modifications.map(c => ({ ...c })),
		}
	}

	/** Makes the data grid take the given state. */
	protected apply(state: DataGridPersistedState<TData>) {
		this.columns.modifications.set(state.columns?.map(c => ({ ...c })))
	}

	/** Whether the data grid has left the state it follows. */
	protected get hasUnsavedChanges() {
		return !this.columns.composesTo(this.stored?.columns ?? [])
	}

	protected async fetch() {
		this.stored = await this.adapter.get(this.dataGridKey, DataGridPersistenceController.defaultId)
		if (this.stored) {
			this.apply(this.stored)
		}
	}

	// Listens as itself, as Lit connects a controller while it constructs when its host is already connected.
	override async hostConnected() {
		this.host.addEventListener('columnsChange', this)
		await this.saving
		await this.fetch()
		this.fetched = true
	}

	override hostDisconnected() {
		this.host.removeEventListener('columnsChange', this)
		this.autosave()
	}

	async handleEvent() {
		await this.throttler.throttle()
		this.autosave()
	}

	/** Saves what the user has changed, and deletes it once nothing is changed anymore. */
	protected autosave() {
		if (!this.fetched || !this.hasUnsavedChanges) {
			return
		}
		const previous = this.stored
		this.stored = this.columns.modified ? this.read() : undefined;
		(this.stored ? this.save(this.stored) : this.delete(previous!)).catch(() => undefined)
	}

	/** One write at a time, as a read-modify-write adapter loses writes to itself otherwise. */
	private saving = Promise.resolve<unknown>(undefined)

	private write(action: () => Promise<unknown>) {
		const written = this.saving.then(action)
		this.saving = written.catch(() => undefined)
		return written
	}

	protected save(state: DataGridPersistedState<TData>) {
		return this.write(() => this.adapter.save(this.dataGridKey, state))
	}

	protected delete(state: DataGridPersistedState<TData>) {
		return this.write(() => this.adapter.delete(this.dataGridKey, state))
	}
}
