import { component, property, Component, css, html } from '@a11d/lit'
import { type DataGrid } from './index.js'

/**
 * Presents a data grid's generated toolbar actions outside of it, e.g. in the header of a containing card.
 * While it is connected, the data grid renders no actions in its own toolbar.
 *
 * @element mo-data-grid-actions
 *
 * @attr dataGrid - The data grid whose actions are presented. Set it before connecting the element.
 */
@component('mo-data-grid-actions')
export class DataGridActions extends Component {
	@property({ type: Object }) dataGrid?: DataGrid<any, any>

	static override get styles() {
		return css`
			:host {
				--mo-icon-button-padding: 0.2em;
				display: flex;
				flex-direction: row-reverse;
				align-items: center;
				gap: 0.5rem;
			}

			mo-icon-button {
				color: var(--mo-color-gray);

				&[data-selected] {
					color: var(--mo-color-accent);
				}
			}
		`
	}

	protected override connected() {
		this.dataGrid?.actions.set(this)
	}

	protected override disconnected() {
		this.dataGrid?.actions.delete(this)
	}

	protected override get template() {
		return this.dataGrid?.actionsTemplate ?? html.nothing
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'mo-data-grid-actions': DataGridActions
	}
}
