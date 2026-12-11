/** When a note was last saved, as the native `SimpleDateFormat("dd/MM/yyyy HH:mm:ss")` writes it, in local time. */
export function noteDate(epochMs: number): string {
  const date = new Date(epochMs);
  const two = (value: number): string => String(value).padStart(2, '0');
  const day = [two(date.getDate()), two(date.getMonth() + 1), String(date.getFullYear()).padStart(4, '0')].join('/');
  return `${day} ${[date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(':')}`;
}
