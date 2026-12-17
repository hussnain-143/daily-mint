import { View } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { LeafMark } from '@/components/ui/LeafMark';
import { StepDots } from '@/components/ui/StepDots';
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
    <Screen topInset>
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
          <LeafMark
            size={96}
            color={theme.colors.brand}
            veinColor={theme.colors.accent}
            accessibilityHidden
          />
          <AppText variant="display" style={{ textAlign: 'center' }}>
            Daily Mint
          </AppText>
        </View>

        <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
          <AppText variant="title2" style={{ textAlign: 'center' }}>
            Take control of your money.
          </AppText>
          <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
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
              <MaterialCommunityIcons name={icon} size={20} color={theme.colors.brand} />
              <AppText variant="body">{label}</AppText>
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
      <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
        No account needed. Nothing leaves this device.
      </AppText>
    </Screen>
  );
}
