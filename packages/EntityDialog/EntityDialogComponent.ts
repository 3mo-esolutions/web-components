import { eventListener, type PropertyValues } from '@a11d/lit'
import { DialogActionKey, type DialogParameters, NotificationComponent } from '@a11d/lit-application'
import '@3mo/localization'
import { type FetchableDialogComponentParameters, FetchableDialogComponent } from '@3mo/fetchable-dialog'
import { EntityDialog } from './EntityDialog.js'
import { getEntityLabel } from './getEntityLabel.js'

export abstract class EntityDialogComponent<
	TEntity extends object,
	TParameters extends Exclude<DialogParameters, void> = FetchableDialogComponentParameters,
	TResult = TEntity,
> extends FetchableDialogComponent<TEntity, TParameters, TResult | undefined> {
	protected abstract save(entity: TEntity): (TEntity | void) | PromiseLike<TEntity | void>
	protected abstract delete?(entity: TEntity): void | PromiseLike<void>

	/**
	 * The key of the handler which is invoked after a dialog re-opened from the success notification has been confirmed,
	 * so that the opener - e.g. an entity data grid - can react to the change just like it does for the dialog it opened itself.
	 */
	static readonly confirmationHandler = Symbol('EntityDialogComponent.confirmationHandler')

	declare [EntityDialogComponent.confirmationHandler]?: () => unknown

	override get dialogElement() {
		if (super.dialogElement instanceof EntityDialog === false) {
			throw new Error('EntityDialogComponent must be used with an mo-entity-dialog element or a subclass thereof')
		}
		return super.dialogElement as EntityDialog<TEntity>
	}

	override async confirm(...parameters: Parameters<FetchableDialogComponent<TEntity, TParameters, TResult | undefined>['confirm']>) {
		const result = await super.confirm(...parameters)
		this.notifySuccess(result)
		return result
	}

	/**
	 * Saves the entity like the primary action but leaves the dialog open on what was saved:
	 * a new entity takes the ID of the saved one, and the entity is fetched again.
	 */
	protected async saveWithoutClosing() {
		const execution = await this.executeAction(DialogActionKey.Primary)
		if (!execution || execution.result instanceof Error) {
			return
		}

		this.parameters = { ...this.parameters, id: this.getSavedEntityId(execution.result) }
		await this.fetcherController.run()
		this.entity = this.fetcherController.value!
		NotificationComponent.notifySuccess(this.successMessage)
	}

	protected notifySuccess(result?: TResult | undefined) {
		const DialogConstructor = this.constructor as Constructor<EntityDialogComponent<TEntity>>
		const id = this.getSavedEntityId(result)
		NotificationComponent.notifySuccess(this.successMessage, {
			title: t('Open'),
			handleClick: () => this.reconfirm(new DialogConstructor({ ...this.parameters, id })),
		})
	}

	private getSavedEntityId(result?: TResult | undefined) {
		return result !== null && typeof result === 'object' && 'id' in result ? result.id : this.parameters.id
	}

	private async reconfirm(dialog: EntityDialogComponent<TEntity>) {
		dialog[EntityDialogComponent.confirmationHandler] = this[EntityDialogComponent.confirmationHandler]
		await dialog.confirm()
		await this[EntityDialogComponent.confirmationHandler]?.()
	}

	protected get successMessage() {
		return t('${label:string} saved successfully.', { label: getEntityLabel(this.entity) })
	}

	protected override firstUpdated(props: PropertyValues<this>) {
		const explicitHeading = this.dialogElement.heading
		super.firstUpdated(props)
		this.dialogElement.heading = explicitHeading
		this.dialogElement.save = () => this.save(this.entity)
		if (this.delete && this.parameters.id) {
			this.dialogElement.delete = () => this.delete?.(this.entity)
		}
	}

	protected override updated(props: PropertyValues<this>) {
		super.updated(props)
		this.dialogElement.parameters = this.parameters
		this.dialogElement.entity = this.entity
	}

	@eventListener({ target: window, type: 'keydown' })
	protected override async handleKeyDown(e: KeyboardEvent) {
		await super.handleKeyDown(e)
		if (!this.dialogElement.preventPrimaryOnCtrlS && e.code === 'KeyS' && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			(document.activeElement as HTMLElement)?.blur()
			await this.handleAction(DialogActionKey.Primary)
		}
	}

	protected override async primaryAction() {
		return (await this.save(this.entity) || undefined) as TResult | undefined
	}

	protected override async secondaryAction() {
		if (this.parameters.id === undefined) {
			throw new Error('Cannot delete a new entity')
		}
		await this.delete?.(this.entity)
		return undefined
	}
}
