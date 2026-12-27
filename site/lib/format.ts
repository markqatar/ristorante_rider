/** Format a monetary amount with a currency code prefix, e.g. "QAR 12.50". */
export function formatCurrency(amount: number, currency = 'QAR'): string {
  const n = (Math.round((amount + Number.EPSILON) * 100) / 100).toFixed(2)
  return `${currency} ${n}`
}

/** Round to 2 decimals (money-safe). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}
