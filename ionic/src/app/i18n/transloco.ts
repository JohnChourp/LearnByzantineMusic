import { type EnvironmentProviders, Injectable, isDevMode } from '@angular/core';
import {
  type Translation,
  type TranslocoLoader,
  type TranslocoTranspiler,
  type TranspileParams,
  provideTransloco,
  provideTranslocoTranspiler,
} from '@jsverse/transloco';

import { LANGUAGE_ENGLISH, LANGUAGE_GREEK } from '../settings/app-language';

import { androidString, pluralQuantity } from './android-format';
import { PORT_STRINGS } from './port-strings';

/**
 * The texts ship inside the app, as the native resources do: each language is its own lazily loaded chunk,
 * generated from `strings.xml` by `scripts/convert-strings.mjs`, so nothing is fetched over the network. The few
 * texts of the port itself (`port-strings.ts`) are added to them.
 */
@Injectable({ providedIn: 'root' })
export class BundledStringsLoader implements TranslocoLoader {
  async getTranslation(lang: string): Promise<Translation> {
    return lang === LANGUAGE_ENGLISH
      ? { ...(await import('./strings/en.json')).default, ...PORT_STRINGS.en }
      : { ...(await import('./strings/el.json')).default, ...PORT_STRINGS.el };
  }
}

/**
 * Android's formatting instead of Transloco's `{{ }}`: `translate(key, { args: [a, b] })` is
 * `getString(id, a, b)`, and `translate(key)` is `getString(id)`, which leaves the text as it is.
 */
@Injectable({ providedIn: 'root' })
export class AndroidFormatTranspiler implements TranslocoTranspiler {
  transpile({ value, params }: TranspileParams): unknown {
    if (typeof value !== 'string') {
      return value;
    }
    const args = params?.['args'];
    return asText(androidString(value, Array.isArray(args) ? args : undefined));
  }
}

/** ▶ (U+25B6) not already followed by a presentation selector: the only emoji-capable symbol the texts use. */
const EMOJI_CAPABLE = /\u25B6(?![\uFE0E\uFE0F])/g;

/**
 * The texts' symbols drawn as text, as Android draws them: iOS shows a bare ▶ as a coloured emoji (07 before |
 * after, iPhone item 20), so each gets the text presentation selector U+FE0E, which changes nothing elsewhere.
 */
export function asText(value: string): string {
  return value.replace(EMOJI_CAPABLE, '\u25B6\uFE0E');
}

/** The key of the quantity of the `<plurals>` [key] that Android picks for [count]. */
export function pluralKey(key: string, count: number): string {
  return `${key}.${pluralQuantity(count)}`;
}

/** `getQuantityString(id, count, count)`, the way the native screens call it: the count is also the argument. */
export function pluralParams(count: number): { args: [number] } {
  return { args: [count] };
}

export function provideAppTransloco(): EnvironmentProviders[] {
  return [
    ...provideTransloco({
      config: {
        availableLangs: [LANGUAGE_GREEK, LANGUAGE_ENGLISH],
        defaultLang: LANGUAGE_GREEK,
        fallbackLang: LANGUAGE_GREEK,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { logMissingKey: true, useFallbackTranslation: false, allowEmpty: false },
      },
      loader: BundledStringsLoader,
    }),
    provideTranslocoTranspiler(AndroidFormatTranspiler),
  ];
}
