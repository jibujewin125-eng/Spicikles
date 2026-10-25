/**
 * The product's "nearby traders" radius, in kilometres.
 *
 * The trader map and the farmer dashboard both use this so the two surfaces
 * cannot drift apart. Keep it a named constant: this was 200 km once, which
 * made "nearby" meaningless and hid the radius rule from reviewers.
 */
export const NEARBY_TRADER_RADIUS_KM = 20;
