import { useQueryClient } from '@tanstack/react-query'
import { type PropsWithChildren, useEffect, useState } from 'react'

import { INDEXER_EVENT_NAMES, parseIndexerEvent } from '@/api/indexer/events'
import { invalidateEventQueries } from '@/api/indexer/invalidateEventQueries'
import { env } from '@/constants/env'

import { type IndexedBlock, IndexedBlockContext } from './IndexedBlockContext'
import { keepSubscribed } from './keepSubscribed'

/**
 * The indexer's event stream: each event refetches the queries it changes
 * (`invalidateEventQueries`), and `children` get the last block it reported (`useIndexedBlock`),
 * to act on a new block. While the indexer is down the stream is tried again with a growing wait
 * (`keepSubscribed`), not every few seconds.
 */
export function IndexerSubscription({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const [block, setBlock] = useState<IndexedBlock | null>(null)

  useEffect(() => {
    const handle = (event: MessageEvent<string>) => {
      const parsed = parseIndexerEvent(event.data)
      if (!parsed) return
      invalidateEventQueries(parsed, queryClient)
      if (parsed.type === 'block_indexed') setBlock({ height: parsed.height })
    }

    return keepSubscribed(
      () => new EventSource(`${env.VITE_API_URL}/events`),
      source => {
        for (const name of INDEXER_EVENT_NAMES) source.addEventListener(name, handle)
      },
    )
  }, [queryClient])

  return <IndexedBlockContext.Provider value={block}>{children}</IndexedBlockContext.Provider>
}
