import { Skeleton } from '@heroui/react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import Notice from '@/components/Notice'
import { UiButton } from '@/components/ui/UiButton'
import { ErrorHandler } from '@/utils/errorHandler'

import { pastedKeyTarget } from './chooseLender'
import ChooseLenderView, { type DirectoryView } from './ChooseLenderView'
import { timeAgo } from './proposalForm'
import { type LendersPending, PAIR, useLenders } from './useLenders'

/** What the proposal page says when it sends the borrower back here. */
export interface ChooseLenderState {
  note?: string
}

/** Why the lenders are not shown yet: a placeholder while they load, or what failed. */
export function LendersPendingView({ pending }: { pending: LendersPending }) {
  switch (pending.kind) {
    case 'loading':
      return <Skeleton className='h-40 w-full rounded-2xl' />
    case 'identity-error':
      return (
        <Notice tone='danger' role='alert'>
          Your wallet could not derive its key for private loans:{' '}
          {ErrorHandler.describe(pending.error)}
        </Notice>
      )
    case 'wasm-error':
      return (
        <Notice tone='danger' role='alert'>
          The app could not load its loan rules: {ErrorHandler.describe(pending.error)}
        </Notice>
      )
    case 'directory-error':
      return (
        <Notice tone='danger' role='alert' className='flex flex-wrap items-center gap-2'>
          <span className='min-w-0 flex-1'>
            The lenders could not be loaded: {ErrorHandler.describe(pending.error)}
          </span>
          <UiButton size='sm' variant='ghost' onPress={pending.retry}>
            Try again
          </UiButton>
        </Notice>
      )
  }
}

/**
 * The borrower's first step, Choose a lender (spec 6.3): the field for a key the lender gave them,
 * which opens path 2 of spec 5.4 with Continue, and the lenders whose terms verified, whose cards
 * open path 1. Entries that did not verify are only counted.
 */
export default function ChooseLenderPage() {
  const { lenders, hiddenCount, ownLeftOut, ownKey, wasm, pending } = useLenders()
  const note = (useLocation().state as ChooseLenderState | null)?.note
  const navigate = useNavigate()
  const [now] = useState(() => Date.now())
  const [keyValue, setKeyValue] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)

  const onKeyChange = (value: string) => {
    setKeyValue(value)
    setKeyError(null)
  }

  const onContinue = () => {
    if (wasm === undefined) return
    const target = pastedKeyTarget(keyValue, wasm, ownKey)
    if (target.kind === 'go') void navigate(target.to)
    else setKeyError(target.message)
  }

  const directory: DirectoryView =
    pending === null
      ? {
          kind: 'listed',
          lenders: lenders.map(({ keyText, name, pair, publishedAt }) => ({
            name,
            keyText,
            terms: pair,
            published: publishedAt === null ? 'at an unknown time' : timeAgo(publishedAt, now),
          })),
          hiddenCount,
          ownLeftOut,
        }
      : pending.kind === 'loading'
        ? { kind: 'loading' }
        : { kind: 'failed', alert: <LendersPendingView pending={pending} /> }

  return (
    <ChooseLenderView
      note={note}
      keyValue={keyValue}
      onKeyChange={onKeyChange}
      onContinue={onContinue}
      keyError={keyError}
      canContinue={wasm !== undefined}
      directory={directory}
      pair={PAIR}
    />
  )
}
