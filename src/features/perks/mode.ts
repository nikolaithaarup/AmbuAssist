// The public presenter view has a single source: fictional fixtures.
// A missing flag selects the protected, approved-only catalogue.
export const isDemo = process.env.EXPO_PUBLIC_CREW_PERKS_DEMO === "1";

// The protected readiness build uses the same fixtures inside the normal tools.
// This flag must never unlock the signed-out presenter, including on deep links.
export const isDemoCatalogue = isDemo || process.env.EXPO_PUBLIC_CREW_PERKS_REVIEW === "1";
