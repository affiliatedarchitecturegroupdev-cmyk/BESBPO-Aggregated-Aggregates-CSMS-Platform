export function field(form: FormData, key: string, max = 200): string {
  return String(form.get(key) ?? "")
    .trim()
    .slice(0, max);
}
export const money = (cents: number): string => `R${(cents / 100).toFixed(2)}`;
