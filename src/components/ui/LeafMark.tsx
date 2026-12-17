import Svg, { Path } from 'react-native-svg';

/**
 * The Daily Mint mark, as a component.
 *
 * Geometry is byte-identical to scripts/build-brand.mjs — the leaf blade and the
 * three-step vein. Three large steps, not five: at small sizes five collapsed
 * into an indistinct diagonal and the concept disappeared entirely.
 */
export interface LeafMarkProps {
  size?: number;
  /** Leaf colour. */
  color: string;
  /** Vein colour. Defaults to the leaf colour. */
  veinColor?: string;
  /** Draw the blade as an outline instead of a solid fill. */
  outline?: boolean;
  /** Crop the viewBox to the artwork, so the glyph fills `size`. */
  tight?: boolean;
  accessibilityHidden?: boolean;
}

export function LeafMark({
  size = 48,
  color,
  veinColor,
  outline = false,
  accessibilityHidden = false,
  tight = false,
}: LeafMarkProps) {
  const vein = veinColor ?? color;
  /*
   * The leaf spans 8..40 of a 48-unit box, so two thirds of `size` is empty
   * padding. At size 40 in the header that drew a 27dp glyph — which is why
   * raising the number alone never made the logo look bigger. `tight` crops
   * the box to the artwork plus a hair of breathing room.
   */
  const viewBox = tight ? '5 5 38 38' : '0 0 48 48';
  return (
    <Svg
      width={size}
      height={size}
      viewBox={viewBox}
      accessibilityElementsHidden={accessibilityHidden}
      importantForAccessibility={accessibilityHidden ? 'no-hide-descendants' : 'auto'}
    >
      {outline ? (
        <Path
          d="M8 40C8 18 18 8 40 8c0 22-10 32-32 32Z"
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
          opacity={0.35}
        />
      ) : (
        <Path d="M8 40C8 18 18 8 40 8c0 22-10 32-32 32Z" fill={color} />
      )}
      <Path
        d="M12 35h7v-7h7v-7h7v-7"
        fill="none"
        stroke={vein}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
