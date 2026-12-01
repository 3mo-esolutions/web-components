import { html } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type FieldFetchableSelect } from './index.js'
import './FieldFetchableSelect.js'
import { type Mock } from 'vitest'

type SearchParameters = { page?: number, keyword?: string }
type FetchableSelect = FieldFetchableSelect<any, SearchParameters>

const fruits = ['Apple', 'Banana', 'Cherry']

const tick = (duration = 0) => new Promise(resolve => setTimeout(resolve, duration))

async function settle(component: FetchableSelect) {
	await component.updateComplete
	await tick(30)
	await component.updateComplete
}

async function waitUntil(predicate: () => boolean, timeout = 2000) {
	const start = Date.now()
	while (!predicate() && Date.now() - start < timeout) {
		await tick(10)
	}
}

const optionTexts = (component: FetchableSelect) => component.options.map(option => option.text)

const visibleOptionTexts = (component: FetchableSelect) => component.options
	.filter(option => !option.hasAttribute('data-search-no-match'))
	.map(option => option.text)

const hintText = (component: FetchableSelect) => {
	const hint = component.renderRoot.querySelector('#hint') as HTMLElement
	return getComputedStyle(hint).display === 'none' ? undefined : hint.textContent?.trim()
}

async function openMenu(component: FetchableSelect) {
	component.open = true
	await settle(component)
	await waitUntil(() => !!component.popoverElement?.matches(':popover-open'))
}

async function focusIn(component: FetchableSelect) {
	component['focusController'].focusIn()
	await settle(component)
}

async function type(component: FetchableSelect, keyword: string) {
	const input = component.searchInputElement!
	input.value = keyword
	input.dispatchEvent(new Event('input', { bubbles: true }))
	await settle(component)
}

async function closeMenu(component?: FetchableSelect) {
	if (!component) {
		return
	}
	component.open = false
	await component.updateComplete
	const popover = component.popoverElement
	if (popover) {
		popover.open = false
		if (popover.matches(':popover-open')) {
			popover.hidePopover()
		}
		await popover.updateComplete
	}
}

describe('FieldFetchableSelect', () => {
	let fetchSpy: Mock<(parameters?: SearchParameters) => Promise<Array<any>>>

	beforeEach(() => {
		fetchSpy = vi.fn(() => Promise.resolve([...fruits]))
	})

	const fetchDelegate = (parameters?: SearchParameters) => fetchSpy(parameters)

	const fixture = new ComponentTestFixture<FetchableSelect>(html`
		<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate}></mo-field-fetchable-select>
	`)

	afterEach(() => closeMenu(fixture.component))

	describe('fetching', () => {
		it('should fetch on connection and render an option per fetched item', async () => {
			await waitUntil(() => fixture.component.options.length === fruits.length)
			await settle(fixture.component)

			expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(undefined)
			expect(optionTexts(fixture.component)).toEqual(fruits)
		})

		it('should dispatch dataFetch with the fetched data', async () => {
			await settle(fixture.component)
			const dataFetchSpy = vi.fn()
			fixture.component.dataFetch.subscribe(dataFetchSpy)

			await fixture.component.requestFetch()
			await settle(fixture.component)

			expect(dataFetchSpy).toHaveBeenCalledExactlyOnceWith(fruits)
		})

		it('should toggle the "fetching" attribute while the fetch is pending', async () => {
			await settle(fixture.component)
			expect(fixture.component.hasAttribute('fetching')).toBe(false)
			let resolveFetch!: (data: Array<any>) => void
			fetchSpy.mockReturnValue(new Promise<Array<any>>(resolve => resolveFetch = resolve))

			const fetching = fixture.component.requestFetch()
			await waitUntil(() => fixture.component.hasAttribute('fetching'))
			expect(fixture.component.hasAttribute('fetching')).toBe(true)

			resolveFetch([...fruits])
			await fetching
			await settle(fixture.component)

			expect(fixture.component.hasAttribute('fetching')).toBe(false)
		})

		it('should re-fetch when parameters change', async () => {
			await settle(fixture.component)
			fetchSpy.mockClear()

			fixture.component.parameters = { page: 2 }
			await settle(fixture.component)

			expect(fetchSpy).toHaveBeenCalledExactlyOnceWith({ page: 2 })
		})

		it('should not re-fetch when parameters are replaced by a structurally equal object', async () => {
			fixture.component.parameters = { page: 2 }
			await settle(fixture.component)
			fetchSpy.mockClear()

			fixture.component.parameters = { page: 2 }
			fixture.component.requestUpdate()
			await settle(fixture.component)

			expect(fetchSpy).not.toHaveBeenCalled()
		})

		it('should re-fetch on demand via requestFetch()', async () => {
			await settle(fixture.component)
			fetchSpy.mockClear()

			await fixture.component.requestFetch()
			await settle(fixture.component)

			expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(undefined)
		})
	})

	describe('while the first fetch is pending', () => {
		beforeEach(() => {
			fetchSpy.mockImplementation(() => new Promise(() => { }))
		})

		const pendingFixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate}></mo-field-fetchable-select>
		`)

		afterEach(() => closeMenu(pendingFixture.component))

		it('should say it is loading', async () => {
			await openMenu(pendingFixture.component)

			expect(hintText(pendingFixture.component)).toBe('Loading')
		})
	})

	describe('options rendering', () => {
		it('should render at most optionsRenderLimit fetched options', async () => {
			await waitUntil(() => fixture.component.options.length === fruits.length)

			fixture.component.optionsRenderLimit = 2
			await settle(fixture.component)

			expect(optionTexts(fixture.component)).toEqual(['Apple', 'Banana'])
		})

		it('should render fetched options through optionTemplate when provided', async () => {
			await settle(fixture.component)
			fetchSpy.mockResolvedValue([{ code: 'DE', label: 'Germany' }, { code: 'FR', label: 'France' }])
			fixture.component.optionTemplate = (data: any) => html`<mo-option value=${data.code} .data=${data}>${data.label}</mo-option>`

			await fixture.component.requestFetch()
			await waitUntil(() => fixture.component.options.length === 2)
			await settle(fixture.component)

			expect(optionTexts(fixture.component)).toEqual(['Germany', 'France'])
			expect(fixture.component.options.map(option => option.getAttribute('value'))).toEqual(['DE', 'FR'])
		})

		describe('with slotted options', () => {
			const slottedFixture = new ComponentTestFixture<FetchableSelect>(html`
				<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate}>
					<mo-option value='static'>Static</mo-option>
				</mo-field-fetchable-select>
			`)

			it('should keep slotted static options alongside fetched options', async () => {
				await waitUntil(() => slottedFixture.component.options.length === fruits.length + 1)
				await settle(slottedFixture.component)

				expect(optionTexts(slottedFixture.component)).toEqual(['Static', ...fruits])
			})
		})
	})

	describe('value reconciliation', () => {
		let resolveFetch!: (data: Array<any>) => void

		beforeEach(() => {
			fetchSpy.mockReturnValue(new Promise<Array<any>>(resolve => resolveFetch = resolve))
		})

		const deferredFixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' value='1' .fetch=${fetchDelegate}></mo-field-fetchable-select>
		`)

		it('should resolve a value set before the fetch completed once the options arrive', async () => {
			expect(deferredFixture.component.options.length).toBe(0)
			expect(deferredFixture.component.valueInputElement.value).toBe('')

			resolveFetch([...fruits])
			await waitUntil(() => deferredFixture.component.valueInputElement.value === 'Banana')

			expect(deferredFixture.component.value).toBe(1)
			expect(deferredFixture.component.valueInputElement.value).toBe('Banana')
		})

		it('should keep the selection when a re-fetch reorders the data', async () => {
			resolveFetch([...fruits])
			await waitUntil(() => deferredFixture.component.valueInputElement.value === 'Banana')
			fetchSpy.mockImplementation(() => Promise.resolve([...fruits].reverse()))

			await deferredFixture.component.requestFetch()
			await settle(deferredFixture.component)

			expect(deferredFixture.component.data).toBe('Banana')
			expect(deferredFixture.component.valueInputElement.value).toBe('Banana')
		})

		it('should keep a clicked option selected when a re-fetch reorders the data', async () => {
			resolveFetch([...fruits])
			await waitUntil(() => deferredFixture.component.options.length === fruits.length)
			deferredFixture.component.options[2]!.click()
			await settle(deferredFixture.component)
			expect(deferredFixture.component.data).toBe('Cherry')
			fetchSpy.mockImplementation(() => Promise.resolve([...fruits].reverse()))

			await deferredFixture.component.requestFetch()
			await settle(deferredFixture.component)

			expect(deferredFixture.component.data).toBe('Cherry')
			expect(deferredFixture.component.valueInputElement.value).toBe('Cherry')
		})

		it('should keep the selection when a re-fetch returns the same data', async () => {
			resolveFetch([...fruits])
			await waitUntil(() => deferredFixture.component.valueInputElement.value === 'Banana')
			fetchSpy.mockImplementation(() => Promise.resolve([...fruits]))

			await deferredFixture.component.requestFetch()
			await settle(deferredFixture.component)

			expect(deferredFixture.component.value).toBe(1)
			expect(deferredFixture.component.valueInputElement.value).toBe('Banana')
		})
	})

	describe('selecting the only option', () => {
		let resolveFetch!: (data: Array<any>) => void

		beforeEach(() => {
			fetchSpy.mockImplementation(() => new Promise<Array<any>>(resolve => resolveFetch = resolve))
		})

		const singleFixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' autoSelectSingle .fetch=${fetchDelegate}></mo-field-fetchable-select>
		`)

		const valueTemplate = (fruit: string) => html`<mo-option value=${fruit}>${fruit}</mo-option>`

		async function answer(component: FetchableSelect, data: Array<any>) {
			resolveFetch(data)
			await waitUntil(() => !component.fetcherController.pending && component.fetcherController.value?.length === data.length)
			await settle(component)
		}

		function spyOnChanges(component: FetchableSelect) {
			const spies = { change: vi.fn(), dataChange: vi.fn(), indexChange: vi.fn() }
			component.change.subscribe(spies.change)
			component.dataChange.subscribe(spies.dataChange)
			component.indexChange.subscribe(spies.indexChange)
			return spies
		}

		describe('when a fetch returns one item', () => {
			it('should select it', async () => {
				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe(0)
				expect(singleFixture.component.index).toBe(0)
				expect(singleFixture.component.data).toBe('Apple')
				expect(singleFixture.component.options[0]!.selected).toBe(true)
				expect(singleFixture.component.valueInputElement.value).toBe('Apple')
			})

			it('should dispatch change, dataChange and indexChange once', async () => {
				const spies = spyOnChanges(singleFixture.component)

				await answer(singleFixture.component, ['Apple'])

				expect(spies.change).toHaveBeenCalledExactlyOnceWith(0)
				expect(spies.dataChange).toHaveBeenCalledExactlyOnceWith('Apple')
				expect(spies.indexChange).toHaveBeenCalledExactlyOnceWith(0)
			})

			it('should leave the menu closed', async () => {
				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.open).toBe(false)
			})

			it('should select it as the only member when multiple', async () => {
				singleFixture.component.multiple = true

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toEqual([0])
				expect(singleFixture.component.data).toEqual(['Apple'])
			})

			it('should select it while disabled or readonly', async () => {
				singleFixture.component.disabled = true
				singleFixture.component.readonly = true

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.data).toBe('Apple')
			})

			it('should select it next to a default entry', async () => {
				singleFixture.component.default = 'None'

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.data).toBe('Apple')
				expect(singleFixture.component.index).toBe(1)
			})

			it('should replace a value that none of the options has', async () => {
				singleFixture.component.optionTemplate = valueTemplate
				singleFixture.component.value = 'Banana'
				const spies = spyOnChanges(singleFixture.component)

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe('Apple')
				expect(spies.change).toHaveBeenCalledExactlyOnceWith('Apple')
			})

			it('should not dispatch when the option is selected already', async () => {
				singleFixture.component.optionTemplate = valueTemplate
				singleFixture.component.value = 'Apple'
				const spies = spyOnChanges(singleFixture.component)

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe('Apple')
				expect(singleFixture.component.valueInputElement.value).toBe('Apple')
				expect(spies.change).not.toHaveBeenCalled()
			})

			it('should not select a disabled option', async () => {
				singleFixture.component.optionTemplate = (fruit: string) => html`<mo-option disabled value=${fruit}>${fruit}</mo-option>`

				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBeUndefined()
			})

			it('should let the selection be cleared afterwards', async () => {
				await answer(singleFixture.component, ['Apple'])

				singleFixture.component.value = undefined
				await settle(singleFixture.component)

				expect(singleFixture.component.data).toBeUndefined()
				expect(singleFixture.component.valueInputElement.value).toBe('')
			})
		})

		describe('when fetching again', () => {
			beforeEach(() => singleFixture.component.optionTemplate = valueTemplate)

			it('should select the item again once it was cleared', async () => {
				await answer(singleFixture.component, ['Apple'])
				singleFixture.component.value = undefined
				await settle(singleFixture.component)

				singleFixture.component.requestFetch()
				await waitUntil(() => singleFixture.component.fetcherController.pending)
				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe('Apple')
			})

			it('should not dispatch when the same item returns', async () => {
				await answer(singleFixture.component, ['Apple'])
				const spies = spyOnChanges(singleFixture.component)

				singleFixture.component.requestFetch()
				await waitUntil(() => singleFixture.component.fetcherController.pending)
				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe('Apple')
				expect(spies.change).not.toHaveBeenCalled()
			})

			it('should select the one item of other parameters in place of the previous one', async () => {
				await answer(singleFixture.component, ['Apple'])
				const spies = spyOnChanges(singleFixture.component)

				singleFixture.component.parameters = { page: 2 }
				await waitUntil(() => singleFixture.component.fetcherController.pending)
				await answer(singleFixture.component, ['Banana'])

				expect(singleFixture.component.value).toBe('Banana')
				expect(singleFixture.component.valueInputElement.value).toBe('Banana')
				expect(spies.change).toHaveBeenCalledExactlyOnceWith('Banana')
			})

			it('should keep the selection made among several items when one of the others returns alone', async () => {
				await answer(singleFixture.component, [...fruits])
				singleFixture.component.options[2]!.click()
				await settle(singleFixture.component)

				singleFixture.component.requestFetch()
				await waitUntil(() => singleFixture.component.fetcherController.pending)
				await answer(singleFixture.component, ['Apple'])

				expect(singleFixture.component.value).toBe('Apple')
			})
		})

		describe('when a fetch returns several items or none', () => {
			it('should select none of several', async () => {
				const spies = spyOnChanges(singleFixture.component)

				await answer(singleFixture.component, [...fruits])

				expect(singleFixture.component.value).toBeUndefined()
				expect(spies.change).not.toHaveBeenCalled()
			})

			it('should select nothing of none', async () => {
				const spies = spyOnChanges(singleFixture.component)

				await answer(singleFixture.component, [])

				expect(singleFixture.component.value).toBeUndefined()
				expect(spies.change).not.toHaveBeenCalled()
			})

			it('should not select the only one rendered of several', async () => {
				singleFixture.component.optionsRenderLimit = 1

				await answer(singleFixture.component, [...fruits])

				expect(singleFixture.component.options.length).toBe(1)
				expect(singleFixture.component.value).toBeUndefined()
			})
		})

		describe('with a slotted option', () => {
			const slottedFixture = new ComponentTestFixture<FetchableSelect>(html`
				<mo-field-fetchable-select label='Select' autoSelectSingle .fetch=${fetchDelegate}>
					<mo-option value='static'>Static</mo-option>
				</mo-field-fetchable-select>
			`)

			it('should leave the choice between it and the one fetched item', async () => {
				await answer(slottedFixture.component, ['Apple'])

				expect(slottedFixture.component.options.length).toBe(2)
				expect(slottedFixture.component.value).toBeUndefined()
			})
		})

		describe('without autoSelectSingle', () => {
			const plainFixture = new ComponentTestFixture<FetchableSelect>(html`
				<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate}></mo-field-fetchable-select>
			`)

			it('should not select the one fetched item', async () => {
				await answer(plainFixture.component, ['Apple'])

				expect(plainFixture.component.value).toBeUndefined()
			})

			it('should select it once autoSelectSingle is set', async () => {
				await answer(plainFixture.component, ['Apple'])

				plainFixture.component.autoSelectSingle = true
				await settle(plainFixture.component)

				expect(plainFixture.component.data).toBe('Apple')
			})
		})

		describe('when searching on the server', () => {
			const searchingFixture = new ComponentTestFixture<FetchableSelect>(html`
				<mo-field-fetchable-select label='Select' searchable autoSelectSingle
					.fetch=${fetchDelegate}
					.searchParameters=${(keyword: string) => ({ keyword })}
				></mo-field-fetchable-select>
			`)

			afterEach(() => closeMenu(searchingFixture.component))

			it('should not select the one result of a search', async () => {
				await answer(searchingFixture.component, [...fruits])
				fetchSpy.mockImplementation(() => Promise.resolve(['Banana']))
				await focusIn(searchingFixture.component)

				await type(searchingFixture.component, 'ban')
				await waitUntil(() => visibleOptionTexts(searchingFixture.component).join() === 'Banana')
				await settle(searchingFixture.component)

				expect(visibleOptionTexts(searchingFixture.component)).toEqual(['Banana'])
				expect(searchingFixture.component.value).toBeUndefined()
			})
		})
	})

	describe('searchParameters', () => {
		const searchParameters = (keyword: string) => ({ keyword })

		const searchFixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' searchable
				.fetch=${fetchDelegate}
				.searchParameters=${searchParameters}
			></mo-field-fetchable-select>
		`)

		afterEach(() => closeMenu(searchFixture.component))

		it('should fetch with parameters merged with searchParameters of the keyword when typing', async () => {
			searchFixture.component.parameters = { page: 1 }
			await settle(searchFixture.component)
			await focusIn(searchFixture.component)
			fetchSpy.mockClear()

			await type(searchFixture.component, 'ban')
			await settle(searchFixture.component)

			expect(fetchSpy).toHaveBeenCalledExactlyOnceWith({ page: 1, keyword: 'ban' })
		})

		it('should pass the query as typed, without lower-casing it', async () => {
			await settle(searchFixture.component)
			await focusIn(searchFixture.component)
			fetchSpy.mockClear()

			await type(searchFixture.component, 'BaN')
			await settle(searchFixture.component)

			expect(fetchSpy).toHaveBeenCalledExactlyOnceWith({ keyword: 'BaN' })
		})

		it('should coalesce consecutive keystrokes into a single throttled fetch', async () => {
			await settle(searchFixture.component)
			await focusIn(searchFixture.component)
			fetchSpy.mockClear()
			const input = searchFixture.component.searchInputElement!

			for (const keyword of ['b', 'ba', 'ban', 'bana', 'banan']) {
				input.value = keyword
				input.dispatchEvent(new Event('input', { bubbles: true }))
				await tick(50)
			}
			await tick(700)
			await settle(searchFixture.component)

			expect(fetchSpy.mock.calls.length).toBe(2)
			expect(fetchSpy.mock.calls[0]).toEqual([{ keyword: 'b' }])
			expect(fetchSpy.mock.lastCall).toEqual([{ keyword: 'banan' }])
		})

		it('should render the search results instead of the initially fetched options while a keyword is present', async () => {
			fetchSpy.mockImplementation(parameters => Promise.resolve(parameters?.keyword ? ['Banana bread'] : [...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			expect(optionTexts(searchFixture.component)).toEqual(fruits)

			await focusIn(searchFixture.component)
			await type(searchFixture.component, 'ban')
			await waitUntil(() => searchFixture.component.options.length === 1)

			expect(optionTexts(searchFixture.component)).toEqual(['Banana bread'])
		})

		it('should restore the initially fetched options when the keyword is cleared', async () => {
			fetchSpy.mockImplementation(parameters => Promise.resolve(parameters?.keyword ? ['Banana bread'] : [...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			await focusIn(searchFixture.component)
			await type(searchFixture.component, 'ban')
			await waitUntil(() => searchFixture.component.options.length === 1)

			await type(searchFixture.component, '')
			await waitUntil(() => searchFixture.component.options.length === fruits.length)

			expect(optionTexts(searchFixture.component)).toEqual(fruits)
		})

		it('should say it is searching until the server answers, and then that nothing matches', async () => {
			let resolveSearch!: (data: Array<any>) => void
			fetchSpy.mockImplementation(parameters => parameters?.keyword
				? new Promise<Array<any>>(resolve => resolveSearch = resolve)
				: Promise.resolve([...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			await focusIn(searchFixture.component)

			await type(searchFixture.component, 'zzz')
			await settle(searchFixture.component)

			expect(hintText(searchFixture.component)).toBe('Searching')

			resolveSearch([])
			await waitUntil(() => hintText(searchFixture.component) === 'No results')

			expect(hintText(searchFixture.component)).toBe('No results')
		})

		it('should not show the results of what was typed before while searching for what is typed now', async () => {
			let resolveCherry: ((data: Array<any>) => void) | undefined
			fetchSpy.mockImplementation(parameters => parameters?.keyword === 'cher'
				? new Promise<Array<any>>(resolve => resolveCherry = resolve)
				: Promise.resolve(parameters?.keyword ? ['Banana bread'] : [...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			await focusIn(searchFixture.component)
			await type(searchFixture.component, 'ban')
			await waitUntil(() => optionTexts(searchFixture.component).join() === 'Banana bread')

			await type(searchFixture.component, 'cher')

			expect(optionTexts(searchFixture.component)).toEqual([])
			expect(hintText(searchFixture.component)).toBe('Searching')

			await waitUntil(() => !!resolveCherry)
			resolveCherry!(['Cherry pie'])
			await waitUntil(() => searchFixture.component.options.length === 1)

			expect(optionTexts(searchFixture.component)).toEqual(['Cherry pie'])
		})

		it('should make the first search result the active option', async () => {
			fetchSpy.mockImplementation(parameters => Promise.resolve(parameters?.keyword ? ['Banana bread', 'Banana split'] : [...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			await focusIn(searchFixture.component)

			await type(searchFixture.component, 'ban')
			const input = searchFixture.component.searchInputElement!
			await waitUntil(() => !!input.ariaActiveDescendantElement && input.ariaActiveDescendantElement === searchFixture.component.options[0])

			expect(input.ariaActiveDescendantElement?.textContent?.trim()).toBe('Banana bread')
		})

		it('should say to type when the server has nothing to show before a search', async () => {
			fetchSpy.mockImplementation(parameters => Promise.resolve(parameters?.keyword ? ['Banana bread'] : []))
			await searchFixture.component.requestFetch()
			await waitUntil(() => searchFixture.component.options.length === 0)

			await openMenu(searchFixture.component)

			expect(hintText(searchFixture.component)).toBe('Type to search')
		})

		it('should restore a clicked selection once the option re-enters the fetched window', async () => {
			fetchSpy.mockImplementation(parameters => Promise.resolve(parameters?.keyword ? ['Banana bread'] : [...fruits]))
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			searchFixture.component.options[2]!.click()
			await settle(searchFixture.component)
			expect(searchFixture.component.data).toBe('Cherry')

			await focusIn(searchFixture.component)
			await type(searchFixture.component, 'ban')
			await waitUntil(() => searchFixture.component.options.length === 1)

			await type(searchFixture.component, '')
			await waitUntil(() => searchFixture.component.options.length === fruits.length)
			await settle(searchFixture.component)

			expect(searchFixture.component.data).toBe('Cherry')
			expect(searchFixture.component.options[2]!.selected).toBe(true)
		})

		it('should filter the already-fetched options locally when searchParameters is not set', async () => {
			await waitUntil(() => fixture.component.options.length === fruits.length)
			fixture.component.searchable = true
			await focusIn(fixture.component)
			fetchSpy.mockClear()

			await type(fixture.component, 'ban')

			expect(fetchSpy).not.toHaveBeenCalled()
			expect(visibleOptionTexts(fixture.component)).toEqual(['Banana'])
		})
	})

	describe('sizing', () => {
		let resolveFetch!: (data: Array<any>) => void

		beforeEach(() => fetchSpy.mockReturnValue(new Promise<Array<any>>(resolve => resolveFetch = resolve)))

		const fixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' searchable .fetch=${fetchDelegate}
				.searchParameters=${(keyword: string) => ({ keyword })}
			></mo-field-fetchable-select>
		`)

		// Sizes to its content, so the field is as wide as it wants to be.
		const container = document.createElement('div')
		container.style.display = 'inline-flex'
		beforeEach(() => { document.body.append(container); container.append(fixture.component) })
		afterEach(() => container.remove())

		const select = () => fixture.component
		// The field's content cell; its chrome is constant, apart from the dropdown icon's font arriving over the network.
		const width = () => select().renderRoot.querySelector('#input-container')!.getBoundingClientRect().width

		afterEach(() => closeMenu(select()))

		it('should keep its width as the options load and as a search replaces them', async () => {
			await settle(select())
			expect(select().options.length).toBe(0)
			const initial = width()

			resolveFetch(['A fetched option text that is much longer than the field'])
			await waitUntil(() => select().options.length === 1)
			await settle(select())
			expect(width()).toBe(initial)

			fetchSpy.mockResolvedValue(['Another', 'An even longer search result than the fetched option text'])
			await focusIn(select())
			await type(select(), 'an')
			await waitUntil(() => select().options.length === 2)
			await settle(select())

			expect(select().renderRoot.querySelector('#sizer')).toBeNull()
			expect(width()).toBe(initial)
		})
	})
})
