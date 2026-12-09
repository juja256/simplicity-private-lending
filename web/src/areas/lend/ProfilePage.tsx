import { toast } from '@heroui/react'
import { useState } from 'react'

import { NETWORK_CONFIG } from '@/constants/network-config'
import { type OwnEntry, useDirectory } from '@/privateLending/hooks/useDirectory'
import { useLendingKeyIdentity } from '@/privateLending/hooks/usePrivateFlowDeps'
import { findPairTerms, type LenderTermsInput, type TermsPair } from '@/privateLending/lenderTerms'
import { formatTimeAgo } from '@/utils/timeAgo'

import { shownName } from './displayName'
import ProfileView, { EntryForm, type ProfileEntryView, type SeenAs } from './ProfileView'
import RemoveFromDirectoryDialog from './RemoveFromDirectoryDialog'
import { verifiedOwnTerms } from './termsForm'

const PAIR: TermsPair = {
  collateral: NETWORK_CONFIG.collateralAsset,
  principal: NETWORK_CONFIG.principalAsset,
}

/** "Published 3 hours ago" for an entry that verified against the key; undefined otherwise. */
function publishedText(own: OwnEntry, now: number): string | undefined {
  if (verifiedOwnTerms(own) === null) return undefined
  const publishedAt = own.entry?.terms_published_at ?? null
  return publishedAt === null ? 'Published' : `Published ${formatTimeAgo(publishedAt * 1000, now)}`
}

/**
 * The wallet's entry as the borrower app lists it: verified, with terms for the configured pair
 * (`useLenders`' rule). Null when borrowers don't see the lender.
 */
function seenAsOf(own: OwnEntry, keyText: string | undefined): SeenAs | null {
  const terms = findPairTerms(verifiedOwnTerms(own), PAIR)
  if (terms === undefined || keyText === undefined || own.entry === null) return null
  return { name: shownName(own.entry.display_name) ?? '', keyText, terms }
}

/**
 * The lender's profile (`ProfileView`): its lending key, and the directory entry that lists it for
 * borrowers, its name and its terms for the configured pair, which the key signs together.
 * Borrowers propose within the terms, and each proposal is checked against them.
 */
export default function ProfilePage() {
  const { identity: entryKey, own, ownQuery, register, remove } = useDirectory({ ownEntry: true })
  const identity = useLendingKeyIdentity()
  const keyText = identity.data?.keyText
  const [isRemoving, setIsRemoving] = useState(false)
  // The page's clock, for when the entry was published: read once.
  const [now] = useState(() => Date.now())

  const publish = (entry: { displayName: string; terms: LenderTermsInput }) =>
    register.mutate(entry, { onSuccess: () => toast.success('Profile published') })

  const removeEntry = () =>
    remove.mutate(undefined, {
      onSuccess: () => toast.success('Removed from directory'),
      onSettled: () => setIsRemoving(false),
    })

  const entry: ProfileEntryView =
    own === undefined
      ? ownQuery.isError
        ? { kind: 'failed', error: ownQuery.error, onRetry: () => void ownQuery.refetch() }
        : { kind: 'loading' }
      : {
          kind: 'known',
          published: publishedText(own, now),
          form: (
            <EntryForm
              key={entryKey?.pubkey}
              own={own}
              pair={PAIR}
              onPublish={publish}
              isPending={register.isPending}
              error={register.error}
            />
          ),
          seenAs: seenAsOf(own, keyText),
          directory: {
            listed: own.entry !== null,
            onRemove: () => {
              remove.reset()
              setIsRemoving(true)
            },
            error: remove.error,
          },
        }

  return (
    <>
      <ProfileView keyText={keyText} keyError={identity.error} entry={entry} pair={PAIR} />
      {/* Outside the entry's parts, so a removal that empties the entry still closes it. */}
      <RemoveFromDirectoryDialog
        isOpen={isRemoving}
        isPending={remove.isPending}
        onConfirm={removeEntry}
        onClose={() => setIsRemoving(false)}
      />
    </>
  )
}
