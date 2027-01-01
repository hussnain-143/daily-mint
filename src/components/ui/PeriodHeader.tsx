import { AppHeader, type HeaderAction } from './AppHeader';
import { PeriodStepper } from './PeriodStepper';

/**
 * The header of a screen that is about one month: the month IS the title, and
 * its arrows are how you move. Home, Budget and Reports.
 */
export function PeriodHeader({
  screen,
  label,
  onPrev,
  onNext,
  nextDisabled,
  actions,
  brand,
  onHero = false,
}: {
  /** Spoken with the month, since the month alone does not say where you are. */
  screen: string;
  label: string;
  onPrev: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  actions?: HeaderAction[];
  brand?: boolean;
  onHero?: boolean;
}) {
  return (
    <AppHeader
      title={screen}
      onHero={onHero}
      {...(brand ? { brand } : {})}
      {...(actions ? { actions } : {})}
    >
      <PeriodStepper
        screen={screen}
        label={label}
        onPrev={onPrev}
        onNext={onNext}
        onHero={onHero}
        {...(nextDisabled ? { nextDisabled } : {})}
      />
    </AppHeader>
  );
}
