import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import type { DirectoryEntry } from '@/api/indexer/private'

import { createOwnEntryReader } from './ownEntry'

const PUBKEY = 'ab'.repeat(32)

const ENTRY: DirectoryEntry = {
  pubkey: PUBKEY,
  display_name: 'Acme',
  terms: null,
  terms_published_at: null,
  signed_challenge: null,
  signature: null,
  created_at: 1,
  updated_at: 1,
}

const notFound = () => new ApiError('API error: 404 Not Found', { status: 404 })

describe('createOwnEntryReader', () => {
  it('takes the lookup, which answers 200 whether or not the key has an entry', async () => {
    const readOwnEntry = createOwnEntryReader()
    const byKey = vi.fn()
    expect(await readOwnEntry({ lookup: async () => ENTRY, byKey }, PUBKEY)).toBe(ENTRY)
    expect(await readOwnEntry({ lookup: async () => null, byKey }, PUBKEY)).toBeNull()
    expect(byKey).not.toHaveBeenCalled()
  })

  it('reads by key from an indexer older than the lookup, which answers it 404', async () => {
    const readOwnEntry = createOwnEntryReader()
    const lookup = vi.fn(async () => {
      throw notFound()
    })
    const byKey = vi.fn(async () => ENTRY)
    expect(await readOwnEntry({ lookup, byKey }, PUBKEY)).toBe(ENTRY)
    expect(byKey).toHaveBeenCalledWith(PUBKEY)
  })

  it("takes an older indexer's 404 by key as no entry", async () => {
    const readOwnEntry = createOwnEntryReader()
    const reads = {
      lookup: async () => {
        throw notFound()
      },
      byKey: async (): Promise<DirectoryEntry> => {
        throw notFound()
      },
    }
    expect(await readOwnEntry(reads, PUBKEY)).toBeNull()
  })

  it('fails on any other error, without reading by key', async () => {
    const readOwnEntry = createOwnEntryReader()
    const failure = new ApiError('API error: 500', { status: 500 })
    const byKey = vi.fn()
    const lookup = async () => {
      throw failure
    }
    await expect(readOwnEntry({ lookup, byKey }, PUBKEY)).rejects.toBe(failure)
    expect(byKey).not.toHaveBeenCalled()
  })

  it('fails when the read by key fails otherwise', async () => {
    const readOwnEntry = createOwnEntryReader()
    const failure = new ApiError('API error: 503', { status: 503 })
    const reads = {
      lookup: async () => {
        throw notFound()
      },
      byKey: async (): Promise<DirectoryEntry> => {
        throw failure
      },
    }
    await expect(readOwnEntry(reads, PUBKEY)).rejects.toBe(failure)
  })

  it('reads by key only, once an older indexer has answered the lookup 404', async () => {
    const readOwnEntry = createOwnEntryReader()
    const lookup = vi.fn(async () => {
      throw notFound()
    })
    const byKey = vi.fn(async () => ENTRY)
    expect(await readOwnEntry({ lookup, byKey }, PUBKEY)).toBe(ENTRY)
    expect(await readOwnEntry({ lookup, byKey }, PUBKEY)).toBe(ENTRY)
    expect(lookup).toHaveBeenCalledTimes(1)
    expect(byKey).toHaveBeenCalledTimes(2)
  })

  it('keeps taking the lookup after it fails otherwise', async () => {
    const readOwnEntry = createOwnEntryReader()
    const failure = new ApiError('API error: 500', { status: 500 })
    const lookup = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(ENTRY)
    const byKey = vi.fn()
    await expect(readOwnEntry({ lookup, byKey }, PUBKEY)).rejects.toBe(failure)
    expect(await readOwnEntry({ lookup, byKey }, PUBKEY)).toBe(ENTRY)
    expect(lookup).toHaveBeenCalledTimes(2)
    expect(byKey).not.toHaveBeenCalled()
  })
})
