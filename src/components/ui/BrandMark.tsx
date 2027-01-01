import Svg, { Path } from 'react-native-svg';
import MARK from '../../../assets/branding/mark.json';

/** The artwork and a hair of breathing room, so the glyph fills `size`. */
const VIEW_BOX = '1.6 0 45.6 45.6';
/**
 * The same, around the point the eye reads as the middle. The leaf is light and
 * the letter heavy, so centring the outline leaves the D low and to the left.
 */
const CENTRED_SIDE = 48.4;
const CENTRED_BOX = [MARK.centre[0]! - CENTRED_SIDE / 2, MARK.centre[1]! - CENTRED_SIDE / 2, CENTRED_SIDE, CENTRED_SIDE].join(' ');

/**
 * The Daily Mint mark: a D with a mint leaf growing out of its curve.
 *
 * Its geometry is `assets/branding/mark.json`, which the icon generator reads
 * too, so the app and its launcher icon cannot drift apart. The splash turns
 * the same D into the ring Home is built around.
 */
export function BrandMark({
  size = 48,
  color,
  leafColor,
  ground,
  centred = false,
  accessibilityHidden = false,
}: {
  size?: number;
  /** The letter. */
  color: string;
  leafColor: string;
  /** What the mark sits on: the clean gap around the leaf is drawn in it. */
  ground: string;
  /** Set it wherever the mark is in the middle of something: a circle, a page. */
  centred?: boolean;
  accessibilityHidden?: boolean;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={centred ? CENTRED_BOX : VIEW_BOX}
      accessibilityElementsHidden={accessibilityHidden}
      importantForAccessibility={accessibilityHidden ? 'no-hide-descendants' : 'auto'}
    >
      <Path
        d={MARK.letter}
        fill="none"
        stroke={color}
        strokeWidth={MARK.stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Two paths, not one with a stroke behind its fill: `paint-order` is not
          something the native renderer knows. */}
      <Path d={MARK.leaf} fill={ground} stroke={ground} strokeWidth={MARK.gap} />
      <Path d={MARK.leaf} fill={leafColor} />
    </Svg>
  );
}
