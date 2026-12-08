import { useState } from 'react'

import type { CollateralInput } from '@/areas/collateralInput'

import { type ProposalFormState, switchCollateralUnit } from './proposalForm'

/**
 * The proposal form's state, opened by `open`, its collateral always in `input`'s unit: when the
 * borrower switches the Balance unit, the collateral typed is written again in the new unit
 * (`switchCollateralUnit`) in the same render, so the field never shows a text of one unit beside
 * the other unit, nor reads it in the other unit. The amount typed never changes.
 */
export function useProposalFormState(open: () => ProposalFormState, input: CollateralInput) {
  const [state, setState] = useState(open)
  const shown = switchCollateralUnit(state, input)
  // React's update while rendering: it renders again at once with the converted state, which
  // `switchCollateralUnit` returns as it is, so this runs once per switch.
  if (shown !== state) setState(shown)
  return [shown, setState] as const
}
