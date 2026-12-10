// Which stages a run takes, and in what order. DOM-free and free of the run's state, so its rules
// are checked offline (`plan.test.ts`).
import type { Stage } from './env'

/** The stage that builds each record (`env.ts`, `Stage`). */
const RECORD_STAGE: Record<Stage, string> = {
  create: 'create',
  accept: 'accept',
  'claim-principal': 'claim-principal',
  'repay-partial-1': 'repay-partial',
  'claim-installment-1': 'repay-partial',
  'repay-partial-2': 'repay-partial',
  repay: 'repay',
  'claim-repayment': 'claim-repayment',
  'cancel-create': 'cancel',
  cancel: 'cancel',
  'liquidate-create': 'liquidate',
  'liquidate-accept': 'liquidate',
  liquidate: 'liquidate',
  scan: 'scan',
  directory: 'directory',
  'short-proposal': 'short-proposal',
}

/** The stage that builds `record`, and so resumes it with that stage's own checks. */
export function stageOfRecord(record: Stage): string {
  return RECORD_STAGE[record]
}

/**
 * The stages to run: the `requested` ones as named; with none, `defaults`, except that the stage
 * of an `unfinished` record (built or broadcast, not confirmed) runs first. `wallets` refuses to
 * split coins while such a record is out, as its transaction may spend the same coins, so a plain
 * resume that started with `wallets` could never get past it.
 */
export function stagesToRun(
  requested: readonly string[],
  defaults: readonly string[],
  unfinished: Stage | undefined,
): string[] {
  if (requested.length > 0) return [...requested]
  if (unfinished === undefined) return [...defaults]
  const first = stageOfRecord(unfinished)
  return [first, ...defaults.filter(stage => stage !== first)]
}
