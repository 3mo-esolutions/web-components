import { component, html } from '@a11d/lit'
import { DataGrid, DataGridPersistenceController } from '@3mo/data-grid'
import { people, type Person } from '../../../stories/index.js'

/** A data grid which remembers its columns by having the controller, under its tag and in the browser's IndexedDB unless told otherwise. */
@component('story-remembered-data-grid')
export class RememberedDataGrid extends DataGrid<Person> {
	readonly persistence = new DataGridPersistenceController<Person>(this)

	override data = people

	protected override get columnsTemplate() {
		return html`
			<mo-data-grid-column-number heading='ID' dataSelector='id' width='60px'></mo-data-grid-column-number>
			<mo-data-grid-column-text heading='Name' dataSelector='name' width='1fr'></mo-data-grid-column-text>
			<mo-data-grid-column-text heading='Occupation' dataSelector='occupation' width='1fr'></mo-data-grid-column-text>
			<mo-data-grid-column-text heading='City' dataSelector='city' width='1fr'></mo-data-grid-column-text>
			<mo-data-grid-column-number heading='Age' dataSelector='age' width='80px'></mo-data-grid-column-number>
		`
	}
}
