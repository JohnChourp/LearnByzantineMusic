/**
 * Milliseconds from [now] until the next calendar day begins, on the device's own clock, as the native `untilNextDay`
 * (ClickUp 1amndjnuxw8). Not always up to 24 hours: the day the clocks go back has 25.
 */
export function millisUntilNextDay(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}
