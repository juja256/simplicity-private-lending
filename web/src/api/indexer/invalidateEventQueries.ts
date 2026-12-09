import type { QueryClient } from '@tanstack/react-query'

import { txStatusQueryKeys } from '@/api/esplora/queryKeys'
import { softAssertNever } from '@/utils/assert'

import type { IndexerEvent } from './events'
import { privateQueryKeys } from './queryKeys'

export function invalidateEventQueries(event: IndexerEvent, queryClient: QueryClient): void {
  switch (event.type) {
    case 'block_indexed':
      // Private offers emit no event of their own: their views refetch on each indexed block, and
      // so do the confirmations of the transactions followed until final, which may be in it.
      queryClient.invalidateQueries({ queryKey: privateQueryKeys.all() })
      queryClient.invalidateQueries({ queryKey: txStatusQueryKeys.all() })
      break

    default:
      softAssertNever(event.type)
  }
}
