import './polyfills/Intl.Locale.js'
import { PureEventDispatcher, isServer } from '@a11d/lit'
import { LocalStorage } from '@a11d/local-storage'
import { type LanguageCode, type Locale } from './LanguageCode.js'

class Locales {
	private readonly storage = new LocalStorage<string | undefined>('Localizer.Language', undefined)

	/**
	 * The locale in effect, kept until one of its inputs announces a change: views ask for it thousands of times a frame,
	 * and working it out reads the URL, the storage and the browser's languages.
	 */
	private resolved?: Intl.Locale

	/** Dispatched with the locale in effect after one is assigned. */
	readonly change = new PureEventDispatcher<Intl.Locale>()

	constructor() {
		if (!isServer) {
			window.addEventListener('storage', ({ key }) => (key === this.storage['name'] || key === null) && this.forget())
			window.addEventListener('languagechange', () => this.forget())
			window.addEventListener('popstate', () => this.forget())
		}
	}

	/**
	 * The locale the application runs in: the one selected through the `lang` URL parameter or assigned here,
	 * otherwise the browser's. A selection that names no region adopts the one of the browser's matching language.
	 * A change shows once announced: an assignment here, another tab's, the browser's languages, or a navigation through
	 * the history (`history.pushState` and a write to the storage in this tab announce nothing).
	 */
	get current(): Intl.Locale {
		return this.resolved ??= Locales.resolve(this.tag)
	}

	/** `undefined` forgets the selection, so the browser's locale is in effect again. */
	set current(value: Locale | undefined) {
		this.storage.value = value === undefined ? undefined : String(new Intl.Locale(value))
		this.forget()
		this.change.dispatch(this.current)
	}

	private forget() {
		this.resolved = undefined
	}

	/**
	 * The tag selected, given the region (and script) of the browser's matching language where it names none. Its own
	 * extensions stay, so `en-u-fw-sun` reads as `en-GB-u-fw-sun` in a British browser rather than as American English.
	 */
	private get tag() {
		const preferences = navigator?.languages ?? []
		const tag = window?.location.search.split('lang=')[1]?.split('&')[0] || this.storage.value || preferences[0] || 'en'
		const locale = Locales.parse(tag)
		if (!locale || locale.region) {
			return tag
		}
		const preference = preferences.map(Locales.parse).find(preference => preference?.language === locale.language && preference.region)
		return !preference ? tag : String(new Intl.Locale(locale, { script: locale.script ?? preference.script, region: preference.region }))
	}

	private static parse(tag: string) {
		try {
			return new Intl.Locale(tag)
		} catch {
			return undefined
		}
	}

	private static resolve(tag: string) {
		return Locales.parse(tag) ?? new Intl.Locale('en')
	}
}

type Dictionary = Map<string, string | Array<string>>
type DictionaryLike = Dictionary | Record<string, string | Array<string>>
type AddParameters =
	| [language: LanguageCode, dictionary: DictionaryLike]
	| [dictionariesByLanguage: Partial<Record<LanguageCode, DictionaryLike>>]
class Dictionaries {
	private readonly byLanguageCode = new Map<LanguageCode, Dictionary>()

	get(languageCode: LanguageCode) {
		return this.byLanguageCode.get(languageCode) ?? new Map()
	}

	add(...parameters: AddParameters) {
		if (typeof parameters[0] === 'object') {
			const [dictionariesByLanguage] = parameters as [Record<LanguageCode, DictionaryLike>]
			for (const [languageCode, dictionary] of Object.entries(dictionariesByLanguage)) {
				this.add(languageCode as LanguageCode, dictionary)
			}
			return
		}
		const [languageCode, dictionary] = parameters as [LanguageCode, DictionaryLike]
		const d = dictionary instanceof Map ? dictionary : new Map(Object.entries(dictionary))
		const existingDictionary = this.byLanguageCode.get(languageCode)
		const newDictionary = new Map([...(existingDictionary ?? []), ...d])
		this.byLanguageCode.set(languageCode, newDictionary)
	}
}

export class Localizer {
	static readonly locales = new Locales()
	static readonly dictionaries = new Dictionaries()

	/** @deprecated Use `Localizer.locales`. */
	static readonly languages = {
		change: new PureEventDispatcher<LanguageCode>(),
		get current() {
			return Localizer.locales.current.language as LanguageCode
		},
		set current(value: LanguageCode) {
			Localizer.locales.current = value
		},
	}

	static {
		Localizer.locales.change.subscribe(locale => Localizer.languages.change.dispatch(locale.language as LanguageCode))
	}
}

globalThis.Localizer = Localizer

declare global {
	var Localizer: typeof import('./Localizer.js').Localizer
}
