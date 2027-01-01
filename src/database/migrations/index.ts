import { migration001 } from './001_initial';
import { migration002 } from './002_repeating_budgets';
import { migration003 } from './003_category_presentation';
import { migration004 } from './004_notifications';
import { migration005 } from './005_overall_budget';
import { migration006 } from './006_balance_adjustments';
import { migration007 } from './007_overdraft_policy';
import { migration008 } from './008_account_presentation';
import { migration009 } from './009_goal_earmarks';
import { migration010 } from './010_budget_selection';
import { migration011 } from './011_loans';
import { migration012 } from './012_restore_snapshot';

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly up: string;
}

/**
 * Append-only. Never edit a shipped migration — add the next version instead.
 * A shipped migration has already run on real devices holding real money.
 */
export const MIGRATIONS: readonly Migration[] = [migration001, migration002, migration003, migration004, migration005, migration006, migration007, migration008, migration009, migration010, migration011, migration012];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce(
  (max, m) => Math.max(max, m.version),
  0
);
