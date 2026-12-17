import { component, property, css, html, eventListener, event } from '@a11d/lit'
import { SelectionListItem } from '@3mo/list'
import { textMatches } from './matchText.js'

/**
 * An option of a select field, holding any content and selected by its value, its data or its position.
 *
 * @element mo-option
 *
 * @attr value - The value the field selects the option by.
 * @attr data - The data the option carries.
 * @attr index - The option's position among the field's items, which the field sets.
 * @attr selected - Whether the option is selected, which the field sets.
 * @attr multiple - Whether the option shows a checkbox, which the field sets when `multiple`.
 * @attr inputText - The text the field's input shows for the option, in place of its content.
 */
@component('mo-option')
export class Option<T> extends SelectionListItem {
	@event({ bubbles: true, cancelable: true, composed: true }) readonly requestSelectValueUpdate!: EventDispatcher<void>

	override readonly role = 'option'

	@property({ type: Boolean, reflect: true }) selected = false

	@property({ type: Number, reflect: true, updated(this: Option<T>) { this.requestSelectValueUpdate.dispatch() } }) index?: number
	@property({ updated(this: Option<T>) { this.requestSelectValueUpdate.dispatch() } }) value?: string
	@property({ type: Object, updated(this: Option<T>) { this.requestSelectValueUpdate.dispatch() } }) data?: T
	@property({ type: Boolean, reflect: true }) multiple = false
	@property() inputText?: string

	override readonly preventClickOnSpace = true

	dataMatches(data: T | undefined) {
		return JSON.stringify(this.data) === JSON.stringify(data)
	}

	get normalizedValue() {
		return this.normalizeValue(this.value)
	}

	valueMatches(value: string | number | undefined) {
		return this.normalizedValue === this.normalizeValue(value)
	}

	private normalizeValue(value: string | number | undefined) {
		return typeof value === 'number'
			? value
			: isNaN(Number(value))
				? value
				: Number(value)
	}

	get text() {
		return this.inputText ?? this.textContent?.trim() ?? ''
	}

	/** Whether its content or `inputText` holds every word of the keyword, whatever their case, accents and spacing. */
	textMatches(keyword: string) {
		return [this.textContent, this.inputText].some(text => textMatches(text, keyword))
	}

	static override get styles() {
		return css`
			${super.styles}

			:host {
				cursor: pointer;
				width: 100%;
				min-height: 2.25rem;
				@media (pointer: coarse) {
					min-height: 2.75rem;
				}
			}

			:host([data-navigability=current]) {
				background-color: var(--mo-color-transparent-gray);
			}

			:host([selected]) {
				background-color: var(--mo-color-selected);
				color: var(--mo-color-on-selected);
			}

			:host([data-search-no-match]) {
				display: none !important;
				pointer-events: none;
			}

			mo-checkbox {
				height: fit-content;
				margin-inline-start: auto;
			}
		`
	}

	protected override get template() {
		return html`
			${super.template}
			${this.checkboxTemplate}
		`
	}

	protected get checkboxTemplate() {
		return !this.multiple ? html.nothing : html`
			<mo-checkbox tabindex='-1'
				?selected=${this.selected}
				@click=${(e: MouseEvent) => e.stopImmediatePropagation()}
				@change=${(e: CustomEvent<boolean>) => this.handleChange(e.detail)}
			></mo-checkbox>
		`
	}

	@eventListener('click')
	protected handleClick() {
		this.handleChange(!this.multiple || !this.selected)
	}

	protected handleChange(value: boolean) {
		this.selected = value
		this.change.dispatch(value)
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'mo-option': Option<unknown>
	}
}
