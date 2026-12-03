// Proposals on the canvas's figures: `/dev/lend/proposals`, with `?noterms` for a lender without
// published terms, `?empty` for a book without proposals and `?loading` before the scan answers.
import { useSearchParams } from 'react-router-dom'

import { bookFigures } from '@/areas/lend/bookFigures'
import { type ProposalRowView, proposalsHeading } from '@/areas/lend/proposalRows'
import ProposalsView, { YourTerms } from '@/areas/lend/ProposalsView'
import { termsBadges } from '@/areas/lend/termsBadges'
import { formatTimeAgo } from '@/utils/timeAgo'

import { FIXTURE_FMT, FIXTURE_PAIR, FIXTURE_PROPOSALS, FIXTURE_REVIEW } from './fixtures'

const { syncedHeight, tipHeight, now, publishedAt, summary } = FIXTURE_PROPOSALS

export default function ProposalsFixture() {
  const [params] = useSearchParams()
  const noTerms = params.has('noterms')
  const empty = params.has('empty')
  const loading = params.has('loading')

  const rows: ProposalRowView[] = empty
    ? []
    : FIXTURE_PROPOSALS.rows.map(({ keyText, verdict, review, ...figures }) => ({
        id: keyText,
        borrower: { keyText },
        ...figures,
        badges: termsBadges(
          noTerms ? { kind: 'unknown', reason: 'no-terms' } : verdict,
          false,
          undefined,
        ),
        action: { kind: 'link', to: review, label: 'Review', variant: 'primary' },
        note: null,
      }))

  return (
    <ProposalsView
      heading={loading ? 'Proposals' : proposalsHeading(empty ? 0 : summary.waiting)}
      scan={{
        data: loading ? undefined : { syncedHeight },
        isFetching: false,
        isError: false,
        error: null,
        refetch: () => undefined,
      }}
      figures={loading ? undefined : bookFigures(summary, 'proposals', tipHeight, FIXTURE_FMT)}
      terms={
        <YourTerms
          terms={
            noTerms
              ? { kind: 'missing', reason: 'no-terms' }
              : {
                  kind: 'published',
                  pair: FIXTURE_REVIEW.ownPair,
                  published: `published ${formatTimeAgo(publishedAt * 1000, now)}`,
                }
          }
          pair={FIXTURE_PAIR}
        />
      }
      collateralSymbol={FIXTURE_PAIR.collateral.symbol}
      rows={rows}
      onDiscard={() => undefined}
      unopened={0}
    />
  )
}
