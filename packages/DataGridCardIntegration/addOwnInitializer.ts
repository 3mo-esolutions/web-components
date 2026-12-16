import { type ReactiveElement } from '@a11d/lit'

type Initializer = (element: ReactiveElement) => void
type ReactiveElementConstructor = { addInitializer(initializer: Initializer): void, _initializers?: Array<Initializer> }

/**
 * Adds an initializer to the class itself, rather than to the class it inherits its initializers from.
 *
 * Lit's "addInitializer" pushes into "(this._initializers ??= [])", which resolves to the base class's
 * array whenever the class was prepared before the base received any initializer of its own - leaking
 * the initializer to every component of the application, depending on module load order.
 */
export function addOwnInitializer<T extends ReactiveElementConstructor>(constructor: T, initializer: (instance: ReactiveElement) => void) {
	if (!Object.prototype.hasOwnProperty.call(constructor, '_initializers')) {
		constructor._initializers = [...constructor._initializers ?? []]
	}
	constructor.addInitializer(initializer)
}
