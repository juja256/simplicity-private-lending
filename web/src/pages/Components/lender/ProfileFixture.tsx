// Profile and terms on the canvas's figures: `/dev/lend/profile`, with `?none` for a lender without
// an entry, `?unverified` for an entry that does not verify, `?loading` before the key and the
// entry are known, `?failed` for an entry that could not be loaded, `?nokey` for a key that could
// not be derived and `?remove` with the removal dialog open.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import type { DirectoryEntry } from '@/api/indexer/private'
import ProfileView, { EntryForm, type ProfileEntryView } from '@/areas/lend/ProfileView'
import RemoveFromDirectoryDialog from '@/areas/lend/RemoveFromDirectoryDialog'
import type { OwnEntry } from '@/privateLending/hooks/useDirectory'
import { formatTimeAgo } from '@/utils/timeAgo'

import { FIXTURE_LENDER, FIXTURE_PAIR, FIXTURE_PROPOSALS, FIXTURE_REVIEW } from './fixtures'

const { now, publishedAt } = FIXTURE_PROPOSALS
/** The canvas's terms: from 6 %, 62,000 USDt per L-BTC, 30 to 180 days, 1,000 to 50,000 USDt. */
const TERMS = { pairs: [FIXTURE_REVIEW.ownPair] }

const ENTRY: DirectoryEntry = {
  pubkey: '',
  display_name: FIXTURE_LENDER.name,
  terms: TERMS,
  terms_published_at: publishedAt,
  signed_challenge: '',
  signature: '',
  created_at: publishedAt,
  updated_at: publishedAt,
}

const OWN = {
  verified: { entry: ENTRY, check: { status: 'verified', terms: TERMS } },
  unverified: { entry: ENTRY, check: { status: 'invalid' } },
  none: { entry: null, check: null },
} satisfies Record<string, OwnEntry>

export default function ProfileFixture() {
  const [params] = useSearchParams()
  const [isRemoving, setIsRemoving] = useState(() => params.has('remove'))
  const state = params.has('none') ? 'none' : params.has('unverified') ? 'unverified' : 'verified'
  const own: OwnEntry = OWN[state]

  const entry: ProfileEntryView = params.has('loading')
    ? { kind: 'loading' }
    : params.has('failed')
      ? {
          kind: 'failed',
          error: new Error('The indexer did not answer.'),
          onRetry: () => undefined,
        }
      : {
          kind: 'known',
          published:
            state === 'verified'
              ? `Published ${formatTimeAgo(publishedAt * 1000, now)}`
              : undefined,
          form: (
            <EntryForm
              key={state}
              own={own}
              pair={FIXTURE_PAIR}
              onPublish={() => undefined}
              isPending={false}
              error={null}
            />
          ),
          seenAs:
            state === 'verified'
              ? {
                  name: FIXTURE_LENDER.name,
                  keyText: FIXTURE_LENDER.keyText,
                  terms: FIXTURE_REVIEW.ownPair,
                }
              : null,
          directory: {
            listed: own.entry !== null,
            onRemove: () => setIsRemoving(true),
            error: null,
          },
        }

  return (
    <>
      <ProfileView
        keyText={params.has('loading') ? undefined : FIXTURE_LENDER.keyText}
        keyError={params.has('nokey') ? new Error('The wallet did not answer.') : null}
        entry={entry}
        pair={FIXTURE_PAIR}
      />
      <RemoveFromDirectoryDialog
        isOpen={isRemoving}
        isPending={false}
        onConfirm={() => setIsRemoving(false)}
        onClose={() => setIsRemoving(false)}
      />
    </>
  )
}
