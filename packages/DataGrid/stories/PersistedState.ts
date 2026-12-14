import { Component, component, css, html, property, state } from '@a11d/lit'
import { DataGridPersistenceController } from '@3mo/data-grid'

/** Shows the columns the default adapter holds for a data grid, read anew a few times a second. */
@component('story-persisted-state')
export class PersistedState extends Component {
	@property() dataGridKey = ''

	@state() private columns = ''

	private readonly adapter = new DataGridPersistenceController.defaultAdapter()
	private interval?: number

	protected override connected() {
		this.read()
		this.interval = window.setInterval(() => this.read(), 300)
	}

	protected override disconnected() {
		window.clearInterval(this.interval)
	}

	private async read() {
		const stored = await this.adapter.get(this.dataGridKey, DataGridPersistenceController.defaultId)
		this.columns = (stored?.columns ?? [])
			.map(c => [c.dataSelector, c.width, c.hidden ? 'hidden' : '', c.sticky ? `sticky ${c.sticky}` : ''].filter(Boolean).join(' '))
			.join(' · ')
	}

	static override get styles() {
		return css`
			:host {
				display: block;
				margin-block-start: 1rem;
				font-size: 0.8125rem;
			}

			h4 {
				margin: 0 0 0.5rem;
				color: var(--mo-color-gray);
				font-weight: 500;
			}

			code {
				overflow-wrap: anywhere;
			}
		`
	}

	protected override get template() {
		return html`
			<h4>What is stored</h4>
			${this.columns ? html`<code>${this.columns}</code>` : html`Nothing: the grid shows the columns as the code defines them.`}
		`
	}
}
