/**
 * A recording's date as the native hymn page's `DateFormat.getDateTimeInstance(MEDIUM, SHORT)`, in [language]:
 * «9 Δεκ 2026 2:05 μ.μ.», or «9 Δεκ 2026 14:05» on a phone that shows times in 24 hours (ClickUp 1amndjntq9d). In a
 * browser ([is24Hour] undefined) the time is as the language writes it. Android puts a plain space between the two.
 */
export function recordingDates(language: string, is24Hour: boolean | undefined): (millis: number) => string {
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' });
  const time = new Intl.DateTimeFormat(language, {
    hour: is24Hour === true ? '2-digit' : 'numeric',
    minute: '2-digit',
    ...(is24Hour === undefined ? {} : { hourCycle: is24Hour ? ('h23' as const) : ('h12' as const) }),
  });
  // The narrow space Android writes before «μ.μ.», which keeps the two on one line; some WebViews write a plain one.
  return (millis) => `${date.format(millis)} ${time.format(millis).replace(/\s(?=\D+$)/, '\u202f')}`;
}
