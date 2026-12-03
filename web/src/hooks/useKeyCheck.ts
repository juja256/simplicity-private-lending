import { useCallback, useMemo, useReducer } from 'react'

import {
  initialKeyCheckInput,
  type KeyCheckEvent,
  type KeyCheckInput,
  keyCheckReducer,
  type KeyCheckView,
  keyCheckView,
} from '@/privateLending/keyCheck'
import { checkPastedKey, type KeyCodec } from '@/privateLending/keyText'

/**
 * The paste field's state and what it shows, against the directory's key (`expectedPubkey`, x-only
 * hex) and the wallet's own. A tick of "anyway" is recorded for `expectedPubkey` as it is now.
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
  const [input, reduce] = useReducer(keyCheckReducer, initialKeyCheckInput)

  const dispatch = useCallback(
    (event: KeyCheckEvent) =>
      reduce(event.type === 'sendAnyway' ? { ...event, expectedPubkey } : event),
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
