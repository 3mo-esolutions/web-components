import { html, nothing, render } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { type FieldFetchableSelect } from './index.js'
import './FieldFetchableSelect.js'
import { hideIfSingle } from './hideIfSingle.js'
import { type Mock } from 'vitest'

type FetchableSelect = FieldFetchableSelect<any, { page?: number, keyword?: string }>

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

const isHidden = (component: FetchableSelect) => getComputedStyle(component).display === 'none'

describe('hideIfSingle', () => {
	let fetchSpy: Mock<(parameters?: unknown) => Promise<Array<any>>>
	let resolveFetch!: (data: Array<any>) => void
	let rejectFetch!: (error: Error) => void

	beforeEach(() => {
		fetchSpy = vi.fn(() => new Promise<Array<any>>((resolve, reject) => {
			resolveFetch = resolve
			rejectFetch = reject
		}))
	})

	const fetchDelegate = (parameters?: unknown) => fetchSpy(parameters)

	async function answer(component: FetchableSelect, data: Array<any>) {
		await waitUntil(() => component.fetcherController.pending)
		resolveFetch(data)
		await waitUntil(() => !component.fetcherController.pending && component.fetcherController.value?.length === data.length)
		await settle(component)
	}

	async function fetchAgain(component: FetchableSelect) {
		component.requestFetch()
		await waitUntil(() => component.fetcherController.pending)
	}

	describe('hiding', () => {
		const fixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate} ${hideIfSingle()}></mo-field-fetchable-select>
		`)

		it('should show the field while the first fetch is pending', async () => {
			await settle(fixture.component)

			expect(isHidden(fixture.component)).toBe(false)
		})

		it('should hide the field when one item was fetched', async () => {
			await answer(fixture.component, ['Apple'])

			expect(isHidden(fixture.component)).toBe(true)
		})

		it('should hide the field when nothing was fetched', async () => {
			await answer(fixture.component, [])

			expect(isHidden(fixture.component)).toBe(true)
		})

		it('should show the field when several items were fetched', async () => {
			await answer(fixture.component, [...fruits])

			expect(isHidden(fixture.component)).toBe(false)
		})

		describe('when fetching again', () => {
			it('should keep the field hidden until the answer arrives', async () => {
				await answer(fixture.component, ['Apple'])

				await fetchAgain(fixture.component)
				await settle(fixture.component)

				expect(isHidden(fixture.component)).toBe(true)
			})

			it('should show the field again when several items return', async () => {
				await answer(fixture.component, ['Apple'])

				await fetchAgain(fixture.component)
				await answer(fixture.component, [...fruits])

				expect(isHidden(fixture.component)).toBe(false)
				expect(fixture.component.style.display).toBe('')
			})

			it('should hide the field when one item returns after several', async () => {
				await answer(fixture.component, [...fruits])

				await fetchAgain(fixture.component)
				await answer(fixture.component, ['Apple'])

				expect(isHidden(fixture.component)).toBe(true)
			})

			it('should show the field again when the fetch fails', async () => {
				await answer(fixture.component, ['Apple'])

				await fetchAgain(fixture.component)
				rejectFetch(new Error('Failed'))
				await waitUntil(() => !fixture.component.fetcherController.pending)
				await settle(fixture.component)

				expect(isHidden(fixture.component)).toBe(false)
			})
		})
	})

	describe('with autoSelectSingle', () => {
		const fixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' autoSelectSingle .fetch=${fetchDelegate} ${hideIfSingle()}></mo-field-fetchable-select>
		`)

		it('should select the only option of the hidden field', async () => {
			const change = vi.fn()
			fixture.component.change.subscribe(change)

			await answer(fixture.component, ['Apple'])

			expect(isHidden(fixture.component)).toBe(true)
			expect(fixture.component.data).toBe('Apple')
			expect(change).toHaveBeenCalledExactlyOnceWith(0)
		})
	})

	describe('when searching on the server', () => {
		const fixture = new ComponentTestFixture<FetchableSelect>(html`
			<mo-field-fetchable-select label='Select' searchable
				.fetch=${fetchDelegate}
				.searchParameters=${(keyword: string) => ({ keyword })}
				${hideIfSingle()}
			></mo-field-fetchable-select>
		`)

		afterEach(async () => {
			fixture.component.open = false
			await fixture.component.updateComplete
		})

		it('should not hide the field when a search finds one result', async () => {
			await answer(fixture.component, [...fruits])
			fetchSpy.mockImplementation(() => Promise.resolve(['Banana']))
			fixture.component['focusController'].focusIn()
			await settle(fixture.component)

			const input = fixture.component.searchInputElement!
			input.value = 'ban'
			input.dispatchEvent(new Event('input', { bubbles: true }))
			await waitUntil(() => fixture.component.options.length === 1)
			await settle(fixture.component)

			expect(fixture.component.options.map(option => option.text)).toEqual(['Banana'])
			expect(isHidden(fixture.component)).toBe(false)
		})
	})

	describe('placing and removing', () => {
		let container: HTMLElement

		beforeEach(() => {
			container = document.createElement('div')
			document.body.append(container)
		})

		afterEach(() => container.remove())

		const draw = (hides: boolean) => {
			render(html`<mo-field-fetchable-select label='Select' .fetch=${fetchDelegate} ${hides ? hideIfSingle() : nothing}></mo-field-fetchable-select>`, container)
			return container.querySelector<FetchableSelect>('mo-field-fetchable-select')!
		}

		it('should hide right away a field that has fetched one item before', async () => {
			const component = draw(false)
			await answer(component, ['Apple'])
			expect(isHidden(component)).toBe(false)

			draw(true)

			expect(isHidden(component)).toBe(true)
		})

		it('should show the field again when removed from it', async () => {
			const component = draw(true)
			await answer(component, ['Apple'])
			expect(isHidden(component)).toBe(true)

			draw(false)

			expect(isHidden(component)).toBe(false)
		})

		it('should no longer hide the field once removed from it', async () => {
			const component = draw(true)
			await answer(component, [...fruits])
			draw(false)

			await fetchAgain(component)
			await answer(component, ['Apple'])

			expect(isHidden(component)).toBe(false)
		})

		it('should throw on an element that is no fetchable select field', () => {
			expect(() => render(html`<div ${hideIfSingle()}></div>`, container)).toThrow('hideIfSingle can only be used on a fetchable select field')
		})
	})

	describe('as a module of its own', () => {
		it('should not be exported by the package entry', async () => {
			expect('hideIfSingle' in await import('./index.js')).toBe(false)
		})
	})
})
