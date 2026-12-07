import { component, property, css, Component, html, event, type PropertyValues } from '@a11d/lit'
import { disabledProperty } from '@3mo/disabled-property'
import '@3mo/theme'
import { MdSwitch } from '@material/web/switch/switch.js'

/**
 * A switch that turns a single setting on or off, with an optional label.
 *
 * @element mo-switch
 *
 * @attr label - The label beside the switch
 * @attr disabled - Fades the switch and makes it ignore input
 * @attr selected - Whether the switch is on
 *
 * @cssprop --mo-switch-accent-color - The color of the handle and track when on, and of the focus ring
 * @cssprop --mo-switch-unselected-color - The color of the handle and track when off
 *
 * @cssprop --mo-switch-selected-icon-color
 *
 * @fires change - Dispatched when the selection state of the switch changes.
 */
@component('mo-switch')
export class Switch extends Component {
	@event() readonly change!: EventDispatcher<boolean>

	@property() label = ''
	@disabledProperty() disabled = false
	@property({ type: Boolean, bindingDefault: true, event: 'change' }) selected = false

	static override get styles() {
		return css`
			:host {
				display: inline-flex;
			}

			:host([disabled]) md-switch {
				opacity: 0.5;
			}

			md-switch {
				margin-block: 7px;
				padding-inline-start: 3px;
				--md-switch-container-shape: var(--mo-border-radius);

				--md-switch-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-hover-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-focus-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-pressed-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));

				--md-switch-selected-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-hover-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-focus-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-pressed-state-layer-color: var(--mo-switch-accent-color, var(--mo-color-accent));

				--md-switch-disabled-handle-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-handle-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-hover-handle-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-focus-handle-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-pressed-handle-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));

				--md-switch-disabled-track-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-track-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-hover-track-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-focus-track-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));
				--md-switch-pressed-track-color: var(--mo-switch-unselected-color, var(--mo-color-foreground));

				--md-focus-ring-color: var(--mo-switch-accent-color, var(--mo-color-accent));

				--md-switch-disabled-selected-track-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-track-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-hover-track-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-focus-track-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-pressed-track-color: var(--mo-switch-accent-color, var(--mo-color-accent));

				--md-switch-disabled-selected-handle-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-handle-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-hover-handle-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-focus-handle-color: var(--mo-switch-accent-color, var(--mo-color-accent));
				--md-switch-selected-pressed-handle-color: var(--mo-switch-accent-color, var(--mo-color-accent));

				--md-switch-disabled-handle-opacity: 1;
				--md-switch-handle-opacity: 1;
				--md-switch-hover-handle-opacity: 1;
				--md-switch-focus-handle-opacity: 1;
				--md-switch-pressed-handle-opacity: 1;

				--md-switch-track-height: 14px;
				--md-switch-track-width: 36px;
				--md-switch-handle-height: 20px;
				--md-switch-handle-width: 20px;
				--md-switch-track-outline-width: 0px;
			}

			md-switch::part(track)::before {
				opacity: 0.5;
			}

			label {
				display: flex;
				align-items: center;
				gap: 11px;
				color: var(--mo-color-foreground);
				font-size: 0.875rem;
				line-height: 1.25rem;
				-webkit-font-smoothing: antialiased;
				user-select: none;
			}

			:host([disabled]) label {
				color: var(--mo-color-gray);
				opacity: 0.5;
			}
		`
	}

	protected override get template() {
		return !this.label ? this.switchTemplate : html`
			<label>
				${this.switchTemplate}
				${this.label}
			</label>
		`
	}

	protected get switchTemplate() {
		return html`
			<md-switch
				?disabled=${this.disabled}
				?selected=${this.selected}
				@click=${this.handleClick.bind(this)}
			></md-switch>
		`
	}

	protected handleClick() {
		if (this.disabled) {
			return
		}
		this.selected = !this.selected
		this.change.dispatch(this.selected)
	}
}

// Server-rendered switches are constructed once Material defines them, before an initializer could be added.
const updated = MdSwitch.prototype['updated']
MdSwitch.prototype['updated'] = function (this: MdSwitch, changedProperties: PropertyValues) {
	updated.call(this, changedProperties)
	this.renderRoot.querySelector('.track')?.part.add('track')
	syncInputWithSelection(this, changedProperties)
}

// md-switch binds `checked` as an attribute, which a checkbox ignores once toggled, so the next click would invert it.
function syncInputWithSelection(mdSwitch: MdSwitch, changedProperties: PropertyValues) {
	const input = mdSwitch.renderRoot.querySelector('input')
	if (input && changedProperties.has('selected')) {
		input.checked = mdSwitch.selected
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'mo-switch': Switch
	}
}
