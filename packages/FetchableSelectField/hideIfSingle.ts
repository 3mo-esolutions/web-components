import { AsyncDirective, directive, noChange, PartType, type ElementPart, type PartInfo, type ReactiveController } from '@a11d/lit'
import { FieldFetchableSelect } from './FieldFetchableSelect.js'

class HideIfSingleDirective extends AsyncDirective implements ReactiveController {
	private readonly element: FieldFetchableSelect<unknown, any>
	private hidden = false

	constructor(partInfo: PartInfo) {
		super(partInfo)
		const element = (partInfo as ElementPart).element
		if (partInfo.type !== PartType.ELEMENT || !(element instanceof FieldFetchableSelect)) {
			throw new Error('hideIfSingle can only be used on a fetchable select field')
		}
		this.element = element
		this.element.addController(this)
		this.hostUpdated()
	}

	render() {
		return noChange
	}

	hostUpdated() {
		const fetched = this.element.fetcherController.value
		this.toggle(!!fetched && fetched.length < 2)
	}

	protected override disconnected() {
		this.element.removeController(this)
		this.toggle(false)
	}

	protected override reconnected() {
		this.element.addController(this)
		this.hostUpdated()
	}

	private toggle(hidden: boolean) {
		if (this.hidden !== hidden) {
			this.hidden = hidden
			if (hidden) {
				this.element.style.setProperty('display', 'none')
			} else {
				this.element.style.removeProperty('display')
			}
		}
	}
}

/**
 * Hides a fetchable select field while it has fetched fewer than two items, as there is nothing to choose from.
 * With the field's `autoSelectSingle`, the only option is selected while the field is hidden.
 *
 * @example
 * ```ts
 * import { hideIfSingle } from '@3mo/fetchable-select-field/hideIfSingle'
 *
 * html`<mo-field-fetchable-select autoSelectSingle .fetch=${fetch} ${hideIfSingle()}></mo-field-fetchable-select>`
 * ```
 */
export const hideIfSingle = directive(HideIfSingleDirective)
