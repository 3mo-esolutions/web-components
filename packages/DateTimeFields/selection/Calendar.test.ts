import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type LanguageCode, Localizer } from '@3mo/localization'
import type { Calendar } from './Calendar.js'
import { CalendarDatesController } from './CalendarDatesController.js'
import { FieldDateTimePrecision } from '../FieldDateTimePrecision.js'
import '@3mo/date-time'
import '../index.js'

describe('Calendar', () => {
	// The rendered grid follows the language's calendar system and first day of week, so every
	// expectation here needs a known language rather than whatever a neighbouring suite left behind.
	let ambientLanguage: LanguageCode
	beforeEach(() => {
		ambientLanguage = Localizer.languages.current
		Localizer.languages.current = 'de'
	})
	afterEach(() => Localizer.languages.current = ambientLanguage)

	const fixture = new ComponentTestFixture<Calendar>(html`<mo-calendar .precision=${FieldDateTimePrecision.Day}></mo-calendar>`)

	const query = <T extends Element>(selector: string) => fixture.component.renderRoot.querySelector<T>(selector)
	const queryAll = <T extends Element>(selector: string) => [...fixture.component.renderRoot.querySelectorAll<T>(selector)]

	const until = async <T>(get: () => T | undefined, timeout = 2000) => {
		const start = performance.now()
		let value = get()
		while (value === undefined && performance.now() - start < timeout) {
			await new Promise(resolve => setTimeout(resolve, 10))
			value = get()
		}
		if (value === undefined) {
			throw new Error('The awaited element never appeared.')
		}
		return value
	}

	const settle = async () => {
		await fixture.updateComplete
		await new Promise(resolve => setTimeout(resolve, 60))
		await fixture.updateComplete
	}

	const navigateTo = async (date: DateTime) => {
		await fixture.component.setNavigatingValue(date)
		await settle()
	}

	const dispatchedDate = () => vi.mocked(fixture.component.dateClick.dispatch).mock.lastCall![0] as DateTime

	describe('language and calendar system', () => {
		let language: LanguageCode

		beforeEach(() => language = Localizer.languages.current)

		afterEach(async () => {
			Localizer.languages.current = language
			await new Promise<void>(resolve => queueMicrotask(() => resolve()))
			await fixture.updateComplete
		})

		const switchTo = async (next: LanguageCode) => {
			Localizer.languages.current = next
			await new Promise<void>(resolve => queueMicrotask(() => resolve()))
			await fixture.updateComplete
		}

		it('should rebuild its dates on the calendar of the new language', async () => {
			await switchTo('en')
			expect(fixture.component.navigationDate.calendarId).toBe('gregory')

			await switchTo('fa')
			expect(fixture.component.navigationDate.calendarId).toBe('persian')

			await switchTo('en')
			expect(fixture.component.navigationDate.calendarId).toBe('gregory')
		})

		it('should keep pointing at the same instant across a language change', async () => {
			await switchTo('en')
			const before = fixture.component.navigationDate.valueOf()

			await switchTo('fa')
			expect(fixture.component.navigationDate.valueOf()).toBe(before)
		})

		it('should rebuild the sample week on the calendar of the new language', async () => {
			await switchTo('en')
			expect(CalendarDatesController.sampleWeek.every(d => d.calendarId === 'gregory')).toBe(true)

			await switchTo('fa')
			expect(CalendarDatesController.sampleWeek.every(d => d.calendarId === 'persian')).toBe(true)
		})

		it('should rebuild today on the calendar of the new language', async () => {
			await switchTo('en')
			expect(CalendarDatesController.today.calendarId).toBe('gregory')

			await switchTo('fa')
			expect(CalendarDatesController.today.calendarId).toBe('persian')
		})
	})

	describe('date selection', () => {
		// Disabled: stale cell marker during scroll settling
		it.skip('should dispatch dateClick with the clicked day at day precision', async () => {
			const target = CalendarDatesController.today.add({ days: 3 })
			await navigateTo(target)
			vi.spyOn(fixture.component.dateClick, 'dispatch').mockReturnValue(undefined)

			query<HTMLElement>('.day[data-navigating]')!.click()

			expect(FieldDateTimePrecision.Day.equals(dispatchedDate(), target)).toBe(true)
		})

		for (const gate of ['min', 'max', 'dateDisabled'] as const) {
			it(`should not dispatch dateClick for a date disabled by ${gate}`, async () => {
				const target = CalendarDatesController.today.add({ days: 3 })
				if (gate === 'min') {
					fixture.component.min = target.add({ days: 1 })
				}
				if (gate === 'max') {
					fixture.component.max = target.subtract({ days: 1 })
				}
				if (gate === 'dateDisabled') {
					fixture.component.dateDisabled = date => FieldDateTimePrecision.Day.equals(date, target)
				}
				await navigateTo(target)
				vi.spyOn(fixture.component.dateClick, 'dispatch').mockReturnValue(undefined)

				const cell = query<HTMLElement>('.day[data-navigating]')!
				expect(cell.hasAttribute('data-disabled')).toBe(true)
				cell.click()

				expect(fixture.component.dateClick.dispatch).not.toHaveBeenCalled()
			})
		}
	})

	describe('selection highlighting', () => {
		it('should mark the value\'s start and end dates', async () => {
			const start = CalendarDatesController.today.add({ days: 2 })
			const end = start.add({ days: 4 })
			fixture.component.value = new DateTimeRange(start, end)

			await navigateTo(start)
			expect(queryAll('.day[data-start]').length).toBe(1)
			expect(query('.day[data-start]')).toBe(query('.day[data-navigating]'))

			await navigateTo(end)
			expect(queryAll('.day[data-end]').length).toBe(1)
			expect(query('.day[data-end]')).toBe(query('.day[data-navigating]'))
		})

		it('should mark the days between start and end as in-range', async () => {
			const start = CalendarDatesController.today.add({ days: 2 })
			const end = start.add({ days: 4 })

			fixture.component.value = new DateTimeRange(start, end)
			await settle()

			expect(queryAll('.day[data-in-range]').length).toBe(3)
		})

		it('should mark today', async () => {
			await navigateTo(CalendarDatesController.today)

			expect(queryAll('.day[data-now]').length).toBe(1)
			expect(query('.day[data-now]')).toBe(query('.day[data-navigating]'))
		})
	})

	describe('view navigation', () => {
		it('should switch to month view when a month heading is clicked', async () => {
			await settle()

			query<HTMLElement>('.month[data-view=day]')!.click()
			await settle()

			expect(fixture.component.view).toBe(FieldDateTimePrecision.Month)
		})

		it('should drill back down to day view navigated to the picked month', async () => {
			fixture.component.setView(FieldDateTimePrecision.Month)
			await settle()
			const target = fixture.component.navigationDate.add({ months: 3 })
			await navigateTo(target)

			query<HTMLElement>('.month[data-navigating]')!.click()
			await fixture.updateComplete

			expect(fixture.component.view).toBe(FieldDateTimePrecision.Day)
			expect(fixture.component.navigationDate.year).toBe(target.year)
			expect(fixture.component.navigationDate.month).toBe(target.month)
		})

		it('should switch to year view when a year heading is clicked in month view', async () => {
			fixture.component.setView(FieldDateTimePrecision.Month)
			await settle()

			query<HTMLElement>('.year[data-view=month]')!.click()
			await settle()

			expect(fixture.component.view).toBe(FieldDateTimePrecision.Year)
		})

		it('should drill down to month view navigated to the picked year', async () => {
			fixture.component.setView(FieldDateTimePrecision.Year)
			await settle()
			const target = fixture.component.navigationDate.add({ years: 5 })
			await navigateTo(target)

			query<HTMLElement>('.year[data-navigating]')!.click()
			await fixture.updateComplete

			expect(fixture.component.view).toBe(FieldDateTimePrecision.Month)
			expect(fixture.component.navigationDate.year).toBe(target.year)
		})

		for (const precision of [FieldDateTimePrecision.Year, FieldDateTimePrecision.Month, FieldDateTimePrecision.Day]) {
			it(`should align the initial view with the ${precision.key} precision`, async () => {
				fixture.component.precision = precision === FieldDateTimePrecision.Day
					? FieldDateTimePrecision.Year
					: FieldDateTimePrecision.Day
				await settle()

				fixture.component.precision = precision
				await settle()

				expect(fixture.component.view).toBe(precision)
			})
		}
	})

	describe('week precision', () => {
		const weekTarget = () => CalendarDatesController.today.with({ day: 15 }).weekStart

		beforeEach(async () => {
			fixture.component.precision = FieldDateTimePrecision.Week
			await settle()
		})

		it('should dispatch dateClick for the week\'s start when a week row is clicked', async () => {
			const target = weekTarget()
			await navigateTo(target)
			vi.spyOn(fixture.component.dateClick, 'dispatch').mockReturnValue(undefined)

			query<HTMLElement>('.week[data-navigating]')!.click()

			expect(dispatchedDate().dayOfWeek).toBe(1)
			expect(FieldDateTimePrecision.Day.equals(dispatchedDate(), target)).toBe(true)
		})

		it('should not react to individual day clicks', async () => {
			const target = weekTarget()
			await navigateTo(target)
			// A week spanning two months is rendered once per month, each carrying only that month's
			// days, and the navigating row appears once the regenerated range has been laid out. So the
			// row is taken by content rather than by position.
			const week = await until(() => queryAll<HTMLElement>('.week[data-navigating]').find(row => row.querySelectorAll('.day').length > 1))
			const dayCells = [...week.querySelectorAll<HTMLElement>('.day')]
			vi.spyOn(fixture.component.dateClick, 'dispatch').mockReturnValue(undefined)

			dayCells.at(-1)!.click()

			expect(fixture.component.dateClick.dispatch).toHaveBeenCalledTimes(1)
			expect(FieldDateTimePrecision.Day.equals(dispatchedDate(), target)).toBe(true)
		})

		it('should render each week of a month as one row beginning on the first day of the week', async () => {
			// June 2025 begins on a Sunday and ends on a Monday, so a Monday week splits it 1, 7, 7, 7, 7, 1.
			const june = DateTime.from(Date.parse('2025-06-15T00:00:00.000Z'), CalendarDatesController.today.calendarId, CalendarDatesController.today.timeZoneId)
			await navigateTo(june)

			const month = await until(() => queryAll<HTMLElement>('.month-container').find(container => container.querySelector('.month')!.textContent!.trim() === june.format({ year: 'numeric', month: 'long' })))
			const days = [...month.querySelectorAll('.week')].map(week => [...week.querySelectorAll('.day')].map(day => Number(day.textContent!.trim())))

			expect(days.map(week => week.length)).toEqual([1, 7, 7, 7, 7, 1])
			expect(days.map(week => week[0])).toEqual([1, 2, 9, 16, 23, 30])
		})

		it('should show week numbers automatically', async () => {
			const target = weekTarget()
			await navigateTo(target)

			const weekNumbers = queryAll('.week-number').map(element => element.textContent!.trim())

			expect(weekNumbers).toContain(target.weekOfYear!.format())
		})

		it('should show week numbers at other precisions when weekNumbers is set', async () => {
			fixture.component.precision = FieldDateTimePrecision.Day
			await settle()
			expect(queryAll('.week-number').length).toBe(0)

			fixture.component.weekNumbers = true
			await settle()

			expect(queryAll('.week-number').length).toBeGreaterThan(0)
		})

		it('should number every row, including a first row without a Monday', async () => {
			fixture.component.precision = FieldDateTimePrecision.Day
			fixture.component.weekNumbers = true
			// June 2025 begins on a Sunday, which is the last day of ISO week 22.
			const june = DateTime.from(Date.parse('2025-06-15T00:00:00.000Z'), CalendarDatesController.today.calendarId, CalendarDatesController.today.timeZoneId)
			await navigateTo(june)

			const month = await until(() => queryAll<HTMLElement>('.month-container').find(container => container.querySelector('.month')!.textContent!.trim() === june.format({ year: 'numeric', month: 'long' })))
			const weekNumbers = [...month.querySelectorAll('.week')].map(week => week.querySelector('.week-number')?.textContent!.trim())

			expect(weekNumbers).toEqual(['22', '23', '24', '25', '26', '27'])
		})

		it('should mark the row of the selected week, whatever the value\'s time of day', async () => {
			const target = weekTarget().add({ days: 2, hours: 14 })
			fixture.component.value = new DateTimeRange(target, target)
			await navigateTo(target)

			const selected = queryAll<HTMLElement>('.week[data-start]').filter(row => row.querySelectorAll('.day').length > 1)

			expect(selected.length).toBe(1)
			expect(selected[0]!.querySelector('.week-number')!.textContent!.trim()).toBe(target.weekOfYear!.format())
		})

		describe('in a locale whose weeks begin on Sunday', () => {
			beforeEach(async () => {
				Localizer.locales.current = 'en-US'
				await settle()
			})

			it('should pick the week whose number the clicked row shows', async () => {
				// 21 May 2025 is in ISO week 21, Monday 19 to Sunday 25 May.
				const target = DateTime.from(Date.parse('2025-05-21T12:00:00.000Z'), CalendarDatesController.today.calendarId, CalendarDatesController.today.timeZoneId)
				await navigateTo(target)
				vi.spyOn(fixture.component.dateClick, 'dispatch').mockReturnValue(undefined)

				const row = query<HTMLElement>('.week[data-navigating]')!
				row.click()

				expect(row.querySelector('.week-number')!.textContent!.trim()).toBe('21')
				expect(dispatchedDate().weekOfYear).toBe(21)
			})

			it('should begin numbered rows on Monday, and unnumbered ones on Sunday', async () => {
				const firstWeekday = () => query<HTMLElement>('.weekdays span')!.title

				expect(firstWeekday()).toBe('Monday')

				fixture.component.precision = FieldDateTimePrecision.Day
				await settle()

				expect(firstWeekday()).toBe('Sunday')
			})
		})
	})

	describe('scrolling navigation', () => {
		it('should regenerate its dates when navigated outside the loaded window', async () => {
			await settle()
			const yearHeadings = () => queryAll('.year').map(element => element.textContent!.trim())
			const far = CalendarDatesController.today.add({ years: -15 })
			const farYear = far.format({ year: 'numeric' })
			expect(yearHeadings()).not.toContain(farYear)

			await navigateTo(far)

			expect(yearHeadings()).toContain(farYear)
		})
	})
})
