import { View } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { BrandMark } from '@/components/ui/BrandMark';
import { StepDots } from '@/components/ui/StepDots';
import { resolveTile, type CategoryColorKey } from '@/domain/categoryIcons';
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
  color: CategoryColorKey;
}[] = [
  { icon: 'swap-vertical', label: 'Money in and out', color: 'yellow' },
  { icon: 'chart-donut', label: 'Budgets and goals', color: 'coral' },
  { icon: 'cellphone-lock', label: 'Private to this device', color: 'blue' },
];

/** A claim's glyph on its tile. Module scope, so it is not recreated per render. */
function ClaimIcon({ icon, color }: { icon: (typeof CLAIMS)[number]['icon']; color: CategoryColorKey }) {
  const theme = useTheme();
  return (
    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: resolveTile(color) }}>
      <MaterialCommunityIcons name={icon} size={24} color={theme.colors.onTile} />
    </View>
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
    <Screen topInset ground={theme.colors.hero}>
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
          <BrandMark size={148} centred color={theme.colors.heroMark} leafColor={theme.colors.heroLeaf} ground={theme.colors.hero} accessibilityHidden />
          <AppText variant="display" style={{ textAlign: 'center', color: theme.colors.onHero }}>
            Daily Mint
          </AppText>
        </View>

        <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
          <AppText variant="title2" style={{ textAlign: 'center', color: theme.colors.onHero }}>
            Take control of your money.
          </AppText>
          <AppText variant="body" style={{ textAlign: 'center', color: theme.colors.onHeroMuted }}>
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
          {CLAIMS.map(({ icon, label, color }) => (
            <View
              key={label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
              }}
            >
              <ClaimIcon icon={icon} color={color} />
              <AppText variant="body" style={{ color: theme.colors.onHero }}>{label}</AppText>
            </View>
          ))}
        </View>
      </View>

      <Button
        label="Get Started"
        block
        testID="get-started"
        onPress={() => router.push('/onboarding/preferences')}
      />
      <AppText variant="caption" style={{ textAlign: 'center', color: theme.colors.onHeroMuted }}>
        No account needed. Nothing leaves this device.
      </AppText>
    </Screen>
  );
}
