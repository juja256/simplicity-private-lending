// Choose a lender on the canvas's figures: `/dev/borrow/lenders`, with `?loading` before the
// directory and the loan rules are known, `?failed` for a directory that could not be loaded,
// `?empty` for a directory without lenders (with `&own`, one that left out the wallet's own entry),
// `?error` for a mistyped key after Continue, and `?note` for the note of a proposal page that sent
// the borrower back.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { LendersPendingView } from '@/areas/borrow/ChooseLenderPage'
import ChooseLenderView, { type DirectoryView } from '@/areas/borrow/ChooseLenderView'
import { timeAgo } from '@/areas/borrow/proposalForm'

import { FIXTURE_DIRECTORY } from './fixtures'

const { now, pair, lenders, hiddenCount } = FIXTURE_DIRECTORY

/** A key with its last character changed, as Continue refuses it. */
const MISTYPED_KEY = `${lenders[0].keyText.slice(0, -1)}q`

export default function LendersFixture() {
  const [params] = useSearchParams()
  const loading = params.has('loading')
  const [keyValue, setKeyValue] = useState(() => (params.has('error') ? MISTYPED_KEY : ''))
  const [keyError, setKeyError] = useState(() =>
    params.has('error')
      ? "That isn't a valid lending key. A character is probably wrong: copy it again from your lender's message."
      : null,
  )

  const directory: DirectoryView = loading
    ? { kind: 'loading' }
    : params.has('failed')
      ? {
          kind: 'failed',
          alert: (
            <LendersPendingView
              pending={{
                kind: 'directory-error',
                error: new Error('The indexer did not answer.'),
                retry: () => undefined,
              }}
            />
          ),
        }
      : {
          kind: 'listed',
          lenders: params.has('empty')
            ? []
            : lenders.map(({ name, keyText, terms, publishedAt }) => ({
                name,
                keyText,
                terms,
                published: timeAgo(publishedAt, now),
              })),
          hiddenCount: params.has('empty') ? 0 : hiddenCount,
          ownLeftOut: params.has('own'),
        }

  return (
    <ChooseLenderView
      note={
        params.has('note')
          ? 'That lender is no longer listed with verified terms. Choose a lender below, or paste the key your lender gave you.'
          : undefined
      }
      keyValue={keyValue}
      onKeyChange={value => {
        setKeyValue(value)
        setKeyError(null)
      }}
      onContinue={() => undefined}
      keyError={keyError}
      canContinue={!loading}
      directory={directory}
      pair={pair}
    />
  )
}
