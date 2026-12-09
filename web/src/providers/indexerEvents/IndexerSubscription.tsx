import { useQueryClient } from '@tanstack/react-query'
import { type PropsWithChildren, useEffect, useState } from 'react'

import { INDEXER_EVENT_NAMES, parseIndexerEvent } from '@/api/indexer/events'
import { invalidateEventQueries } from '@/api/indexer/invalidateEventQueries'
import { env } from '@/constants/env'

import { type IndexedBlock, IndexedBlockContext } from './IndexedBlockContext'

/**
 * The indexer's event stream: each event refetches the queries it changes
 * (`invalidateEventQueries`), and `children` get the last block it reported (`useIndexedBlock`),
 * to act on a new block.
 */
export function IndexerSubscription({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const [block, setBlock] = useState<IndexedBlock | null>(null)

  useEffect(() => {
    const source = new EventSource(`${env.VITE_API_URL}/events`)

    const handle = (event: MessageEvent<string>) => {
      const parsed = parseIndexerEvent(event.data)
      if (!parsed) return
      invalidateEventQueries(parsed, queryClient)
      if (parsed.type === 'block_indexed') setBlock({ height: parsed.height })
    }

    for (const name of INDEXER_EVENT_NAMES) source.addEventListener(name, handle)

    return () => source.close()
  }, [queryClient])

  return <IndexedBlockContext.Provider value={block}>{children}</IndexedBlockContext.Provider>
}
