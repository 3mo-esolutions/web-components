import { Component, css, component, html, property, event, repeat, state, unsafeCSS } from '@a11d/lit'
import { hasChanged } from '@a11d/equals'
import { CalendarDatesController } from './CalendarDatesController.js'
import { FieldDateTimePrecision } from '../FieldDateTimePrecision.js'

/**
 * @fires dateClick - Dispatched when a date is clicked, with the clicked date as detail.
 */
@component('mo-calendar')
export class Calendar extends Component {
	@event() readonly dateClick!: EventDispatcher<DateTime>

	@property({ type: Object }) value?: DateTimeRange
	@property({ type: Object, updated(this: Calendar) { this.setView(this.precision) } }) precision!: FieldDateTimePrecision
	/** Whether each row of days shows its calendar week. Always shown at week precision. */
	@property({ type: Boolean, reflect: true }) weekNumbers = false
	@property({ type: Object }) min?: DateTime
	@property({ type: Object }) max?: DateTime
	@property({ type: Object, hasChanged }) dateDisabled?: (date: DateTime) => boolean

	private readonly datesController = new CalendarDatesController(this)

	@state() view = FieldDateTimePrecision.Day
	setView(view: FieldDateTimePrecision, navigationDate = this.datesController.navigationDate) {
		this.view = view
		this.setNavigatingValue(navigationDate)
	}

	get navigationDate() { return this.datesController.navigationDate }
	async setNavigatingValue(date: DateTime, behavior: 'instant' | 'smooth' = 'instant') {
		this.datesController.disableObservers = true
		this.datesController.navigationDate = date
		// Only a date beyond the generated range requests an update by itself, so without this the
		// item marked as navigating - and thereby scrolled to - would still be the previous one.
		this.requestUpdate()
		await this.updateComplete
		await new Promise(r => setTimeout(r, 10))
		this.renderRoot.querySelector<HTMLElement>(`.${this.view}[data-navigating]`)
			?.scrollIntoView({ block: 'center', behavior })
		await new Promise(r => setTimeout(r, behavior === 'instant' ? 10 : 100))
		this.datesController.disableObservers = false
	}

	static override get styles() {
		const year = unsafeCSS(FieldDateTimePrecision.Year.key)
		const month = unsafeCSS(FieldDateTimePrecision.Month.key)
		const week = unsafeCSS(FieldDateTimePrecision.Week.key)
		const day = unsafeCSS(FieldDateTimePrecision.Day.key)
		return css`
			:host {
				--mo-calendar-item-size: 2.25rem;
				flex: 1;
			}

			.scroller {
				height: min(450px, 100vh);

				display: grid;
				position: relative;
				scrollbar-width: none;
				overflow-x: hidden;
				scroll-behavior: smooth;

				&[data-view=${week}], &[data-view=${day}] {
					grid-template-columns: repeat(1, 1fr);
				}

				&[data-view=${month}] {
					grid-template-columns: repeat(3, 1fr);
				}

				&[data-view=${year}] {
					grid-template-columns: repeat(5, 1fr);
				}
			}

			.year, .month, .day {
				display: flex;
				align-items: center;
				justify-content: center;
				text-align: center;
				font-weight: 500;
				user-select: none;
			}

			.year, .month, .week[data-view=${week}], .day:not([data-view=${week}]) {
				transition: 0.2s;
				border-radius: var(--mo-border-radius);

				&:hover {
					background: var(--mo-color-transparent-gray-3);
				}

				&[data-now] {
					outline: 2px dashed var(--mo-color-gray-transparent);
				}

				&[data-start], &[data-end] {
					opacity: 1;
					background: var(--mo-color-selected);
					color: var(--mo-color-on-selected);
				}

				&[data-in-range] {
					background: color-mix(in srgb, var(--mo-color-selected), transparent 42%);
					border-radius: initial;
				}

				&[data-disabled] {
					opacity: 0.38;
					pointer-events: none;
				}
			}

			/* Headings */
			.year[data-view=${month}], .month[data-view=${week}], .month[data-view=${day}] {
				font-size: 1.125rem;
				font-weight: 500;
				height: 2rem;
				padding: 0.5rem;
			}

			/* Selection */
			.year[data-view=${year}], .month[data-view=${month}], .week[data-view=${week}], .day[data-view=${day}] {
				opacity: 0.875;
				font-size: 0.94rem;
				cursor: pointer;
				height: var(--mo-calendar-item-size);
			}

			.year {
				&[data-view=${week}], &[data-view=${day}] {
					display: none;
				}
				&:not([data-view=${year}]) {
					grid-column: -1 / 1;
					border-block-start: 1px solid var(--mo-color-transparent-gray-3);
				}
				padding-inline: 0.5rem;
			}

			.month-container {
				width: 100%;
				position: relative;
				&[data-view=${week}], &[data-view=${day}] {
					&::before {
						content: ' ';
						position: absolute;
						display: inline-block;
						width: 1px;
						height: 100%;
						inset-block: 0;
						background: var(--mo-color-transparent-gray-3);
					}
					&::after {
						content: ' ';
						position: absolute;
						display: inline-block;
						height: 1px;
						width: 100%;
						inset-inline: 0;
						background: var(--mo-color-transparent-gray-3);
					}
				}

				& > mo-grid {
					padding-inline: 0.5rem;
					padding-block-end: 0.5rem;
					margin-block-start: -0.375rem;
				}

				&[data-view=${month}] {
					& > mo-grid {
						display: none;
					}
				}
			}

			.weekdays {
				text-align: center;
				opacity: 0.5;
				font-size: 0.75rem;
				font-weight: 500;
				grid-column: -1 / 1;
				user-select: none;
				span {
					display: flex;
					align-items: center;
					justify-content: center;
				}
			}

			.month {
				padding-inline: 0.5rem;
			}

			.week {
				grid-column: 1 / -1;
			}

			.week-number {
				opacity: 0.5;
				display: flex;
				align-items: center;
				justify-content: center;
			}

			.day {
				width: var(--mo-calendar-item-size);
				height: var(--mo-calendar-item-size);
			}
		`
	}

	private get includeWeekNumber() {
		return this.weekNumbers || FieldDateTimePrecision.Week === this.precision
	}

	private get columns() {
		return [
			!this.includeWeekNumber ? undefined : '[week-number] var(--mo-calendar-item-size)',
			...this.sampleWeek.map(day => `[${this.getColumnName(day)}] var(--mo-calendar-item-size)`),
		].join(' ')
	}

	private getColumnName(date: DateTime) {
		return `day-${date.dayOfWeek}`
	}

	protected override get template() {
		return html`
			<div class='scroller' data-view=${this.view.key}>
				${repeat(this.datesController.data, d => d.toString(), d => this.getYearTemplate(d))}
			</div>
		`
	}

	private getYearTemplate(date: DateTime) {
		return html`
			${date.dayOfYear !== 1 ? html.nothing : html`
				<div class='year' role='button'
					data-view=${this.view.key}
					?data-navigating=${this.isNavigating(date, FieldDateTimePrecision.Year)}
					?data-now=${this.isNow(date, FieldDateTimePrecision.Year)}
					?data-start=${this.isStart(date, FieldDateTimePrecision.Year)}
					?data-end=${this.isEnd(date, FieldDateTimePrecision.Year)}
					?data-in-range=${this.isInRange(date, FieldDateTimePrecision.Year)}
					?data-disabled=${this.isDisabled(date, FieldDateTimePrecision.Year)}
					@click=${this.handleItemClick(date, FieldDateTimePrecision.Year)}
					${this.datesController.observerIntersectionNavigation(date, FieldDateTimePrecision.Month, FieldDateTimePrecision.Year)}
				>
					${date.format({ year: 'numeric' })}
				</div>
			`}

			${this.view < FieldDateTimePrecision.Month || date.day !== 1 ? html.nothing : this.getMonthTemplate(date)}
		`
	}

	private get weekDaysTemplate() {
		return html`
			<mo-grid class='weekdays' columns='subgrid'>
				${this.sampleWeek.map(day => {
					const { narrow, short, long } = {
						narrow: day.format({ weekday: 'narrow' }),
						short: day.format({ weekday: 'short' }),
						long: day.format({ weekday: 'long' }),
					}
					return html`
						<span style='grid-column: ${this.getColumnName(day)}' title=${long}>
							${long === short ? narrow : short}
						</span>
					`
				})}
			</mo-grid>
		`
	}

	private getMonthTemplate(date: DateTime) {
		return html`
			<mo-flex class='month-container' data-view=${this.view.key}>
				<div class='month' role='button'
					data-view=${this.view.key}
					?data-navigating=${this.isNavigating(date, FieldDateTimePrecision.Month)}
					?data-now=${this.isNow(date, FieldDateTimePrecision.Month)}
					?data-start=${this.isStart(date, FieldDateTimePrecision.Month)}
					?data-end=${this.isEnd(date, FieldDateTimePrecision.Month)}
					?data-in-range=${this.isInRange(date, FieldDateTimePrecision.Month)}
					?data-disabled=${this.isDisabled(date, FieldDateTimePrecision.Month)}
					@click=${this.handleItemClick(date, FieldDateTimePrecision.Month)}
					${this.datesController.observerIntersectionNavigation(date, FieldDateTimePrecision.Day)}
				>
					${date.format(this.view > FieldDateTimePrecision.Month ? { year: 'numeric', month: 'long' } : { month: 'long' })}
				</div>
				${this.view < FieldDateTimePrecision.Week ? html.nothing : html`
					<mo-grid justifyContent='center' autoRows='var(--mo-calendar-item-size)' columns=${this.view > FieldDateTimePrecision.Month ? this.columns : 'auto'}>
						${this.weekDaysTemplate}
						${this.datesController.data.filter(d => d.year === date.year && d.month === date.month).map((day, index, month) => index === 0 || day.dayOfWeek === this.firstDayOfWeek ? this.getWeekTemplate(this.getWeek(month, index)) : html.nothing)}
					</mo-grid>
				`}
			</mo-flex>
		`
	}

	/** The days of a week in column order: the locale's, or Monday first while rows are numbered, so that each row is one ISO week. */
	private get sampleWeek() {
		const week = CalendarDatesController.sampleWeek
		const monday = week.findIndex(day => day.dayOfWeek === 1)
		return !this.includeWeekNumber ? week : [...week.slice(monday), ...week.slice(0, monday)]
	}

	/** The day the weeks begin on, which is the first column of the header row. */
	private get firstDayOfWeek() { return this.sampleWeek[0]!.dayOfWeek }

	/** The days of a month from the one at the index up to the end of its week. */
	private getWeek(month: ReadonlyArray<DateTime>, index: number) {
		const day = month[index]!
		const position = (day.dayOfWeek - this.firstDayOfWeek + day.daysInWeek) % day.daysInWeek
		return month.slice(index, index + day.daysInWeek - position)
	}

	protected getWeekTemplate(week: ReadonlyArray<DateTime>) {
		const date = week[0]!
		if (date.yearOfWeek === undefined || date.weekOfYear === undefined) {
			return week.map(day => this.getDayTemplate(day))
		}

		return html`
			<mo-grid class='week' columns='subgrid'
				data-view=${this.view.key}
				?data-navigating=${this.isNavigating(date, FieldDateTimePrecision.Week)}
				?data-now=${this.isNow(date, FieldDateTimePrecision.Week)}
				?data-start=${this.isStart(date, FieldDateTimePrecision.Week)}
				?data-end=${this.isEnd(date, FieldDateTimePrecision.Week)}
				?data-in-range=${this.isInRange(date, FieldDateTimePrecision.Week)}
				?data-disabled=${this.isDisabled(date, FieldDateTimePrecision.Week)}
				@click=${this.precision === FieldDateTimePrecision.Day ? html.nothing : this.handleItemClick(date, FieldDateTimePrecision.Week)}
				${this.datesController.observerIntersectionNavigation(date, FieldDateTimePrecision.Week)}
			>
				${!this.includeWeekNumber ? html.nothing : html`
					<div class='week-number' style='grid-column: week-number'>${date.weekOfYear?.format()}</div>
				`}
				${week.map(day => this.getDayTemplate(day))}
			</mo-grid>
		`
	}

	private getDayTemplate(day: DateTime) {
		return html`
			<div tabindex='0' role='button' class='day'
				style='grid-column: ${this.getColumnName(day)}'
				data-view=${this.view.key}
				?data-navigating=${this.isNavigating(day, FieldDateTimePrecision.Day)}
				?data-now=${this.isNow(day, FieldDateTimePrecision.Day)}
				?data-start=${this.isStart(day, FieldDateTimePrecision.Day)}
				?data-end=${this.isEnd(day, FieldDateTimePrecision.Day)}
				?data-in-range=${this.isInRange(day, FieldDateTimePrecision.Day)}
				?data-disabled=${this.isDisabled(day, FieldDateTimePrecision.Day)}
				@click=${this.precision === FieldDateTimePrecision.Week ? html.nothing : this.handleItemClick(day, FieldDateTimePrecision.Day)}
			>
				${day.format({ day: 'numeric' })}
			</div>
		`
	}

	private handleItemClick = (date: DateTime, precision: FieldDateTimePrecision) => {
		return () => {
			if (this.precision === precision) {
				if (this.isDisabled(date, precision)) {
					return
				}
				this.dateClick.dispatch(date)
				this.setNavigatingValue(date, 'smooth')
			} else {
				const nextView = this.view !== precision
					? precision
					: this.view === FieldDateTimePrecision.Year
						? FieldDateTimePrecision.Month
						: this.view === FieldDateTimePrecision.Month
							? FieldDateTimePrecision.Day
							: this.view
				this.setView(nextView, date)
			}
		}
	}

	private isDisabled(date: DateTime, precision: FieldDateTimePrecision) {
		return false as boolean
			|| (!!this.min && precision.isSmallerThan(date, this.min) && !precision.equals(date, this.min))
			|| (!!this.max && precision.isSmallerThan(this.max, date) && !precision.equals(this.max, date))
			|| (this.dateDisabled?.(date) ?? false)
	}

	private isNavigating(date: DateTime, precision: FieldDateTimePrecision) {
		if (this.view !== precision) {
			return false
		}

		if (precision === FieldDateTimePrecision.Week) {
			return precision.equals(this.navigationDate, date)
		}

		return this.navigationDate.year === date.year
			&& (precision < FieldDateTimePrecision.Month || this.navigationDate.month === date.month)
			&& (precision < FieldDateTimePrecision.Day || this.navigationDate.day === date.day)
	}

	private isNow(date: DateTime, precision: FieldDateTimePrecision) {
		return this.view === precision && precision.equals(date, CalendarDatesController.today)
	}

	private isStart(date: DateTime, precision: FieldDateTimePrecision) {
		return precision === this.precision && !!this.value?.start && precision.equals(date, this.value?.start)
	}

	private isEnd(date: DateTime, precision: FieldDateTimePrecision) {
		return precision === this.precision && !!this.value?.end && precision.equals(date, this.value?.end)
	}

	private isInRange(date: DateTime, precision: FieldDateTimePrecision) {
		return precision === this.precision && !!this.value?.start && !!this.value?.end
			&& precision.isSmallerThan(this.value.start, date)
			&& precision.isSmallerThan(date, this.value.end)
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'mo-calendar': Calendar
	}
}
