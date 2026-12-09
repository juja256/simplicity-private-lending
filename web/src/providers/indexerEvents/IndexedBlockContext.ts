import { createContext } from 'react'

/** A block the indexer reported indexed (`block_indexed`). */
export interface IndexedBlock {
  height: number
}

/**
 * The last block the indexer reported, a new object for each report (a reorg may report a height
 * again), or null before the first. Given by `IndexerSubscription`.
 */
export const IndexedBlockContext = createContext<IndexedBlock | null>(null)
