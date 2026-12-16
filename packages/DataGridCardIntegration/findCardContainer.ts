import { Card } from '@3mo/card'

/** Finds the closest card the given element renders in, along the path a composed event would bubble. */
export function findCardContainer(element: Element): Card | undefined {
	let node: Node | null = element
	while (node) {
		node = (node instanceof Element ? node.assignedSlot : null) ?? node.parentNode ?? (node instanceof ShadowRoot ? node.host : null)
		if (node instanceof Card) {
			return node
		}
	}
	return undefined
}
