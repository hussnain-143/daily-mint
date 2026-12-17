import {
  goalProgress, savedTowards, modelOf, canContribute, goalPace,
  type GoalDefinition, type GoalContribution,
} from '@/services/finance/goals';
import type { AccountSeed, LedgerEntry } from '@/services/finance/balances';

const goal = (over: Partial<GoalDefinition> = {}): GoalDefinition => ({
  id: 'g1', name: 'Laptop', targetAmount: 20_000_000, targetDate: null,
  linkedAccountId: null, archivedAt: null, ...over,
});

const contribution = (amount: number, occurredOn = '2026-12-01'): GoalContribution => ({
  id: `c${amount}${occurredOn}`, goalId: 'g1', amount, occurredOn,
});

const savings: AccountSeed = { id: 'sav', openingBalance: 0 };
const TODAY = '2026-12-09';

describe('the two models never mix', () => {
  it('an EARMARK goal sums its contributions', () => {
    const p = goalProgress(goal(), [contribution(5_000_000), contribution(3_000_000)], [], [], TODAY);
    expect(p.model).toBe('earmark');
    expect(p.saved).toBe(8_000_000);
  });

  it('a LINKED goal reads the account balance', () => {
    const entries: LedgerEntry[] = [
      { type: 'transfer', amount: 6_000_000, accountId: 'cash', counterAccountId: 'sav', occurredOn: TODAY },
    ];
    const p = goalProgress(goal({ linkedAccountId: 'sav' }), [], [savings], entries, TODAY);
    expect(p.model).toBe('linked');
    expect(p.saved).toBe(6_000_000);
  });

  /**
   * The double-counting trap. Contribution rows should not exist for a linked
   * goal (a database trigger blocks them), but if any ever did, the maths must
   * still refuse to add them to the account balance.
   */
  it('a LINKED goal IGNORES contribution rows entirely', () => {
    const entries: LedgerEntry[] = [
      { type: 'transfer', amount: 6_000_000, accountId: 'cash', counterAccountId: 'sav', occurredOn: TODAY },
    ];
    const stray = [contribution(5_000_000)];
    const p = goalProgress(goal({ linkedAccountId: 'sav' }), stray, [savings], entries, TODAY);
    // 6,000,000 — NOT 11,000,000.
    expect(p.saved).toBe(6_000_000);
  });

  it('an EARMARK goal does not move any account balance', () => {
    // Contributions are intent, not money movement: no ledger entry exists,
    // so nothing can change a balance.
    const saved = savedTowards(goal(), [contribution(5_000_000)], [savings], []);
    expect(saved).toBe(5_000_000);
    expect(savings.openingBalance).toBe(0);
  });

  it('reports which model a goal uses', () => {
    expect(modelOf(goal())).toBe('earmark');
    expect(modelOf(goal({ linkedAccountId: 'sav' }))).toBe('linked');
  });

  it('refuses contributions on a linked goal, with a reason the UI can show', () => {
    expect(canContribute(goal())).toEqual({ allowed: true });
    const blocked = canContribute(goal({ linkedAccountId: 'sav' }));
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toMatch(/linked account/i);
  });

  it('handles a linked account that no longer exists', () => {
    const p = goalProgress(goal({ linkedAccountId: 'gone' }), [], [], [], TODAY);
    expect(p.saved).toBe(0);
    expect(Number.isFinite(p.percent)).toBe(true);
  });
});

describe('progress and status', () => {
  it('reports remaining and percent', () => {
    const p = goalProgress(goal(), [contribution(5_000_000)], [], [], TODAY);
    expect(p.remaining).toBe(15_000_000);
    expect(p.percent).toBe(25);
    expect(p.status).toBe('on-track');
  });

  it('is reached once the target is met or exceeded', () => {
    expect(goalProgress(goal(), [contribution(20_000_000)], [], [], TODAY).status).toBe('reached');
    expect(goalProgress(goal(), [contribution(25_000_000)], [], [], TODAY).status).toBe('reached');
  });

  it('caps the DISPLAY percent at 100 but keeps `saved` truthful', () => {
    const p = goalProgress(goal(), [contribution(25_000_000)], [], [], TODAY);
    expect(p.percent).toBe(100);
    expect(p.saved).toBe(25_000_000);
    expect(p.remaining).toBe(-5_000_000);
  });

  it('allows a withdrawal from an earmark', () => {
    const p = goalProgress(goal(), [contribution(5_000_000), contribution(-2_000_000)], [], [], TODAY);
    expect(p.saved).toBe(3_000_000);
  });

  it('never goes below zero percent', () => {
    const p = goalProgress(goal(), [contribution(-1_000_000)], [], [], TODAY);
    expect(p.percent).toBe(0);
  });

  it('does not divide by zero on a zero target', () => {
    const p = goalProgress(goal({ targetAmount: 0 }), [], [], [], TODAY);
    expect(Number.isFinite(p.percent)).toBe(true);
    expect(p.status).toBe('reached');
  });
});

describe('pace', () => {
  it('is null without a target date — pace would be meaningless', () => {
    expect(goalProgress(goal(), [], [], [], TODAY).pace).toBeNull();
  });

  it('computes what is needed per month', () => {
    // 20,000,000 over roughly 12 months.
    const p = goalProgress(goal({ targetDate: '2027-12-09' }), [], [], [], TODAY);
    expect(p.pace?.daysRemaining).toBe(365);
    expect(p.pace?.perMonthNeeded).toBeGreaterThan(1_600_000);
    expect(p.pace?.perMonthNeeded).toBeLessThan(1_700_000);
    expect(p.pace?.overdue).toBe(false);
  });

  it('marks a goal behind once the date passes with money still needed', () => {
    const p = goalProgress(goal({ targetDate: '2026-11-01' }), [contribution(1_000_000)], [], [], TODAY);
    expect(p.pace?.overdue).toBe(true);
    expect(p.status).toBe('behind');
    // Reports the shortfall rather than an impossible monthly figure.
    expect(p.pace?.perMonthNeeded).toBe(19_000_000);
  });

  it('is NOT behind when the date has passed but the target was met', () => {
    const p = goalProgress(goal({ targetDate: '2026-11-01' }), [contribution(20_000_000)], [], [], TODAY);
    expect(p.status).toBe('reached');
    expect(p.pace?.overdue).toBe(false);
  });

  it('needs nothing per month once the target is already met', () => {
    const pace = goalPace(goal({ targetDate: '2027-12-09' }), 20_000_000, TODAY);
    expect(pace?.perMonthNeeded).toBe(0);
  });
});
