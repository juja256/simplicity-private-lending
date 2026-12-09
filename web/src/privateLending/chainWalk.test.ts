import type { Transaction } from 'lwk_wasm'
import { describe, expect, it } from 'vitest'

import type { EsploraOutspend } from '@/api/esplora/schemas'
import type { PrivateUtxo } from '@/api/indexer/private'
import { MAX_LOAN_INSTALLMENTS } from '@/simplicity/private-lending/layout'
import { lwk } from '@/test/lwk'
import {
  acceptanceTxid,
  BURN_SCRIPT,
  creationTxid,
  fakeChain,
  fakeChainReader,
  fixture,
  installmentTxid,
  openOffer,
  standIn,
  type StandInOutput,
  txidOf,
  WALLET_SCRIPT,
} from '@/test/privateChain'

import { principalClaimTxid } from './candidate'
import { type ChainReader, chainReader, SETTLED_DEPTH, walkOffer } from './chainWalk'
import { pinnedAuthCovenant } from './finalize'
import type { VerifiedOffer } from './verify'

/** The fixture's loan on a chain where the creation, acceptance and installment confirm in turn. */
const LOAN_HEIGHTS = { [creationTxid]: 100, [acceptanceTxid]: 101, [installmentTxid]: 102 }

function utxo(
  utxo_type: PrivateUtxo['utxo_type'],
  outpoint: string,
  created_at_height: number,
  spent?: { txid: string; height: number },
): PrivateUtxo {
  const [txid, vout] = outpoint.split(':')
  return {
    utxo_type,
    txid,
    vout: Number(vout),
    created_at_height,
    spent_txid: spent?.txid ?? null,
    spent_at_height: spent?.height ?? null,
  }
}

function covenantScript(offer: VerifiedOffer, output: 'principal' | 'repayment' | 'installment') {
  return pinnedAuthCovenant(fakeChain().deps, offer, output).script.toString()
}

function nft(asset: string, script = WALLET_SCRIPT): StandInOutput {
  return { script, asset, value: 1n }
}

describe('walkOffer', () => {
  it('walks the parity fixture to an active loan with one installment', async () => {
    const offer = await openOffer('borrower')

    const tracking = await walkOffer(offer, fakeChainReader(LOAN_HEIGHTS))

    expect(tracking).toEqual({
      status: 'active',
      created_at_height: 100,
      updated_at_height: 101,
      utxos: [
        utxo('pending_offer', `${creationTxid}:3`, 100, { txid: acceptanceTxid, height: 101 }),
        utxo('carry', `${creationTxid}:4`, 100, { txid: installmentTxid, height: 102 }),
        utxo('active_offer', `${acceptanceTxid}:0`, 101, { txid: installmentTxid, height: 102 }),
        utxo('principal', `${acceptanceTxid}:1`, 101),
        utxo('active_offer', `${installmentTxid}:1`, 102),
        utxo('installment', `${installmentTxid}:2`, 102),
        utxo('carry', `${installmentTxid}:3`, 102),
        utxo('carry', `${installmentTxid}:4`, 102),
      ],
    })
  })

  it('lists nothing for an unconfirmed creation', async () => {
    const offer = await openOffer('borrower')

    expect(await walkOffer(offer, fakeChainReader({ [creationTxid]: null }))).toBeNull()
  })

  it('treats a spend still in the mempool as unspent', async () => {
    const offer = await openOffer('borrower')
    const heights = { [creationTxid]: 100, [acceptanceTxid]: null, [installmentTxid]: null }

    const tracking = await walkOffer(offer, fakeChainReader(heights))

    expect(tracking).toEqual({
      status: 'pending',
      created_at_height: 100,
      updated_at_height: 100,
      utxos: [
        utxo('pending_offer', `${creationTxid}:3`, 100),
        utxo('carry', `${creationTxid}:4`, 100),
      ],
    })
  })

  it('a pending offer whose spend burns the lender NFT is cancelled', async () => {
    const offer = await openOffer('borrower')
    const cancel = standIn([`${creationTxid}:3`], [nft(offer.opened.lenderNft(), BURN_SCRIPT)])

    const tracking = await walkOffer(
      offer,
      fakeChainReader({ [creationTxid]: 100, [txidOf(cancel)]: 105 }, cancel),
    )

    expect(tracking?.status).toBe('cancelled')
    expect(tracking?.updated_at_height).toBe(105)
    expect(tracking?.utxos[0]).toEqual(
      utxo('pending_offer', `${creationTxid}:3`, 100, { txid: txidOf(cancel), height: 105 }),
    )
    expect(tracking?.utxos).toHaveLength(2)
  })

  it("a loan spend in no branch's layout records only the spend", async () => {
    const offer = await openOffer('borrower')
    const odd = standIn(
      [`${creationTxid}:0`, `${acceptanceTxid}:0`],
      [{ script: WALLET_SCRIPT }, { script: WALLET_SCRIPT }],
    )
    const heights = { [creationTxid]: 100, [acceptanceTxid]: 101, [txidOf(odd)]: 103 }

    const tracking = await walkOffer(offer, fakeChainReader(heights, odd))

    expect(tracking?.status).toBe('active')
    expect(tracking?.utxos).toContainEqual(
      utxo('active_offer', `${acceptanceTxid}:0`, 101, { txid: txidOf(odd), height: 103 }),
    )
    expect(tracking?.utxos.filter(item => item.txid === txidOf(odd))).toEqual([])
  })

  it('a liquidation burns the lender NFT at input 0', async () => {
    const offer = await openOffer('borrower')
    const liquidation = standIn(
      [`${acceptanceTxid}:0`, `${acceptanceTxid}:2`],
      [nft(offer.opened.lenderNft(), BURN_SCRIPT)],
    )
    const heights = { [creationTxid]: 100, [acceptanceTxid]: 101, [txidOf(liquidation)]: 110 }

    const tracking = await walkOffer(offer, fakeChainReader(heights, liquidation))

    expect(tracking?.status).toBe('liquidated')
    expect(tracking?.updated_at_height).toBe(110)
  })

  it('a claimed principal is spent', async () => {
    const offer = await openOffer('borrower')
    const claim = standIn(
      [`${acceptanceTxid}:1`, `${creationTxid}:0`],
      [nft(offer.opened.borrowerNft()), { script: WALLET_SCRIPT }],
    )
    const heights = { [creationTxid]: 100, [acceptanceTxid]: 101, [txidOf(claim)]: 104 }

    const tracking = await walkOffer(offer, fakeChainReader(heights, claim))

    expect(tracking?.status).toBe('active')
    expect(tracking?.utxos).toContainEqual(
      utxo('principal', `${acceptanceTxid}:1`, 101, { txid: txidOf(claim), height: 104 }),
    )
    expect(principalClaimTxid(creationTxid, tracking!)).toBe(txidOf(claim))
  })

  it('a full repayment pays the repayment lock', async () => {
    const offer = await openOffer('borrower')
    const repayment = standIn(
      [`${creationTxid}:0`, `${installmentTxid}:1`],
      [
        nft(offer.opened.borrowerNft(), BURN_SCRIPT),
        { script: covenantScript(offer, 'repayment') },
      ],
    )
    const heights = { ...LOAN_HEIGHTS, [txidOf(repayment)]: 120 }

    const tracking = await walkOffer(offer, fakeChainReader(heights, repayment))

    expect(tracking?.status).toBe('repaid')
    expect(tracking?.updated_at_height).toBe(120)
    expect(tracking?.utxos.at(-1)).toEqual(utxo('repayment', `${txidOf(repayment)}:1`, 120))
  })

  it('a failed outspends request fails the walk', async () => {
    const offer = await openOffer('borrower')
    const reader = fakeChainReader(LOAN_HEIGHTS)
    const failing: ChainReader = {
      ...reader,
      outspends: async (txid, vouts) => {
        if (txid === acceptanceTxid) throw new Error('esplora: 429')
        return reader.outspends(txid, vouts)
      },
    }

    await expect(walkOffer(offer, failing)).rejects.toThrow('esplora: 429')
  })

  it('stops past the most steps a loan can have', async () => {
    const offer = await openOffer('borrower')
    const borrowerNft = nft(offer.opened.borrowerNft())
    const installment = covenantScript(offer, 'installment')
    const carry = covenantScript(offer, 'principal')
    // every loan output is spent at input 1 by a fresh installment-shaped stand-in, built on demand
    const nextStep = new Map<string, string>()
    const txs = new Map<string, Transaction>()
    const stepAfter = (loanTxid: string, vout: number): string => {
      const hex = standIn(
        [`${creationTxid}:0`, `${loanTxid}:${vout}`],
        [
          borrowerNft,
          { script: WALLET_SCRIPT },
          { script: installment },
          { script: carry },
          { script: carry },
        ],
      )
      const txid = txidOf(hex)
      nextStep.set(loanTxid, txid)
      txs.set(txid, lwk.Transaction.fromString(hex))
      return txid
    }
    const reader = fakeChainReader({ [creationTxid]: 100, [acceptanceTxid]: 101 })
    const endless: ChainReader = {
      tx: async txid => txs.get(txid) ?? reader.tx(txid),
      height: async txid => (txs.has(txid) ? 102 : reader.height(txid)),
      outspends: async (txid, vouts) => {
        const loanVout = txid === acceptanceTxid ? 0 : 1
        const outspends = txs.has(txid)
          ? Array.from({ length: 5 }, (): EsploraOutspend => ({ spent: false }))
          : await reader.outspends(txid, vouts)
        if (txid === creationTxid) return outspends
        const spender = nextStep.get(txid) ?? stepAfter(txid, loanVout)
        outspends[loanVout] = {
          spent: true,
          txid: spender,
          vin: 1,
          status: { confirmed: true, block_height: 102 },
        }
        return outspends
      },
    }

    await expect(walkOffer(offer, endless)).rejects.toThrow(
      'the loan has more steps than a loan can have',
    )
    // the acceptance's loan output and those of 1024 installments, then no further one
    expect(nextStep.size).toBe(MAX_LOAN_INSTALLMENTS + 1)
  }, 120_000)
})

describe('chainReader', () => {
  /** Outspends of a three-output transaction: 0 and 1 spent at `height`, 2 (the fee) never. */
  function spentAt(height: number): EsploraOutspend[] {
    return [
      ...[0, 1].map(vin => ({
        spent: true,
        txid: 'aa'.repeat(32),
        vin,
        status: { confirmed: true, block_height: height },
      })),
      { spent: false },
    ]
  }

  function reader(height: number) {
    const calls: string[] = []
    const fetched: string[] = []
    const chain = chainReader(
      {
        fetchTx: async txid => {
          fetched.push(txid)
          return lwk.Transaction.fromString(fixture.creation_tx)
        },
        fetchTipHeight: async () => 110,
      },
      {
        outspends: async txid => {
          calls.push(txid)
          return spentAt(height)
        },
        status: async () => ({ confirmed: true, block_height: 100 }),
      },
    )
    return { chain, calls, fetched }
  }

  it('re-reads the outputs a walk tracks until each is spent two blocks deep, whatever the others', async () => {
    expect(SETTLED_DEPTH).toBe(2)
    // the tip is 110: a spend at 109 is one block below it, at 108 two; output 2 is never spent
    const shallow = reader(109)
    await shallow.chain.outspends('11'.repeat(32), [0, 1])
    await shallow.chain.outspends('11'.repeat(32), [0, 1])
    expect(shallow.calls).toHaveLength(2)

    const deep = reader(108)
    expect((await deep.chain.outspends('22'.repeat(32), [0, 1]))[1]?.txid).toBe('aa'.repeat(32))
    const kept = await deep.chain.outspends('22'.repeat(32), [0, 1])
    expect(deep.calls).toHaveLength(1)
    expect(kept[0]).toEqual(spentAt(108)[0])
    await deep.chain.outspends('22'.repeat(32), [0, 1, 2])
    expect(deep.calls).toHaveLength(2)
  })

  it('asks nothing for a step that tracks no output', async () => {
    const { chain, calls } = reader(108)
    expect(await chain.outspends('33'.repeat(32), [])).toEqual([])
    expect(calls).toEqual([])
  })

  it('reads each transaction once', async () => {
    const { chain, fetched } = reader(108)
    const txid = '44'.repeat(32)
    await chain.tx(txid)
    await chain.tx(txid)
    expect(fetched).toEqual([txid])
  })

  it('a second walk of the fixture loan reads only the steps a spend may still change', async () => {
    const fake = fakeChainReader(LOAN_HEIGHTS)
    const requested: string[] = []
    const chain = chainReader(
      { fetchTx: txid => fake.tx(txid), fetchTipHeight: async () => 110 },
      {
        outspends: async txid => {
          requested.push(txid)
          return fake.outspends(txid, [])
        },
        status: async txid => {
          const height = await fake.height(txid)
          return height === null ? { confirmed: false } : { confirmed: true, block_height: height }
        },
      },
    )
    const offer = await openOffer('borrower')

    const first = await walkOffer(offer, chain)
    requested.length = 0
    const second = await walkOffer(offer, chain)

    expect(second).toEqual(first)
    // The creation's tracked outputs are spent at 101 and 102, deep below 110, while its fee
    // output stays unspent; the acceptance's principal and the installment's outputs are unspent.
    expect(requested.sort()).toEqual([acceptanceTxid, installmentTxid].sort())
  })
})
