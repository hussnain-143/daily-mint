import { useEffect, useState } from 'react';
import { View, Animated, Easing, AccessibilityInfo } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { palette } from '@/theme';

/** Canonical mark geometry — identical to scripts/build-brand.mjs. */
const LEAF = 'M8 40C8 18 18 8 40 8c0 22-10 32-32 32Z';
const VEIN = 'M12 35h7v-7h7v-7h7v-7';
/** Length of the vein path, for the draw-on animation. */
const VEIN_LENGTH = 42;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * Stage durations, in milliseconds.
 *
 * Named rather than inlined so the budget below can be DERIVED from them. A
 * comment claiming a total drifts the moment someone retunes a stage; this
 * cannot.
 */
const STAGE = {
  /** The mark fading and scaling in on an empty ground. */
  markIn: 420,
  /** A beat after the mark lands, before the vein starts. */
  settle: 180,
  /** The vein drawing itself. */
  vein: 900,
  /** The mark's gentle overshoot and return. */
  liftUp: 320,
  liftDown: 260,
  /** Wordmark and tagline rising — opacity and shift run in PARALLEL. */
  text: 480,
  /** The finished lockup holds before the app appears. */
  hold: 400,
} as const;

/**
 * How long the brand animation runs at normal motion.
 *
 * The two text tweens are parallel, so `text` is counted ONCE. It is zero
 * under reduced motion, and it never pads startup either way: the app appears
 * at max(animation, initialisation).
 */
export const BRAND_ANIMATION_MS =
  STAGE.markIn + STAGE.settle + STAGE.vein + STAGE.liftUp + STAGE.liftDown + STAGE.text + STAGE.hold;

export interface AnimatedSplashProps {
  /** True once the database is open and preferences are loaded. */
  ready: boolean;
  /** Called when BOTH the animation has finished and the app is ready. */
  onComplete: () => void;
  /**
   * Called once this screen has actually been laid out. The native splash is
   * hidden here, not earlier: dismissing it before its replacement is drawn
   * produces a blank frame, which is the flash this whole design avoids.
   */
  onShown?: () => void;
}

/**
 * The branded opening animation.
 *
 * It runs CONCURRENTLY with initialisation and never pads it. The app is shown
 * when `max(animation, initialisation)` completes:
 *
 *  - initialisation slower than the animation → the animation simply rests on
 *    its final frame until the data is ready
 *  - animation slower than initialisation → it finishes, because cutting a
 *    brand animation off mid-way looks like a crash
 *
 * There is no `setTimeout` deciding when the app appears. Under reduced
 * motion the whole sequence is skipped and the app appears the instant it is
 * ready.
 *
 * The mark, wordmark and ground match the native splash exactly, so the
 * handover from the OS is invisible.
 */
export function AnimatedSplash({ ready, onComplete, onShown }: AnimatedSplashProps) {
  const theme = useTheme();

  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [animationDone, setAnimationDone] = useState(false);

  /*
   * The mark now animates IN from nothing.
   *
   * It used to start at full opacity and scale, because the native splash drew
   * the same static leaf and this had to continue it seamlessly. That handover
   * read on device as the logo appearing twice, so the native splash is now a
   * plain colour and the leaf belongs entirely to this animation.
   */
  const [markOpacity] = useState(() => new Animated.Value(0));
  const [markScale] = useState(() => new Animated.Value(0.82));
  /*
   * Stage 0 also brings the brand ground in. The native splash is a flat
   * colour (see app.config.ts); this fades the hero gradient over it in the
   * same beat the mark arrives, so the screen becomes "Daily Mint" rather
   * than "a green leaf on the default background". Driven by the same value
   * as the mark, so the two can never drift apart.
   */
  // Stage 1: the vein draws itself — growth, which is what the mark is about,
  // and the first thing that moves after the OS hands over.
  const [veinOffset] = useState(() => new Animated.Value(VEIN_LENGTH));
  // Stage 2: the name and tagline rise into place.
  const [textOpacity] = useState(() => new Animated.Value(0));
  const [textShift] = useState(() => new Animated.Value(10));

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
    // then discovering the user asked for none is worse than a few frames of
    // nothing.
    if (reduceMotion === null) return;

    /*
     * Reduced motion runs the SAME sequence at zero duration rather than a
     * separate branch that sets state synchronously. One code path, the
     * values still land on their final frame, and completion is reported
     * from the same callback either way.
     */
    const d = (ms: number) => (reduceMotion ? 0 : ms);

    const animation = Animated.sequence([
      // Stage 0 — the mark arrives on an empty ground.
      Animated.parallel([
        Animated.timing(markOpacity, {
          toValue: 1,
          duration: d(STAGE.markIn),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(markScale, {
          toValue: 1,
          duration: d(STAGE.markIn),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      /*
       * A beat before the vein moves. Starting it in the same instant the mark
       * lands reads as a stutter rather than as growth.
       */
      Animated.delay(d(STAGE.settle)),
      // Stage 1 — the vein draws itself, which is the growth the mark is about.
      Animated.timing(veinOffset, {
        toValue: 0,
        duration: d(STAGE.vein),
        easing: Easing.inOut(Easing.cubic),
        // strokeDashoffset is not a transform, so it cannot use the native driver.
        useNativeDriver: false,
      }),
      // Stage 2 — a gentle settle on the mark, after it has finished drawing.
      Animated.timing(markScale, {
        toValue: 1.04,
        duration: d(STAGE.liftUp),
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(markScale, {
        toValue: 1,
        duration: d(STAGE.liftDown),
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      // Stage 3 — the name and tagline rise into place. This is the ONLY
      // moment the wordmark appears anywhere in the launch sequence.
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: d(STAGE.text),
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(textShift, {
          toValue: 0,
          duration: d(STAGE.text),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      // Let the completed lockup hold for a moment rather than cutting away
      // the instant the last tween lands.
      Animated.delay(d(STAGE.hold)),
    ]);

    animation.start(({ finished }) => {
      // `finished` is false when the component unmounted part-way through.
      if (finished) setAnimationDone(true);
    });

    return () => animation.stop();
  }, [reduceMotion, markOpacity, markScale, veinOffset, textOpacity, textShift]);

  useEffect(() => {
    // The app appears only when BOTH are true: animation finished, data ready.
    if (animationDone && ready) onComplete();
  }, [animationDone, ready, onComplete]);

  return (
    <View
      accessible
      /*
       * Not a progressbar: there is no measurable progress to report, and a
       * role that promises a value it cannot supply is worse than no role.
       * `busy` is the accurate state, and the label says what is happening.
       */
      accessibilityState={{ busy: true }}
      accessibilityLabel="Daily Mint is starting"
      onLayout={onShown}
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.lg,
      }}
    >
      {/* The brand ground, fading over the flat native colour. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: markOpacity }}
      >
        <LinearGradient
          colors={[palette.heroFrom, palette.heroTo]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1 }}
        />
      </Animated.View>

      <Animated.View
        style={{
          opacity: markOpacity,
          transform: [{ scale: markScale }],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* A soft disc behind the mark, so it sits ON the gradient rather
            than floating in it. */}
        <View
          style={{
            position: 'absolute',
            width: 228,
            height: 228,
            borderRadius: 114,
            backgroundColor: 'rgba(255,255,255,0.08)',
          }}
        />
        <Svg width={180} height={180} viewBox="5 5 38 38">
          <Path d={LEAF} fill={palette.mint100} />
          <AnimatedPath
            d={VEIN}
            fill="none"
            stroke={palette.heroFrom}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={VEIN_LENGTH}
            strokeDashoffset={veinOffset}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={{
          opacity: textOpacity,
          transform: [{ translateY: textShift }],
          alignItems: 'center',
          gap: theme.spacing.xs,
        }}
      >
        <AppText variant="title1" style={{ color: palette.white, letterSpacing: 0.5 }}>
          Daily Mint
        </AppText>
        <AppText variant="caption" style={{ color: palette.mint100 }}>
          Know your money. Grow your future.
        </AppText>
      </Animated.View>
    </View>
  );
}
