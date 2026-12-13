export const LIMITS = Object.freeze({
  MAX_REQUESTS: 35,
  MAX_SCAN_TIME_MS: 90000,
  MAX_CONCURRENT_SHOPS: 3,
  MAX_NEW_PRODUCTS_PER_SHOP: 4,
  MAX_CATALOGS_PER_SHOP: 3
});

export function createResourceManager() {
  const startedAt = Date.now();

  let requests = 0;

  return {
    canContinue() {
      return (
        requests < LIMITS.MAX_REQUESTS &&
        Date.now() - startedAt < LIMITS.MAX_SCAN_TIME_MS
      );
    },

    reserveRequest() {
      if (!this.canContinue()) {
        throw new Error(
          "Limita de scanare a fost atinsa"
        );
      }

      requests++;

      return true;
    },

    remaining() {
      return Math.max(
        0,
        LIMITS.MAX_REQUESTS - requests
      );
    },

    stats() {
      return {
        requests,
        remaining: this.remaining(),
        durationMs: Date.now() - startedAt,
        limitReached: !this.canContinue()
      };
    }
  };
}
