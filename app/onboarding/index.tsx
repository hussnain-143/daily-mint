import { View } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { LeafMark } from '@/components/ui/LeafMark';
import { StepDots } from '@/components/ui/StepDots';
import { LinearGradient } from 'expo-linear-gradient';
import { HERO_STOPS, heroInk, Frost } from '@/components/ui/HeroSurface';
import { palette } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Three claims, not four sentences.
 *
 * The previous screen listed four full-sentence bullets, which is more than
 * anyone reads before tapping the only button available. Each of these pairs
 * an icon with two or three words, so the set is scannable at a glance and
 * still says what the app is for.
 */
const CLAIMS: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
}[] = [
  { icon: 'swap-vertical', label: 'Money in and out' },
  { icon: 'chart-donut', label: 'Budgets and goals' },
  { icon: 'cellphone-lock', label: 'Private to this device' },
];

/** A claim's glyph in a frosted tile. Module scope, so it is not recreated per render. */
function ClaimIcon({ icon }: { icon: (typeof CLAIMS)[number]['icon'] }) {
  const theme = useTheme();
  return (
    <Frost style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.md }}>
      <MaterialCommunityIcons name={icon} size={20} color={heroInk.accent} />
    </Frost>
  );
}

/**
 * The first screen anyone sees.
 *
 * Centred, because a first impression that is flush-left with a small mark in
 * the corner reads as a form rather than as a product. Three zones: the mark
 * and name, then what the app is for, then the single action.
 *
 * It does NOT repeat the splash's tagline. The launch animation finishes
 * revealing the wordmark and that line barely a second before this screen
 * appears, and showing it twice makes the app feel like it has restarted
 * rather than progressed. The headline below carries this screen instead.
 */
export default function WelcomeScreen() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <Screen topInset style={{ backgroundColor: palette.splashFrom }}>
      {/*
        The splash's gradient continues straight into this screen, so the
        hand-off from the opening animation to the first real screen is a
        change of content, not a change of world.
      */}
      <LinearGradient
        pointerEvents="none"
        colors={[...HERO_STOPS]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: -200, right: 0, bottom: 0, left: 0 }}
      />
      {/*
        At the TOP, matching steps 2 and 3. It previously sat just above the
        button here and at the top of the other two, so the indicator jumped
        the full height of the screen the moment you advanced.
      */}
      <StepDots step={1} total={3} />

      {/*
        flex: 1 on the middle zone, so the spacing absorbs a tall screen
        instead of leaving a dead band above the button — which is what the
        previous layout did on anything larger than a small phone.
      */}
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.lg,
        }}
      >
        <View style={{ alignItems: 'center', gap: theme.spacing.base }}>
          <Frost strong style={{ width: 124, height: 124, alignItems: 'center', justifyContent: 'center', borderRadius: 36 }}>
            <LeafMark
              size={96}
              tight
              color={palette.white}
              veinColor={palette.splashVia}
              accessibilityHidden
            />
          </Frost>
          <AppText variant="display" style={{ textAlign: 'center', color: heroInk.primary }}>
            Daily Mint
          </AppText>
        </View>

        <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
          <AppText variant="title2" style={{ textAlign: 'center', color: heroInk.primary }}>
            Take control of your money.
          </AppText>
          <AppText variant="body" style={{ textAlign: 'center', color: heroInk.secondary }}>
            Track your income, manage spending and build better financial habits — all
            privately on your device.
          </AppText>
        </View>

        {/*
          Not a card. A bordered panel here would be decoration around content
          that is already the focus of an otherwise empty screen.
        */}
        {/*
          The BLOCK is centred; the rows inside it are not. Centring each row
          independently would scatter the icons across three different x
          positions, because the labels are different lengths. Aligning them
          as a column is what makes this read as a list rather than as three
          unrelated lines.
        */}
        <View style={{ alignSelf: 'center', gap: theme.spacing.md }}>
          {CLAIMS.map(({ icon, label }) => (
            <View
              key={label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
              }}
            >
              <ClaimIcon icon={icon} />
              <AppText variant="body" style={{ color: heroInk.primary }}>{label}</AppText>
            </View>
          ))}
        </View>
      </View>

      {/* White on the gradient: the one button on the screen should be the
          brightest thing on it. */}
      <Button
        label="Get Started"
        block
        testID="get-started"
        onPress={() => router.push('/onboarding/preferences')}
        style={{ backgroundColor: palette.white }}
        labelColor={palette.splashFrom}
      />
      <AppText variant="caption" style={{ textAlign: 'center', color: heroInk.secondary }}>
        No account needed. Nothing leaves this device.
      </AppText>
    </Screen>
  );
}
