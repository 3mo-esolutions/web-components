import { css } from '@a11d/lit'

/**
 * The hover state layer and the press wave of a list item, drawn on the item's own `::before` and `::after`,
 * which exist only while it is hovered or pressed.
 */
export class ListItemRipple {
	static readonly styles = css`
		:host {
			--_ripple-color: color-mix(in srgb, var(--mo-color-gray), var(--mo-color-accent) 25%);
		}

		:host(:not([disabled]):is(:hover, :active))::before, :host(:not([disabled]):is(:hover, :active))::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			pointer-events: none;
		}

		:host::before {
			background-color: var(--_ripple-color);
			opacity: 0;
		}

		:host::after {
			opacity: 0;
			background: radial-gradient(closest-side, var(--_ripple-color) max(100% - 70px, 65%), transparent 100%) no-repeat center / var(--_ripple-size, 0px) var(--_ripple-size, 0px);
			transition: opacity 375ms linear;
			animation: var(--_ripple-animation, none) 450ms cubic-bezier(0.2, 0, 0, 1);
		}

		@media (hover: hover) {
			:host(:hover)::before {
				opacity: 0.08;
			}
		}

		:host(:active)::after {
			opacity: 0.12;
			transition-duration: 105ms;
		}

		@keyframes ripple-a {
			from {
				background-size: var(--_ripple-initial-size) var(--_ripple-initial-size);
				background-position: calc(50% + var(--_ripple-x)) calc(50% + var(--_ripple-y));
			}
		}

		@keyframes ripple-b {
			from {
				background-size: var(--_ripple-initial-size) var(--_ripple-initial-size);
				background-position: calc(50% + var(--_ripple-x)) calc(50% + var(--_ripple-y));
			}
		}

		@media (forced-colors: active) {
			:host::before, :host::after {
				display: none;
			}
		}
	`

	/**
	 * Starts the wave of the innermost pressed item from the press point, under an animation name other than its last,
	 * as reusing a name never restarts an animation. The pressed item's ancestors lose theirs, as they are `:active` as well.
	 */
	static press(event: PointerEvent, [item, ...ancestors]: ReadonlyArray<HTMLElement>) {
		if (!item) {
			return
		}
		for (const ancestor of ancestors) {
			ancestor.style.removeProperty('--_ripple-size')
		}
		const animation = getComputedStyle(item).getPropertyValue('--_ripple-animation').trim() === 'ripple-a' ? 'ripple-b' : 'ripple-a'
		const { left, top, width, height } = item.getBoundingClientRect()
		const maxDimension = Math.max(width, height)
		item.style.setProperty('--_ripple-x', `${event.clientX - left - width / 2}px`)
		item.style.setProperty('--_ripple-y', `${event.clientY - top - height / 2}px`)
		item.style.setProperty('--_ripple-initial-size', `${Math.floor(maxDimension * 0.2)}px`)
		item.style.setProperty('--_ripple-size', `${Math.hypot(width, height) + 10 + Math.max(0.35 * maxDimension, 75)}px`)
		item.style.setProperty('--_ripple-animation', animation)
	}
}
