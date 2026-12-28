// The public presenter view has a single source: fictional fixtures.
// A missing flag selects the protected, approved-only catalogue.
export const isDemo = process.env.EXPO_PUBLIC_CREW_PERKS_DEMO === "1";
