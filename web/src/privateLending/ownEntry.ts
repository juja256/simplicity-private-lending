// The wallet's own directory entry, read by its key for the lender console. The lookup answers
// `200` with the entry or with none, so a lender who has not published yet makes no request that
// fails. An indexer older than the lookup answers it `404`: then the entry is read by its key as
// before, where a `404` means the key has none.
import { ApiError } from '@/api/errors'
import type { DirectoryEntry } from '@/api/indexer/private'

export interface OwnEntryReads {
  /** `GET /private/directory/lookup/{pubkey}`: the entry, or null for none. */
  lookup(pubkey: string): Promise<DirectoryEntry | null>
  /** `GET /private/directory/{pubkey}`: the entry, or a `404` for none. */
  byKey(pubkey: string): Promise<DirectoryEntry>
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/** The entry of `pubkey`, with or without terms, or null when the indexer has none. */
export async function readOwnEntry(
  reads: OwnEntryReads,
  pubkey: string,
): Promise<DirectoryEntry | null> {
  try {
    return await reads.lookup(pubkey)
  } catch (error) {
    if (!isNotFound(error)) throw error
  }
  try {
    return await reads.byKey(pubkey)
  } catch (error) {
    if (isNotFound(error)) return null
    throw error
  }
}
