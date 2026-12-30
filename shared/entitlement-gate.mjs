// Entitlement gate — SYNC Party (Ray Dec 30 law: no unpaid piece of any
// product, ever, without the proper channels; free access routes through
// the $1 first-month intro entitlement). Fail-closed: anything not
// positively verified as founder / paid / intro_1 is denied. This module
// decides only; the caller must supply a server-verified tier (never a
// client-claimed string) and enforce the decision on the route.
export const ENTITLED_TIERS = Object.freeze(['founder', 'paid', 'intro_1']);

export function decideEntitlement(input = {}) {
  const { tier, expiresAt = null, now = Date.now(), surface = 'app' } = input ?? {};
  if (!ENTITLED_TIERS.includes(tier)) {
    return Object.freeze({ allow: false, reason: 'unpaid_denied' });
  }
  if (expiresAt !== null) {
    const exp = typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt);
    if (!Number.isFinite(exp) || exp <= now) {
      return Object.freeze({ allow: false, reason: 'expired_denied' });
    }
  }
  return Object.freeze({ allow: true, reason: `entitled_${tier}` });
}
