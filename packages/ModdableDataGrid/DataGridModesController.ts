import { equals } from '@a11d/equals'
import { DataGridPersistenceController } from '@3mo/data-grid'
import { type FetchableDataGridParametersType } from '@3mo/fetchable-data-grid'
import { type ModdableDataGrid, ModdableDataGridMode, ModdableDataGridModeColumn } from './index.js'

/**
 * Persists a moddable data grid as modes: the persisted state grows by the sorting, pagination and parameters,
 * there are many of them, the selected one is the state the data grid follows, and none is saved until its user says so.
 */
export class DataGridModesController<TData, TParameters extends FetchableDataGridParametersType> extends DataGridPersistenceController<TData> {
	override readonly dataGridKey = `ModdableDataGrid.${this.host.tagName.toLowerCase()}`

	private _defaultMode?: ModdableDataGridMode<TData, TParameters>
	get defaultMode() { return this._defaultMode }

	protected declare stored?: ModdableDataGridMode<TData, TParameters>
	get selectedMode() { return this.stored }

	private _modes = new Array<ModdableDataGridMode<TData, TParameters>>()
	get modes() { return this._modes }

	get archivedModes() {
		return this.modes.filter(m => m.archived)
	}

	get visibleModes() {
		return this.modes.filter(m => !m.archived || m.id === this.selectedMode?.id)
	}

	protected override get adapter() {
		return this.host.modesAdapter
	}

	/** `confirmDeletion` runs the deletion once it is confirmed, and not at all otherwise. */
	constructor(override readonly host: ModdableDataGrid<TData, TParameters, any>, private readonly options?: {
		readonly confirmDeletion?: (mode: ModdableDataGridMode<TData, TParameters>, deletion: () => Promise<void>) => Promise<unknown>
	}) {
		super(host)
		this.host.fetcherController.disabled = true
	}

	override hostUpdated() {
		if (!this._defaultMode && !!this.host.columns.length) {
			this._defaultMode = this.host.currentMode!.clone()
		}
	}

	override async hostConnected() {
		await super.hostConnected()
		this.host.fetcherController.disabled = false
		this.host.requestFetch()
	}

	protected override async fetch() {
		await this.fetchAll()
		await this.fetchSelected()
		this.host.requestUpdate()
	}

	private async fetchAll() {
		const modes = await this.adapter.getAll(this.dataGridKey)
		// Presented by the modes' own indices. The unindexed — created before any reorder, or stored
		// by an older version — keep the adapter's order at the start, where a new mode is expected.
		this._modes = [...modes].sort((a, b) => (a.index ?? -1) - (b.index ?? -1))
	}

	private async fetchSelected() {
		const selectedModeId = await this.adapter.getSelectedId(this.dataGridKey)
		await this.set(this._modes.find(m => m.id === selectedModeId))
	}

	async set(mode: ModdableDataGridMode<TData, TParameters> | undefined) {
		await this.adapter.setSelectedId(this.dataGridKey, mode?.id)
		this.stored = mode
		this.host.modeChange.dispatch(mode)
		const applied = this.selectedMode ?? this.defaultMode
		if (applied) {
			this.apply(applied)
		}
	}

	/**
	 * Moves a mode to the given index within {@link modes}, then persists the new order by saving
	 * every mode whose {@link ModdableDataGridMode.index} it changed — the order is data on the
	 * modes themselves, so no adapter has to know reordering exists. The modes move at once rather
	 * than once the adapter acknowledges, so a dropped view settles in the frame it is released in.
	 */
	async move(mode: ModdableDataGridMode<TData, TParameters>, index: number) {
		const modes = [...this._modes]
		const from = modes.findIndex(m => m.id === mode.id)
		if (from === -1 || from === index) {
			return
		}
		modes.splice(index, 0, ...modes.splice(from, 1))
		const changed = modes.filter((mode, index) => mode.index !== index)
		modes.forEach((mode, index) => mode.index = index)
		this._modes = modes
		this.host.requestUpdate()
		// One at a time: a read-modify-write adapter — IndexedDb being one — loses writes to itself
		// when the changed modes race each other.
		for (const mode of changed) {
			await super.save(mode)
		}
	}

	override async save(mode: ModdableDataGridMode<TData, TParameters>) {
		await super.save(mode)
		await this.fetch()
	}

	override async delete(mode: ModdableDataGridMode<TData, TParameters>) {
		const deletion = async () => {
			if (this.selectedMode?.id === mode.id) {
				this.set(undefined)
			}
			await super.delete(mode)
			await this.fetch()
		}
		await (this.options?.confirmDeletion?.(mode, deletion) ?? deletion())
	}

	/** A mode is saved when its user says so. */
	protected override autosave() { }

	/** The state of the data grid as a mode: the selected one with what its user has changed, or a new one. */
	override read() {
		const { id, name, index, archived } = this.selectedMode ?? {}
		return new ModdableDataGridMode<TData, TParameters>({
			id, name, index, archived,
			columns: super.read().columns?.map(c => new ModdableDataGridModeColumn<TData>(c)),
			pagination: this.host.pagination?.toString(),
			parameters: structuredClone(this.host.parameters) ?? {} as TParameters,
			sorting: structuredClone(this.host.sorting) ?? [],
		})
	}

	override apply(mode: ModdableDataGridMode<TData, TParameters>) {
		const clone = mode.clone()
		super.apply(clone)
		this.host.sort(clone.sorting ?? [])
		this.host.setPagination(clone.pagination)
		this.host.setParameters(clone.parameters ?? {} as TParameters)
	}

	/** Whether re-applying the selected mode would change anything. */
	override get hasUnsavedChanges() {
		const mode = this.selectedMode
		return !!mode && (super.hasUnsavedChanges || !this.read().with({ columns: undefined })[equals](mode.with({ columns: undefined })))
	}
}
