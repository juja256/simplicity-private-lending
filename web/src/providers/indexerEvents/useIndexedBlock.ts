import { useContext } from 'react'

import { type IndexedBlock, IndexedBlockContext } from './IndexedBlockContext'

/** The last block the indexer reported (`IndexedBlockContext`): a new value for each. */
export function useIndexedBlock(): IndexedBlock | null {
  return useContext(IndexedBlockContext)
}
