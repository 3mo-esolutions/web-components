import { component, property, state, html, type TemplateResult } from '@a11d/lit'
import { tooltip } from '@3mo/tooltip'
import { type FetchableDialogComponentParameters as EntityWithId } from '@3mo/fetchable-dialog'
import { EntityDialogComponent } from '@3mo/entity-dialog'
import { type FetchableDataGridParametersType, FetchableDataGrid } from '@3mo/fetchable-data-grid'

type CreateAction = (() => unknown | PromiseLike<unknown>)
type EditAction<TEntity extends EntityWithId> = ((entity: TEntity) => unknown | PromiseLike<unknown>)

type CreateOrEditAction<TEntity extends EntityWithId> = CreateAction | EditAction<TEntity>

/**
 * A fetchable data grid that creates, edits and deletes its rows through functions or entity dialogs, refetching after each.
 *
 * @element mo-entity-data-grid
 *
 * @attr create - Creates an entity: a function, or an `EntityDialogComponent` class the grid opens. Adds a create button to the toolbar.
 * @attr edit - Edits an entity: a function, or an `EntityDialogComponent` class the grid opens with the entity's `id`. Adds Edit to the menu of a row.
 * @attr isEntityEditable - A predicate that determines whether an entity is editable.
 * @attr createOrEdit - Sets both `create` and `edit`, typically to one entity dialog.
 * @attr delete - A function that deletes the given entities. Adds Delete to the menu of a row.
 * @attr isEntityDeletable - A predicate that determines whether an entity is deletable.
 * @attr rowContextMenuTemplate - A function that returns items of your own for the menu of the given rows, placed above Edit and Delete.
 * @attr createHidden - Whether to hide the primary action button generated for the create action.
 * @attr createLabel - The tooltip and accessible name of the create button. Defaults to "Create".
 * @attr createDisabled - Whether the create button is disabled, e.g. while what to create is not chosen yet.
 */
@component('mo-entity-data-grid')
export class EntityDataGrid<TEntity extends EntityWithId, TDataFetcherParameters extends FetchableDataGridParametersType = Record<string, never>, TDetailsElement extends Element | undefined = undefined> extends FetchableDataGrid<TEntity, TDataFetcherParameters, TDetailsElement> {
	@property({ type: Object }) create?: CreateAction | Constructor<EntityDialogComponent<TEntity>>

	@property({ type: Object }) edit?: EditAction<TEntity> | Constructor<EntityDialogComponent<TEntity>>
	@property({ type: Object }) isEntityEditable?: (entity: TEntity) => boolean

	@property({
		type: Object,
		updated(this: EntityDataGrid<TEntity>) {
			if (this.createOrEdit) {
				this.create = this.createOrEdit as CreateAction
				this.edit = this.createOrEdit
			}
		},
	}) createOrEdit?: CreateOrEditAction<TEntity> | Constructor<EntityDialogComponent<TEntity>>

	@property({ type: Object }) delete?: (...entities: Array<TEntity>) => void | PromiseLike<void>
	@property({ type: Object }) isEntityDeletable?: (entity: TEntity) => boolean

	@property({ type: Object }) rowContextMenuTemplate?: (rowData: Array<TEntity>) => TemplateResult
	@property({ type: Boolean }) createHidden = false
	@property() createLabel?: string
	@property({ type: Boolean }) createDisabled = false

	override readonly primaryContextMenuItemOnDoubleClick = true
	override parameters = {} as TDataFetcherParameters

	async createAndRefetch() {
		if (!this.create) {
			return
		}

		await (
			this.isEntityDialogClass(this.create)
				? this.confirmEntityDialog(new this.create({}))
				: this.create()
		)

		await this.requestFetch()
	}

	async editAndRefetch(entity: TEntity) {
		if (!this.edit) {
			return
		}

		await (
			this.isEntityDialogClass(this.edit)
				? this.confirmEntityDialog(new this.edit({ id: entity.id }))
				: this.edit(entity)
		)

		await this.requestFetch()
	}

	/** The generated create button renders beside the "primary-action" slot rather than as its default content, hence its contribution here */
	override get hasPrimaryAction() {
		return (!!this.create && !this.createHidden) || super.hasPrimaryAction
	}

	@state() private creating = false

	protected override get primaryActionsTemplate() {
		const create = async () => {
			if (this.creating) {
				return
			}
			this.creating = true
			try {
				await this.createAndRefetch()
			} finally {
				this.creating = false
			}
		}
		return html`
			${!this.create || this.createHidden ? html.nothing : html`
				<mo-icon-button icon='add'
					${tooltip(this.createLabel || t('Create'))}
					?disabled=${this.createDisabled || this.creating}
					@click=${create}
				></mo-icon-button>
			`}
			${super.primaryActionsTemplate}
		`
	}

	override getRowContextMenuTemplate = (entities: Array<TEntity>) => {
		return html`
			${this.rowContextMenuTemplate?.(entities) ?? html.nothing}
			${this.getEditContextMenuItemTemplate(entities)}
			${this.getDeleteContextMenuItemTemplate(entities)}
		`
	}

	private getEditContextMenuItemTemplate(entities: Array<TEntity>) {
		const nonEditable = !this.edit || entities.length !== 1 || this.isEntityEditable?.(entities[0]!) === false
		return nonEditable ? html.nothing : html`
			<mo-data-grid-primary-context-menu-item icon='edit' data-test-id='edit' @click=${() => this.editAndRefetch(entities[0]!)}>
				${t('Edit')}
			</mo-data-grid-primary-context-menu-item>
		`
	}

	private getDeleteContextMenuItemTemplate(entities: Array<TEntity>) {
		const nonDeletable = !this.delete || entities.some(entity => this.isEntityDeletable?.(entity) === false)
		return nonDeletable ? html.nothing : html`
			<mo-context-menu-item icon='delete' data-test-id='delete' @click=${() => this.deleteAndRefetch(entities)}>
				${t('Delete')}
			</mo-context-menu-item>
		`
	}

	private async confirmEntityDialog(dialog: EntityDialogComponent<TEntity>) {
		dialog[EntityDialogComponent.confirmationHandler] = () => this.requestFetch()
		try {
			await dialog.confirm()
		} finally {
			// Continue
		}
	}

	private async deleteAndRefetch(entities: Array<TEntity>) {
		if (!this.delete) {
			return
		}
		await this.delete(...entities)
		await this.requestFetch()
	}

	// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
	private isEntityDialogClass(fn: Function): fn is Constructor<EntityDialogComponent<TEntity>> {
		return typeof fn === 'function' && /^class\s/.test(fn.toString())
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'mo-entity-data-grid': EntityDataGrid<object>
	}
}
