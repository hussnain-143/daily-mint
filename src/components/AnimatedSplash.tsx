import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { HOME_RING_THICKNESS, homeRingSize } from '@/components/ui/homeRing';
import MARK from '../../assets/branding/mark.json';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Side of the mark's 48-unit box while it is the logo. */
const LOGO = 192;
/** Longer than either shape, so one dash can draw the letter and the ring. */
const DASH = 200;
/** How full the ring is when Home takes over and shows the real figure. */
const RING_SHARE = 0.36;

/**
 * Stage durations, in milliseconds. Named, so the total below is DERIVED from
 * them and cannot drift from a comment.
 */
const STAGE = {
  /** The mint ground opening from the centre. */
  ground: 320,
  /** A head start for the ground before the letter begins. */
  lead: 120,
  /** The D drawing itself in one line. */
  draw: 680,
  /** The leaf sprouting from its curve. */
  leaf: 300,
  /** The name follows the leaf by this much. */
  follow: 120,
  text: 300,
  /** The finished logo rests before anything moves on. */
  hold: 260,
} as const;

/** The D rounding off into Home's ring, and the splash clearing. */
const TURN_MS = 460;
const CLEAR_MS = 200;

/**
 * How long the logo takes at normal motion. It is zero under reduced motion,
 * and it never pads start-up: the app appears at max(animation, start-up).
 */
export const BRAND_ANIMATION_MS =
  STAGE.lead + STAGE.draw + Math.max(STAGE.leaf, STAGE.follow + STAGE.text) + STAGE.hold;

export interface AnimatedSplashProps {
  /** True once the database is open and preferences are loaded. */
  ready: boolean;
  /** Home comes next, so the logo may end as Home's ring. */
  toHome: boolean;
  /** A screen has been drawn underneath: clear away. */
  leaving: boolean;
  /** The animation has finished AND the app is ready to be mounted. */
  onComplete: () => void;
  /** Nothing of the splash is left on screen. */
  onGone: () => void;
  /**
   * Called once this screen has actually been laid out. The native splash is
   * hidden here, not earlier: dismissing it before its replacement is drawn
   * produces a blank frame, which is the flash this whole design avoids.
   */
  onShown?: () => void;
}

/**
 * The opening animation.
 *
 * Mint opens from the centre, the D draws itself, its leaf sprouts, the name
 * rises. Then the D rounds off and moves up to become the ring Home is built
 * around, and Home appears beneath it: there is no cut between the two.
 *
 * It runs CONCURRENTLY with start-up and never pads it. A slow start simply
 * rests on the finished logo. No timer decides when the app appears.
 */
export function AnimatedSplash({ ready, toHome, leaving, onComplete, onGone, onShown }: AnimatedSplashProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [animationDone, setAnimationDone] = useState(false);

  const [ground] = useState(() => new Animated.Value(0));
  const [draw] = useState(() => new Animated.Value(0));
  const [leaf] = useState(() => new Animated.Value(0));
  const [text] = useState(() => new Animated.Value(0));
  /** 0 = the logo in the middle, 1 = Home's ring in its place. */
  const [turn] = useState(() => new Animated.Value(0));
  const [art] = useState(() => new Animated.Value(1));
  const [cover] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // Wait until the motion preference is known: starting an animation and
    // then discovering the user asked for none is worse than a few frames.
    if (reduceMotion === null) return;

    // Reduced motion runs the SAME sequence at zero duration: one code path,
    // and completion is reported from the same callback either way.
    const d = (ms: number) => (reduceMotion ? 0 : ms);
    const out = Easing.out(Easing.cubic);

    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(ground, { toValue: 1, duration: d(STAGE.ground), easing: out, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(d(STAGE.lead)),
          // A dash offset is not a transform, so it cannot use the native driver.
          Animated.timing(draw, {
            toValue: 1, duration: d(STAGE.draw), easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
          }),
        ]),
      ]),
      Animated.parallel([
        Animated.timing(leaf, {
          toValue: 1, duration: d(STAGE.leaf), easing: Easing.out(Easing.back(1.7)), useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(d(STAGE.follow)),
          Animated.timing(text, { toValue: 1, duration: d(STAGE.text), easing: out, useNativeDriver: true }),
        ]),
      ]),
      Animated.delay(d(STAGE.hold)),
    ]);
    animation.start(({ finished }) => {
      // `finished` is false when the component unmounted part-way through.
      if (finished) setAnimationDone(true);
    });
    return () => animation.stop();
  }, [reduceMotion, ground, draw, leaf, text]);

  // The app appears only when BOTH are true: animation finished, data ready.
  useEffect(() => {
    if (!animationDone || !ready) return undefined;
    if (!toHome || reduceMotion) {
      onComplete();
      return undefined;
    }
    // Before the app is mounted, not during: building Home keeps JavaScript
    // busy, and this is the one movement that depends on it.
    const turning = Animated.timing(turn, {
      toValue: 1, duration: TURN_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
    });
    turning.start(({ finished }) => {
      if (finished) onComplete();
    });
    return () => turning.stop();
  }, [animationDone, ready, toHome, reduceMotion, turn, onComplete]);

  useEffect(() => {
    if (!leaving) return undefined;
    const fade = (value: Animated.Value, ms: number) =>
      Animated.timing(value, {
        toValue: 0, duration: reduceMotion ? 0 : ms, easing: Easing.linear, useNativeDriver: true,
      });
    // As Home's ring, the logo dissolves into the real one. Anywhere else it
    // goes first: the welcome screen has its own, and two would overlap.
    const clearing = toHome
      ? fade(cover, CLEAR_MS)
      : Animated.sequence([fade(art, CLEAR_MS * 0.7), fade(cover, CLEAR_MS)]);
    // One frame for the app to be drawn underneath first.
    const frame = requestAnimationFrame(() =>
      clearing.start(({ finished }) => {
        if (finished) onGone();
      })
    );
    return () => {
      cancelAnimationFrame(frame);
      clearing.stop();
    };
  }, [leaving, reduceMotion, toHome, art, cover, onGone]);

  /*
   * Geometry. The artwork is drawn at the size it ENDS at and shown smaller
   * until then, because enlarging a drawn vector on Android blurs it.
   */
  const ringSize = homeRingSize(width);
  const unit = (ringSize - HOME_RING_THICKNESS) / 2 / MARK.ringRadius;
  const box = unit * 48;
  const logoCentre = height * 0.42;
  const ringCentre = insets.top + theme.control.headerHeight + ringSize / 2;

  const during = <T extends number | string>(from: T, to: T, start = 0, end = 1) =>
    turn.interpolate<T>({ inputRange: [start, end], outputRange: [from, to] as never, extrapolate: 'clamp' });
  const visible = Animated.add(
    draw.interpolate({ inputRange: [0, 1], outputRange: [DASH, DASH - MARK.letterLength] }),
    during<number>(0, MARK.letterLength - MARK.ringLength * RING_SHARE)
  );
  const leave = during<number>(1, 0, 0, 0.35);
  const ink = theme.colors.heroMark;
  const reach = Math.hypot(width, height);
  const leafBase = [MARK.leafBase[0]! * unit, (MARK.leafBase[1]! - 1) * unit, 0];

  return (
    <Animated.View
      accessible={!leaving}
      // Not a progressbar: there is no measurable progress to report.
      accessibilityState={{ busy: true }}
      accessibilityLabel="Daily Mint is starting"
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'yes'}
      pointerEvents={leaving ? 'none' : 'auto'}
      onLayout={onShown}
      testID="splash"
      style={[StyleSheet.absoluteFill, { opacity: cover, backgroundColor: theme.colors.background, overflow: 'hidden' }]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          left: width / 2 - reach,
          top: logoCentre - reach,
          width: reach * 2,
          height: reach * 2,
          borderRadius: reach,
          backgroundColor: theme.colors.hero,
          transform: [{ scale: ground }],
        }}
      />

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: art }]}>
        <Animated.View
          style={{
            position: 'absolute',
            left: (width - box) / 2,
            top: logoCentre - box / 2,
            width: box,
            height: box,
            transform: [
              // Centred by eye as a logo, and exactly as a ring.
              { translateX: during<number>((24 - MARK.centre[0]!) * (LOGO / 48), 0) },
              { translateY: during<number>(0, ringCentre - logoCentre) },
              { scale: during<number>(LOGO / box, 1) },
            ],
          }}
        >
          <Animated.View
            style={{
              position: 'absolute',
              left: (box - ringSize) / 2,
              top: (box - ringSize) / 2,
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              borderWidth: HOME_RING_THICKNESS,
              borderColor: theme.colors.heroTrack,
              opacity: during<number>(0, 1, 0.4, 1),
            }}
          />
          {/* A ring starts at twelve o'clock; the letter starts under its leaf. */}
          <Animated.View style={{ transform: [{ rotate: during<string>('0deg', `${-90 - MARK.ringStartDegrees}deg`, 0.25, 1) }] }}>
            <Svg width={box} height={box} viewBox="0 1 48 48">
              <AnimatedPath
                d={during(MARK.letter, MARK.ring, 0, 0.6) as unknown as string}
                fill="none"
                stroke={ink}
                strokeWidth={during<number>(MARK.stroke, HOME_RING_THICKNESS / unit)}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[DASH, DASH * 2]}
                strokeDashoffset={visible}
                // A zero-length dash still draws its round end as a dot.
                strokeOpacity={draw.interpolate({ inputRange: [0, 0.01], outputRange: [0, 1], extrapolate: 'clamp' })}
              />
            </Svg>
          </Animated.View>

          {/* Back into the curve it came from. Fading it showed the letter
              through the gap around it. */}
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: leafBase, transform: [{ scale: leave }] }]}>
            <Animated.View
              style={{
                opacity: leaf.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: 'clamp' }),
                transformOrigin: leafBase,
                transform: [
                  { scale: leaf },
                  { rotate: leaf.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
                ],
              }}
            >
              <Svg width={box} height={box} viewBox="0 1 48 48">
                <Path d={MARK.leaf} fill={theme.colors.hero} stroke={theme.colors.hero} strokeWidth={MARK.gap} />
                <Path d={MARK.leaf} fill={theme.colors.heroLeaf} />
              </Svg>
            </Animated.View>
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={{ position: 'absolute', left: 0, right: 0, top: logoCentre + LOGO / 2 + theme.spacing.base, opacity: leave }}
        >
          <Animated.View
            style={{
              alignItems: 'center',
              gap: theme.spacing.xs,
              opacity: text,
              transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
            }}
          >
            <AppText variant="title1" style={{ color: theme.colors.onHero, fontSize: 38, lineHeight: 44 }}>
              Daily Mint
            </AppText>
            <AppText variant="label" style={{ color: theme.colors.onHeroMuted }}>
              Know your money. Grow your future.
            </AppText>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
