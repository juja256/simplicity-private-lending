import { useCallback, useMemo, useState } from 'react'

import {
  type KeyCheckEvent,
  keyCheckForLender,
  type KeyCheckInput,
  keyCheckReducer,
  type KeyCheckState,
  type KeyCheckView,
  keyCheckView,
  toKeyCheckAction,
} from '@/privateLending/keyCheck'
import { checkPastedKey, type KeyCodec } from '@/privateLending/keyText'

/**
 * The paste field's state and what it shows, against the directory's key (`expectedPubkey`, x-only
 * hex) and the wallet's own. The field belongs to one lender: when `expectedPubkey` changes, as on
 * `/borrow/:lenderKey`, what was pasted and ticked is forgotten, also on the way back. A key that
 * is not x-only hex yet (still loading) blocks sending.
 */
export function useKeyCheck({
  expectedPubkey,
  ownPubkey,
  codec,
}: {
  expectedPubkey: string
  ownPubkey: string | undefined
  codec: KeyCodec
}): { input: KeyCheckInput; dispatch: (event: KeyCheckEvent) => void; view: KeyCheckView } {
  const [stored, setStored] = useState<KeyCheckState>(() => keyCheckForLender(null, expectedPubkey))

  // A new lender: store the fresh field now, so the previous one is not there to come back to.
  const state = keyCheckForLender(stored, expectedPubkey)
  if (state !== stored) setStored(state)
  const { input } = state

  const dispatch = useCallback(
    (event: KeyCheckEvent) =>
      setStored(previous => {
        const current = keyCheckForLender(previous, expectedPubkey)
        return {
          ...current,
          input: keyCheckReducer(current.input, toKeyCheckAction(event, expectedPubkey)),
        }
      }),
    [expectedPubkey],
  )

  const view = useMemo(
    () =>
      keyCheckView(
        checkPastedKey(input.value, codec, expectedPubkey, ownPubkey),
        expectedPubkey,
        input.anywayFor,
      ),
    [input, codec, expectedPubkey, ownPubkey],
  )

  return { input, dispatch, view }
}
