// Bidirectional text helpers — PURE, client-safe (round 3 design §1.12).
//
// In Arabic (RTL) a signed amount or percentage such as "−5,00" or "−50%" is reordered by the
// Unicode bidi algorithm and the minus sign ends up on the wrong side. Inside an i18n
// interpolation (where JSX <bdi dir="ltr"> cannot be used) the value is wrapped in
// LEFT-TO-RIGHT ISOLATE … POP DIRECTIONAL ISOLATE, the plain-text equivalent of <bdi dir="ltr">,
// e.g. t('cart.offerBadge', { amount: ltr('−50%') }).

const LRI = '⁦'
const PDI = '⁩'

/** `s` isolated as left-to-right text (LRI + s + PDI). */
export function ltr(s: string): string {
  return LRI + s + PDI
}
