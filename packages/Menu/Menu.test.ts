import { Component, component, html, query, render } from '@a11d/lit'
import { ComponentTestFixture } from '@a11d/lit-testing'
import { userEvent } from 'vitest/browser'
import { SelectableListSelectability } from '@3mo/list'
import { MenuAlignment } from './MenuAlignment.js'
import { MenuPlacement } from './MenuPlacement.js'
import { type Menu } from './Menu.js'
import { type MenuItem } from './MenuItem.js'
import './index.js'

describe('Menu', () => {
	const tick = () => new Promise(resolve => setTimeout(resolve))

	function createMenuItem(text: string) {
		const container = document.body.appendChild(document.createElement('div'))
		render(html`<mo-menu-item>${text}</mo-menu-item>`, container)
		const item = container.querySelector('mo-menu-item')!
		item.remove()
		container.remove()
		return item
	}

	describe('auto-closing', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
				<mo-list-item>Item 2</mo-list-item>
				<mo-nested-menu-item>
					Item 3
					<mo-menu slot='submenu'>
						<mo-menu-item>Item 3.1</mo-menu-item>
						<mo-list-item>Item 3.2</mo-list-item>
					</mo-menu>
				</mo-nested-menu-item>
				<mo-nested-menu-item>Item 4</mo-nested-menu-item>
				<mo-nested-menu-item>
					<span>Item 5</span>
					<mo-menu slot='submenu'>
						<mo-menu-item>Item 5.1</mo-menu-item>
					</mo-menu>
				</mo-nested-menu-item>
			</mo-menu>
		`)

		afterEach(async () => {
			fixture.component.open = false
			await fixture.updateComplete
		})

		it('should close when a menu item is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelector('mo-menu-item')
			item?.click()

			expect(fixture.component.open).toBe(false)
		})

		it('should close when a list-item other than menu item is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelector('mo-list-item')
			item?.click()

			expect(fixture.component.open).toBe(false)
		})

		it('should not close when a nested-menu-item with submenu is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelectorAll('mo-nested-menu-item')[0]
			item?.click()

			expect(fixture.component.open).toBeTruthy()
		})

		it('should not close when the content of a nested-menu-item with submenu is clicked', () => {
			fixture.component.open = true

			fixture.component.querySelector<HTMLElement>('mo-nested-menu-item > span')?.click()

			expect(fixture.component.open).toBeTruthy()
		})

		it('should close when a nested-menu-item without submenu is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelectorAll('mo-nested-menu-item')[1]
			item?.click()

			expect(fixture.component.open).toBe(false)
		})

		it('should close when a menu-item in a submenu is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelector<MenuItem>('mo-nested-menu-item mo-menu-item')
			item?.click()

			expect(fixture.component.open).toBe(false)
		})

		it('should close when a list-item in a submenu is clicked', () => {
			fixture.component.open = true

			const item = fixture.component.querySelector<MenuItem>('mo-nested-menu-item mo-list-item')
			item?.click()

			expect(fixture.component.open).toBe(false)
		})
	})

	describe('disabled', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
			</mo-menu>
		`)

		afterEach(async () => {
			fixture.component.disabled = false
			fixture.component.open = false
			await fixture.updateComplete
		})

		it('should set pointer-events to "none" when disabled', async () => {
			fixture.component.disabled = true

			await fixture.updateComplete

			expect(getComputedStyle(fixture.component).pointerEvents).toBe('none')
		})

		it('should refuse to open while disabled', () => {
			const openChangeSpy = vi.fn()
			fixture.component.openChange.subscribe(openChangeSpy)
			fixture.component.disabled = true

			fixture.component.setOpen(true)

			expect(fixture.component.open).toBe(false)
			expect(openChangeSpy).not.toHaveBeenCalled()
		})
	})

	describe('focusing the menu itself', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
				<mo-menu-item>Item 2</mo-menu-item>
			</mo-menu>
		`)

		afterEach(async () => {
			fixture.component.open = false
			await fixture.updateComplete
		})

		it('should draw no outline around the list, which is focused only until an item is', async () => {
			fixture.component.open = true
			await fixture.updateComplete
			const list = fixture.component.renderRoot.querySelector<HTMLElement>('[part=list]')!
			list.focus()

			expect(fixture.component.shadowRoot!.activeElement).toBe(list)
			expect(getComputedStyle(list).outlineStyle).toBe('none')
		})
	})

	describe('revealing the selection', () => {
		const indices = [...new Array(60).keys()]
		const selectedIndex = 50

		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu selectability='single' .value=${[selectedIndex]}>
				${indices.map(index => html`<mo-selectable-list-item>Item ${index}</mo-selectable-list-item>`)}
			</mo-menu>
		`)

		const getPopover = () => fixture.component.renderRoot.querySelector('mo-popover')!

		async function open() {
			const popover = getPopover()
			popover.style.maxHeight = '100px'
			popover.style.overflowY = 'auto'
			const opened = new Promise<void>(resolve => popover.addEventListener('toggle', () => resolve(), { once: true }))
			fixture.component.open = true
			await fixture.updateComplete
			await opened
		}

		afterEach(async () => {
			fixture.component.open = false
			await fixture.updateComplete
		})

		it('should focus the selected item when opened', async () => {
			await open()

			expect(document.activeElement).toBe(fixture.component.items[selectedIndex]!)
		})

		it('should scroll the selected item into view when opened', async () => {
			await open()

			expect(getPopover().scrollTop).toBeGreaterThan(0)
			const item = fixture.component.items[selectedIndex]!
			const itemRect = item.getBoundingClientRect()
			const popoverRect = getPopover().getBoundingClientRect()
			expect(itemRect.top).toBeGreaterThanOrEqual(popoverRect.top)
			expect(itemRect.bottom).toBeLessThanOrEqual(popoverRect.bottom)
		})

		it('should re-read the selection on every opening', async () => {
			await open()
			fixture.component.open = false
			await fixture.updateComplete

			fixture.component.value = [10]
			await open()

			expect(document.activeElement).toBe(fixture.component.items[10]!)
		})
	})

	describe('opening via the anchor\'s keyboard', () => {
		@component('test-menu-anchor')
		class TestMenuAnchor extends Component {
			@query('#menu') readonly menu!: Menu
			@query('#sibling') readonly siblingMenu!: Menu
			@query('#trigger') readonly trigger!: HTMLButtonElement

			protected override get template() {
				return html`
					<button id='trigger'>Trigger</button>
					<mo-menu id='menu' .anchor=${this}>
						<mo-menu-item>Item 1</mo-menu-item>
						<mo-menu-item>Item 2</mo-menu-item>
					</mo-menu>
					<mo-menu id='sibling' .anchor=${this}>
						<mo-menu-item>Sibling item</mo-menu-item>
					</mo-menu>
				`
			}
		}

		const fixture = new ComponentTestFixture(() => new TestMenuAnchor())

		beforeEach(tick)

		afterEach(async () => {
			fixture.component?.menu?.setOpen(false)
			fixture.component?.siblingMenu?.setOpen(false)
			await fixture.component?.menu?.updateComplete
			await fixture.component?.siblingMenu?.updateComplete
		})

		function keydown(target: EventTarget, key: string, init?: KeyboardEventInit) {
			const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init })
			target.dispatchEvent(event)
			return event
		}

		for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown']) {
			it(`should open while closed, preventing the page scroll (${key})`, () => {
				const event = keydown(fixture.component, key)

				expect(fixture.component.menu.open).toBe(true)
				expect(event.defaultPrevented).toBe(true)
			})
		}

		it('should not open on a key something around the anchor has already claimed', () => {
			document.addEventListener('keydown', event => event.preventDefault(), { once: true, capture: true })

			keydown(fixture.component, 'Home')

			expect(fixture.component.menu.open).toBe(false)
		})

		it('should close on Tab while open', () => {
			fixture.component.menu.setOpen(true)

			keydown(fixture.component, 'Tab')

			expect(fixture.component.menu.open).toBe(false)
		})

		it('should not open on those keys when manual', async () => {
			fixture.component.menu.manual = true
			fixture.component.siblingMenu.manual = true
			await Promise.all([fixture.component.menu.updateComplete, fixture.component.siblingMenu.updateComplete])

			const event = keydown(fixture.component, 'ArrowDown')

			expect(fixture.component.menu.open).toBe(false)
			expect(event.defaultPrevented).toBe(false)
		})

		for (const modifier of ['ctrlKey', 'shiftKey'] as const) {
			it(`should ignore keys with ${modifier === 'ctrlKey' ? 'ctrl' : 'shift'} held`, () => {
				keydown(fixture.component, 'ArrowDown', { [modifier]: true })

				expect(fixture.component.menu.open).toBe(false)
			})
		}

		it('should ignore keys arriving from within another menu, so a submenu\'s keystrokes never open the parent\'s siblings', async () => {
			fixture.component.menu.setOpen(true)
			await fixture.component.menu.updateComplete

			keydown(fixture.component.menu.items[0]!, 'ArrowDown')

			expect(fixture.component.siblingMenu.open).toBe(false)
		})

		async function muteSiblingMenu() {
			fixture.component.siblingMenu.manual = true
			await fixture.component.siblingMenu.updateComplete
		}

		it('should not open for the anchor\'s synthesised Enter click when preventOpenOnAnchorEnter', async () => {
			await muteSiblingMenu()
			fixture.component.menu.target = 'trigger'
			fixture.component.menu.preventOpenOnAnchorEnter = true

			keydown(fixture.component, 'Enter')
			await new Promise(resolve => setTimeout(resolve, 30))

			expect(fixture.component.menu.open).toBe(false)
		})

		it('should open for the anchor\'s synthesised Enter click otherwise', async () => {
			await muteSiblingMenu()
			fixture.component.menu.target = 'trigger'
			const popover = fixture.component.menu.renderRoot.querySelector('mo-popover')!
			const opened = new Promise<void>(resolve => popover.addEventListener('toggle', () => resolve(), { once: true }))

			const event = keydown(fixture.component, 'Enter')
			await opened

			expect(fixture.component.menu.open).toBe(true)
			expect(event.defaultPrevented).toBe(true)
		})
	})

	describe('open state', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
			</mo-menu>
		`)

		afterEach(async () => {
			fixture.component.setOpen(false)
			await fixture.updateComplete
		})

		it('should dispatch openChange only when setOpen actually changes the state', () => {
			const openChangeSpy = vi.fn()
			fixture.component.openChange.subscribe(openChangeSpy)

			fixture.component.setOpen(true)
			fixture.component.setOpen(true)
			fixture.component.setOpen(false)
			fixture.component.setOpen(false)

			expect(openChangeSpy.mock.calls).toEqual([[true], [false]])
		})
	})

	describe('value and selection', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu selectability='single'>
				<mo-selectable-list-item>Item 1</mo-selectable-list-item>
				<mo-selectable-list-item>Item 2</mo-selectable-list-item>
				<mo-selectable-list-item>Item 3</mo-selectable-list-item>
			</mo-menu>
		`)

		beforeEach(tick)

		afterEach(async () => {
			fixture.component.setOpen(false)
			await fixture.updateComplete
		})

		it('should adopt the value and dispatch change with the selected indices when an item is picked', async () => {
			const changeSpy = vi.fn()
			fixture.component.change.subscribe(changeSpy)

			fixture.component.items[1]!.click()
			await fixture.updateComplete

			expect(fixture.component.value).toEqual([1])
			expect(changeSpy).toHaveBeenCalledExactlyOnceWith([1])
		})

		it('should reflect a programmatically assigned value on its items without dispatching change', async () => {
			const changeSpy = vi.fn()
			fixture.component.change.subscribe(changeSpy)

			fixture.component.value = [2]
			await fixture.updateComplete
			await fixture.component.items[2]!.updateComplete

			expect((fixture.component.items as unknown as Array<{ selected: boolean }>).map(item => item.selected)).toEqual([false, false, true])
			expect(fixture.component.items[2]!.getAttribute('aria-checked')).toBe('true')
			expect(changeSpy).not.toHaveBeenCalled()
		})

		for (const [selectability, role] of [[SelectableListSelectability.Single, 'menuitemradio'], [SelectableListSelectability.Multiple, 'menuitemcheckbox']] as const) {
			it(`should announce its selectable items as ${role} (${selectability})`, async () => {
				fixture.component.selectability = selectability

				await fixture.updateComplete

				expect(fixture.component.items.map(item => item.getAttribute('role'))).toEqual(Array(3).fill(role))
			})
		}
	})

	describe('openWith', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
			</mo-menu>
		`)

		const getPopover = () => fixture.component.renderRoot.querySelector('mo-popover')!

		afterEach(async () => {
			fixture.component.setOpen(false)
			await fixture.updateComplete
		})

		it('should open at a mouse event\'s coordinates, preventing its default', async () => {
			const event = new MouseEvent('contextmenu', { clientX: 42, clientY: 84, cancelable: true })

			fixture.component.openWith(event)
			await fixture.updateComplete

			expect(fixture.component.open).toBe(true)
			expect(event.defaultPrevented).toBe(true)
			expect(getPopover().coordinates).toEqual([42, 84])
		})

		it('should open at plainly given coordinates', async () => {
			fixture.component.openWith([120, 160])
			await fixture.updateComplete

			expect(fixture.component.open).toBe(true)
			expect(getPopover().coordinates).toEqual([120, 160])
		})
	})

	describe('popover plumbing', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item 1</mo-menu-item>
			</mo-menu>
		`)

		const getPopover = () => fixture.component.renderRoot.querySelector('mo-popover')!

		beforeEach(tick)

		afterEach(async () => {
			fixture.component.setOpen(false)
			await fixture.updateComplete
		})

		it('should forward placement, alignment and target to its popover', async () => {
			fixture.component.placement = MenuPlacement.BlockStart
			fixture.component.alignment = MenuAlignment.End
			fixture.component.target = 'trigger'

			await fixture.updateComplete

			expect(getPopover().placement).toBe(MenuPlacement.BlockStart)
			expect(getPopover().alignment).toBe(MenuAlignment.End)
			expect(getPopover().target).toBe('trigger')
		})

		it('should re-dispatch the list\'s itemsChange with the menu items', async () => {
			const itemsChangeSpy = vi.fn()
			fixture.component.itemsChange.subscribe(itemsChangeSpy)

			const item = createMenuItem('Item 2')
			fixture.component.appendChild(item)
			await new Promise(resolve => setTimeout(resolve, 30))

			expect(itemsChangeSpy).toHaveBeenCalled()
			expect(itemsChangeSpy.mock.lastCall![0]).toEqual(fixture.component.items)
			expect(fixture.component.items).toContain(item)
		})
	})

	describe('announcing its anchor', () => {
		const fixture = new ComponentTestFixture<Menu>(html`
			<mo-menu>
				<mo-menu-item>Item</mo-menu-item>
			</mo-menu>
		`)

		let anchor: HTMLButtonElement
		let other: HTMLButtonElement

		beforeEach(async () => {
			anchor = document.body.appendChild(document.createElement('button'))
			other = document.body.appendChild(document.createElement('button'))
			fixture.component.anchor = anchor
			await fixture.updateComplete
		})

		afterEach(() => {
			anchor.remove()
			other.remove()
		})

		it('should make the anchor a menu button', () => {
			expect(anchor.getAttribute('aria-haspopup')).toBe('menu')
			expect(anchor.getAttribute('aria-expanded')).toBe('false')
		})

		it('should follow the open state', async () => {
			fixture.component.setOpen(true)
			await fixture.updateComplete

			expect(anchor.getAttribute('aria-expanded')).toBe('true')
		})

		it('should hand the announcement over when the anchor changes', async () => {
			fixture.component.anchor = other
			await fixture.updateComplete

			expect(anchor.hasAttribute('aria-haspopup')).toBe(false)
			expect(anchor.hasAttribute('aria-expanded')).toBe(false)
			expect(other.getAttribute('aria-haspopup')).toBe('menu')
		})

		it('should announce nothing for a manual menu, which its anchor does not open', async () => {
			fixture.component.manual = true
			fixture.component.anchor = other
			await fixture.updateComplete

			expect(other.hasAttribute('aria-haspopup')).toBe(false)
			expect(anchor.hasAttribute('aria-haspopup')).toBe(false)
		})
	})

	describe('columns', () => {
		const rect = (element: Element) => element.getBoundingClientRect()
		const content = (item: Element) => rect(item.shadowRoot!.querySelector('slot:not([name])')!)
		const end = (item: Element) => rect(item.shadowRoot!.querySelector('slot[name=end]')!)

		async function open(menu: Menu) {
			const anchor = document.body.appendChild(document.createElement('button'))
			menu.anchor = anchor
			menu.open = true
			await vi.waitFor(() => expect(rect(menu.querySelector('*')!).width).toBeGreaterThan(0))
			return () => anchor.remove()
		}

		describe('with items with and without icons', () => {
			const fixture = new ComponentTestFixture<Menu>(html`
				<mo-menu>
					<mo-menu-item id='icon' icon='content_cut'>Cut<span slot='end'>Ctrl + X</span></mo-menu-item>
					<mo-menu-item id='plain'>Dictionary</mo-menu-item>
					<mo-line></mo-line>
					<mo-selectable-menu-item id='selectable'>Selectable</mo-selectable-menu-item>
					<mo-menu-item id='start'><span slot='start' style='display: inline-block; width: 24px'></span>Flag</mo-menu-item>
					<mo-nested-menu-item id='nested' icon='share'>
						Share
						<mo-menu-item slot='submenu' id='sub-icon' icon='mail'>Mail</mo-menu-item>
						<mo-menu-item slot='submenu' id='sub-plain'>Link</mo-menu-item>
						<mo-line slot='submenu'></mo-line>
					</mo-nested-menu-item>
				</mo-menu>
			`)

			beforeEach(() => open(fixture.component))

			const item = (id: string) => fixture.component.querySelector(`#${id}`)!

			it('should start the content of every item in the same column, after the icons', () => {
				const left = content(item('icon')).left

				expect(left).toBeGreaterThan(rect(item('icon').shadowRoot!.querySelector('[part=icon]')!).right)
				for (const id of ['plain', 'selectable', 'start', 'nested']) {
					expect(content(item(id)).left).toBe(left)
				}
			})

			it('should place start content in the column of the icons', () => {
				const start = rect(item('start').querySelector('[slot=start]')!)

				expect(start.left).toBe(rect(item('icon').shadowRoot!.querySelector('[part=icon]')!).left)
				expect(start.right).toBeLessThan(content(item('start')).left)
			})

			it('should place end content and the submenu chevron in a shared column after the content', () => {
				const left = end(item('icon')).left

				expect(left).toBeGreaterThanOrEqual(content(item('icon')).right)
				expect(end(item('nested')).left).toBe(left)
				expect(item('nested').shadowRoot!.querySelector('slot[name=end] > mo-icon')?.getAttribute('icon')).toBe('chevron_right')
			})

			it('should span separators over every column', () => {
				const line = rect(fixture.component.querySelector('mo-line')!)

				expect(line.left).toBe(rect(item('plain')).left)
				expect(line.right).toBe(rect(item('plain')).right)
			})

			it('should line up the items of a submenu among themselves', async () => {
				await userEvent.click(item('nested'))
				await expect.poll(() => rect(item('sub-plain')).width).toBeGreaterThan(0)

				expect(content(item('sub-plain')).left).toBe(content(item('sub-icon')).left)
				expect(content(item('sub-plain')).left).toBeGreaterThan(rect(item('sub-plain')).left + 16)
				expect(rect(fixture.component.querySelector('mo-line[slot=submenu]')!).width).toBe(rect(item('sub-plain')).width)
			})
		})

		describe('with items without icons', () => {
			const fixture = new ComponentTestFixture<Menu>(html`
				<mo-menu>
					<mo-menu-item>One</mo-menu-item>
					<mo-menu-item>Two</mo-menu-item>
				</mo-menu>
			`)

			beforeEach(() => open(fixture.component))

			it('should not indent the content for the empty column of the icons', () => {
				const item = fixture.component.querySelector('mo-menu-item')!

				expect(content(item).left - rect(item).left).toBe(parseFloat(getComputedStyle(item).paddingInlineStart))
			})
		})

		describe('with an item outside a menu', () => {
			const fixture = new ComponentTestFixture<MenuItem>(html`
				<mo-menu-item icon='home' style='width: 300px'>Home<span slot='end'>X</span></mo-menu-item>
			`)

			it('should give its content the space between the icon and the end', () => {
				const item = fixture.component
				const icon = rect(item.shadowRoot!.querySelector('[part=icon]')!)

				expect(content(item).left).toBe(icon.right + 16)
				expect(content(item).right).toBe(end(item).left)
				expect(end(item).right).toBe(rect(item).right - parseFloat(getComputedStyle(item).paddingInlineEnd))
			})
		})
	})
})
