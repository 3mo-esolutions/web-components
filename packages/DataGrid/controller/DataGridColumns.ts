import { type DataGridColumn } from './DataGridColumn.js'
import { ArrayLikeView } from './ArrayLikeView.js'
import { DataGridColumnModifications } from './DataGridColumnModifications.js'
import { type DataGridColumnModification } from './DataGridColumnModification.js'

type DataGridColumnsInit<TData> = {
	/** Called for each composed column, so that the data grid can attach itself to it */
	readonly prepare?: (column: DataGridColumn<TData>) => void
	/** Called whenever the columns have been composed anew */
	readonly updated?: () => void
}

/**
 * The columns of a data grid, composed as `columns = modifications ⊗ definitions`:
 *
 * - `definitions` — which columns exist and how they present by default, as the host gives them.
 * - `modifications` — the intent about their order and presentation. @see DataGridColumnModifications
 *
 * The columns are composed by applying the modifications onto the definitions they know, in their
 * order, followed by the definitions no modification mentions. Modifications without a definition —
 * e.g. of a saved view's column whose element has not rendered yet — are skipped while kept, so
 * they take effect as soon as their definition appears.
 *
 * The object *is* its composed columns, being iterable and array-like. Both layers stay separately
 * owned, so a definition change can never overwrite an expressed intent and vice versa. Columns are
 * composed anew whenever either layer changes, so they are never stale and never stored twice.
 */
export class DataGridColumns<TData> extends ArrayLikeView<DataGridColumn<TData>> {
	private _definitions: ReadonlyArray<DataGridColumn<TData>> = []
	get definitions() { return this._definitions }
	set definitions(value) {
		this._definitions = [...value]
		this.updated()
	}

	readonly modifications = new DataGridColumnModifications<TData>({
		updated: () => this.updated(),
	})

	constructor(private readonly init?: DataGridColumnsInit<TData>) {
		super()
		this.compose()
	}

	get visible() {
		return this.filter(column => column.hidden === false)
	}

	/** Whether the modifications change anything about the definitions. */
	get modified() {
		return !this.composesTo([])
	}

	/** Whether the given modifications describe the columns as they are, however differently they are written. */
	composesTo(modifications: ReadonlyArray<DataGridColumnModification<TData>>) {
		const composed = this.composed(modifications)
		return this.every((column, index) => {
			const other = composed[index]!
			return column.dataSelector === other.dataSelector
				&& column.width === other.width
				&& column.hidden === other.hidden
				&& column.sticky === other.sticky
		})
	}

	get(dataSelector: KeyPath.Of<TData>) {
		return this.find(column => column.dataSelector === dataSelector)
	}

	/** Modifies the column of the given data selector, keeping the modifications of all other columns */
	modify(dataSelector: KeyPath.Of<TData>, modification: Partial<Omit<DataGridColumnModification<TData>, 'dataSelector'>>) {
		const modifications = this.materializedModifications
		const existing = modifications.find(m => m.dataSelector === dataSelector)
		existing ? Object.assign(existing, modification) : modifications.push({ dataSelector, ...modification })
		this.modifications.set(modifications)
	}

	/** Moves the column of the given data selector to the given index */
	move(dataSelector: KeyPath.Of<TData>, index: number) {
		const modifications = this.materializedModifications
		const fromIndex = modifications.findIndex(m => m.dataSelector === dataSelector)
		if (fromIndex === -1) {
			return
		}
		const [modification] = modifications.splice(fromIndex, 1)
		modifications.splice(index, 0, modification!)
		this.modifications.set(modifications)
	}

	/** Composes the columns anew from the same layers. */
	update() {
		this.updated()
	}

	private updated() {
		this.compose()
		this.init?.updated?.()
	}

	/**
	 * The columns which the given modifications would compose to with the current definitions,
	 * without applying anything. This is also how differently shaped modifications are compared,
	 * as the very same columns can be described in more than one way — e.g. a fully specified
	 * modification of every column composes to what a handful of partial ones do, and modifying
	 * a column back and forth leaves modifications behind which change nothing.
	 */
	composed(modifications: ReadonlyArray<DataGridColumnModification<TData>>) {
		return this.composedWith(modifications).map(({ modification, definition }) => !modification ? definition : definition.with({
			width: modification.width ?? definition.width,
			hidden: modification.hidden ?? definition.hidden,
			sticky: modification.sticky === undefined ? definition.sticky : modification.sticky ?? undefined,
		}))
	}

	private compose() {
		const columns = this.composed([...this.modifications])
		columns.forEach(column => this.init?.prepare?.(column))
		this.setItems(columns)
	}

	/**
	 * Pairs the given modifications with the definitions they apply to, in the order they compose to:
	 * the modifications having a definition first, followed by the definitions no modification
	 * mentions. Modifications without a definition are left out, as they have nothing to compose to.
	 */
	private composedWith(modifications: ReadonlyArray<DataGridColumnModification<TData>>) {
		return [
			...modifications.flatMap(modification => {
				const definition = this.definitions.find(definition => definition.dataSelector === modification.dataSelector)
				return !definition ? [] : [{ modification, definition }]
			}),
			...this.definitions
				.filter(definition => !modifications.some(m => m.dataSelector === definition.dataSelector))
				.map(definition => ({ modification: undefined, definition })),
		]
	}

	/**
	 * The modifications expanded to cover every current column, as expressing intent about one column
	 * implies intent about the order of all of them. Modifications without a current column are kept
	 * at the end, so intent about a column whose definition has not appeared yet is not lost.
	 */
	private get materializedModifications() {
		return [
			...this.map(column => this.modifications.get(column.dataSelector) ?? { dataSelector: column.dataSelector }),
			...this.modifications.filter(modification => !this.get(modification.dataSelector)),
		]
	}
}
