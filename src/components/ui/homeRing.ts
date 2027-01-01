/**
 * The size of the ring at the top of Home.
 *
 * Shared with the splash, which ends by turning the logo into this very ring:
 * two copies of the numbers would let it land in the wrong place.
 */
export const HOME_RING_THICKNESS = 20;
export const homeRingSize = (windowWidth: number): number => Math.min(252, Math.round(windowWidth * 0.66));
