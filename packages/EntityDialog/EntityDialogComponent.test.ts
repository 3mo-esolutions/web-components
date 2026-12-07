import { component, html, ifDefined } from '@a11d/lit'
import { DialogActionKey, NotificationComponent } from '@a11d/lit-application'
import { ComponentTestFixture } from '@a11d/lit-testing'
import '@a11d/metadata'
import { type FetchableDialogComponentParameters } from '@3mo/fetchable-dialog'
import { EntityDialogComponent } from './index.js'

class Entity { }
const entity = new Entity()
const fetchSpy = vi.fn().mockReturnValue(Promise.resolve(entity))
const saveSpy = vi.fn()
const deleteSpy = vi.fn()

@component('mo-dialog-entity-test')
class DialogTest extends EntityDialogComponent<Entity, FetchableDialogComponentParameters & { readonly parentId?: number }> {
	protected entity = entity
	protected fetch = fetchSpy
	protected save = saveSpy
	protected delete = deleteSpy

	protected override get template() {
		return html`
			<mo-entity-dialog></mo-entity-dialog>
		`
	}
}

describe('EntityDialogComponent', () => {
	let entityId: number | undefined
	const fixture = new ComponentTestFixture(() => new DialogTest({ id: entityId }))

	beforeEach(() => {
		deleteSpy.mockClear()
		fetchSpy.mockClear()
		saveSpy.mockClear()
	})

	afterEach(() => new Promise(resolve => setTimeout(resolve, 50)))

	const expectHeadingToBe = async (heading: string) => {
		await fixture.component.fetcherController.taskComplete
		expect(fixture.component.dialogElement['dialogHeading'].toString()).toBe(heading)
	}

	it('should not automatically set the header if it is already set', async () => {
		fixture.component.dialogElement.heading = 'Custom Heading'
		await fixture.updateComplete
		expectHeadingToBe('Custom Heading')
	})

	describe('in creation mode', () => {
		beforeAll(() => entityId = undefined)

		it('should not try to fetch entity when no id is passed in parameters', () => {
			expect(fetchSpy).not.toHaveBeenCalled()
		})

		it('should not delete entity when secondary-button is clicked', () => {
			fixture.component.secondaryActionElement?.click()
			expect(deleteSpy).not.toHaveBeenCalled()
		})

		it('should automatically set the header using entity\'s toString()', async () => {
			await expectHeadingToBe('Create Entity')

			vi.spyOn(entity as any, 'toString').mockReturnValue('Foo "Bar"')
			await expectHeadingToBe('Create Foo "Bar"')
		})
	})

	describe('in edit mode', () => {
		beforeAll(() => entityId = 10)

		it('should save entity when primary-button is clicked', () => {
			fixture.component.primaryActionElement?.click()
			expect(saveSpy).toHaveBeenCalledExactlyOnceWith(entity)
		})

		it('should delete entity when secondary-button is clicked', () => {
			fixture.component.secondaryActionElement?.click()
			expect(deleteSpy).toHaveBeenCalledWith(entity)
		})

		it('should automatically set the header according to the entity label', async () => {
			await expectHeadingToBe('Edit Entity')

			vi.spyOn(entity as any, 'toString').mockReturnValue('Foo "Bar"')
			await expectHeadingToBe('Edit Foo "Bar"')
		})
	})

	describe('the success notification', () => {
		const fixture = new ComponentTestFixture(() => new DialogTest({ id: 10, parentId: 99 }))

		afterEach(() => new Promise(resolve => setTimeout(resolve, 50)))

		const notifySuccessAndGetOpenAction = () => {
			const notifySuccessSpy = vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
			const confirmSpy = vi.spyOn(DialogTest.prototype, 'confirm').mockResolvedValue(undefined)
			fixture.component['notifySuccess']({ id: 42 } as unknown as Entity)
			const [, action] = notifySuccessSpy.mock.lastCall as unknown as [string, { handleClick: () => PromiseLike<void> }]
			return { confirmSpy, open: action.handleClick }
		}

		it('should re-open the dialog with all parameters it was opened with', async () => {
			const { confirmSpy, open } = notifySuccessAndGetOpenAction()

			await open()

			const reopenedDialog = confirmSpy.mock.instances.at(-1) as DialogTest
			expect(reopenedDialog.parameters).toEqual({ id: 42, parentId: 99 })
		})

		it('should invoke the confirmationHandler and pass it on, so the opener also refetches for re-opened dialogs', async () => {
			const confirmationHandler = vi.fn()
			fixture.component[EntityDialogComponent.confirmationHandler] = confirmationHandler
			const { confirmSpy, open } = notifySuccessAndGetOpenAction()

			await open()

			expect(confirmationHandler).toHaveBeenCalledTimes(1)
			const reopenedDialog = confirmSpy.mock.instances.at(-1) as DialogTest
			expect(reopenedDialog[EntityDialogComponent.confirmationHandler]).toBe(confirmationHandler)
		})

		it('should not notify success when the dialog is cancelled', async () => {
			const notifySuccessSpy = vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
			const confirmation = fixture.component.confirm()

			await fixture.component['handleAction'](DialogActionKey.Cancellation)

			await expect(confirmation).rejects.toThrow()
			expect(notifySuccessSpy).not.toHaveBeenCalled()
		})
	})

	describe('Ctrl+S shortcut', () => {
		const pressCtrlS = async () => {
			window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', ctrlKey: true }))
			await new Promise(resolve => setTimeout(resolve))
		}

		it('should trigger the primary action on Ctrl/Cmd+S', async () => {
			await pressCtrlS()

			expect(saveSpy).toHaveBeenCalledExactlyOnceWith(entity)
		})

		it('should not trigger the primary action when preventPrimaryOnCtrlS is set', async () => {
			fixture.component.dialogElement.preventPrimaryOnCtrlS = true
			await fixture.updateComplete

			await pressCtrlS()

			expect(saveSpy).not.toHaveBeenCalled()
		})
	})

	describe('saving without closing', () => {
		const savedEntity = new Entity()
		const saveWithoutClosing = (dialog: DialogTest) => dialog['saveWithoutClosing']()

		afterEach(() => new Promise(resolve => setTimeout(resolve, 50)))

		describe('a new entity', () => {
			const fixture = new ComponentTestFixture(() => new DialogTest({ parentId: 99 }))

			it('should stay open on the saved entity, fetched by the ID it was saved with', async () => {
				vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
				saveSpy.mockResolvedValueOnce({ id: 42 })
				fetchSpy.mockResolvedValueOnce(savedEntity)

				await saveWithoutClosing(fixture.component)

				expect(saveSpy).toHaveBeenCalledExactlyOnceWith(entity)
				expect(fixture.component.parameters).toEqual({ parentId: 99, id: 42 })
				expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(42)
				expect(fixture.component['entity']).toBe(savedEntity)
				expect(fixture.component.dialogElement.open).toBe(true)
			})
		})

		describe('an existing entity', () => {
			const fixture = new ComponentTestFixture(() => new DialogTest({ id: 10 }))

			it('should keep its ID when saving resolves with nothing, and fetch it again', async () => {
				vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
				await fixture.component.fetcherController.taskComplete
				fetchSpy.mockClear()

				await saveWithoutClosing(fixture.component)

				expect(fixture.component.parameters).toEqual({ id: 10 })
				expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(10)
			})

			it('should notify success without offering to open the dialog it is still in', async () => {
				const notifySuccessSpy = vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)

				await saveWithoutClosing(fixture.component)

				expect(notifySuccessSpy).toHaveBeenCalledOnce()
				const [message, ...options] = notifySuccessSpy.mock.lastCall!
				expect(String(message)).toBe(String(fixture.component['successMessage']))
				expect(options).toEqual([])
			})

			it('should pass a failed save to the error handler, neither fetching nor notifying', async () => {
				const notifySuccessSpy = vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
				const error = new Error('network down')
				const handleErrorSpy = vi.spyOn(fixture.component as unknown as { handleError(error: Error): void }, 'handleError').mockReturnValue(undefined)
				await fixture.component.fetcherController.taskComplete
				fetchSpy.mockClear()
				saveSpy.mockRejectedValueOnce(error)

				await expect(saveWithoutClosing(fixture.component)).rejects.toBe(error)

				expect(handleErrorSpy).toHaveBeenCalledExactlyOnceWith(error)
				expect(fetchSpy).not.toHaveBeenCalled()
				expect(notifySuccessSpy).not.toHaveBeenCalled()
				expect(fixture.component.dialogElement.open).toBe(true)
			})

			it('should be ignored while the primary action is running', async () => {
				const notifySuccessSpy = vi.spyOn(NotificationComponent, 'notifySuccess').mockResolvedValue(undefined)
				let resolveSave!: () => void
				saveSpy.mockReturnValueOnce(new Promise<void>(resolve => resolveSave = resolve))

				const primaryAction = fixture.component['handleAction'](DialogActionKey.Primary)
				await saveWithoutClosing(fixture.component)
				resolveSave()
				await primaryAction

				expect(saveSpy).toHaveBeenCalledOnce()
				expect(notifySuccessSpy).not.toHaveBeenCalled()
			})
		})
	})
})

class LabeledEntity { }
const labeledEntity = new LabeledEntity()

@component('mo-dialog-entity-labeled-test')
@label('Labeled Dialog')
class LabeledDialogTest extends EntityDialogComponent<LabeledEntity, FetchableDialogComponentParameters & { readonly heading?: string }> {
	protected entity = labeledEntity
	protected fetch = () => labeledEntity
	protected save = () => { }
	protected delete = undefined

	protected override get template() {
		return html`
			<mo-entity-dialog heading=${ifDefined(this.parameters.heading)}></mo-entity-dialog>
		`
	}
}

describe('EntityDialogComponent with a @label decorated class', () => {
	let parameters: FetchableDialogComponentParameters & { readonly heading?: string }
	const fixture = new ComponentTestFixture(() => new LabeledDialogTest(parameters))

	afterEach(() => new Promise(resolve => setTimeout(resolve, 50)))

	const expectHeadingToBe = async (heading: string) => {
		await fixture.component.fetcherController.taskComplete
		expect(fixture.component.dialogElement['dialogHeading'].toString()).toBe(heading)
	}

	describe('in creation mode', () => {
		beforeAll(() => parameters = {})

		it('should prefer the entity heading over the label', () => expectHeadingToBe('Create Entity'))
	})

	describe('in edit mode', () => {
		beforeAll(() => parameters = { id: 10 })

		it('should prefer the entity heading over the label', () => expectHeadingToBe('Edit Entity'))
	})

	describe('with an explicitly set heading', () => {
		beforeAll(() => parameters = { id: 10, heading: 'Explicit Heading' })

		it('should prefer the explicit heading over both the entity heading and the label', () => expectHeadingToBe('Explicit Heading'))
	})
})
