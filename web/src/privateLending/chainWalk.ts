// A verified offer followed on chain: from its creation along Esplora's outspends, the borrower's
// view of its offer without the indexer, in the shape the indexer serves (`OfferTracking`), so the
// views, the flows and `./candidate` read it the same way.
//
// The walk reads each spend of an output it tracks and classifies it by the offer's own scripts,
// as the indexer classifies it by their layout (`crates/indexer/src/indexer/trackers/
// private_offers/core.rs`). It counts a spend once the spender is confirmed, as the indexer
// does, so a transaction just broadcast stays the business of the saved transaction's record.
// Esplora is untrusted like the indexer: the walk only decides what to show and which outpoints
// to hand a builder, and the builder checks each one on chain.
import type { Script, Transaction, TxOut } from 'lwk_wasm'

import type { EsploraOutspend, TxStatus } from '@/api/esplora/schemas'
import type { PrivateOfferStatus, PrivateUtxo, PrivateUtxoType } from '@/api/indexer/private'
import {
  ACCEPTANCE_OUTPUT,
  CANCELLATION_OUTPUT,
  CREATION_OUTPUT,
  INSTALLMENT_INPUT,
  INSTALLMENT_OUTPUT,
  LIQUIDATION_INPUT,
  LIQUIDATION_OUTPUT,
  MAX_LOAN_INSTALLMENTS,
  NFT_AMOUNT,
  REPAYMENT_INPUT,
  REPAYMENT_OUTPUT,
} from '@/simplicity/private-lending/layout'

import type { OfferTracking } from './candidate'
import type { PrivateFlowDeps } from './deps'
import type { VerifiedOffer } from './verify'

/** What the walk reads of the chain. */
export interface ChainReader {
  /** The transaction `txid`, checked to have that txid. */
  tx(txid: string): Promise<Transaction>
  /**
   * The spends of the outputs of `txid`, indexed by output: at least those of `vouts`, the ones
   * the walk tracks (none for a step that tracks no output).
   */
  outspends(txid: string, vouts: readonly number[]): Promise<EsploraOutspend[]>
  /** The block height of a confirmed transaction, `null` while it is in the mempool. */
  height(txid: string): Promise<number | null>
}

/**
 * How many blocks below the tip a spend is before it is not read again: a reorganisation that
 * deep would have to replace two blocks.
 */
export const SETTLED_DEPTH = 2

/** Spends at least `SETTLED_DEPTH` blocks below the tip, by outpoint (`txid:vout`). */
const settledSpends = new Map<string, EsploraOutspend>()

/** Transactions the walks read, by txid: a transaction never changes under its txid. */
const walkedTxs = new Map<string, Promise<Transaction>>()

/** The Esplora reads a `chainReader` makes beside `deps`: the app's in `./esploraChain`. */
export interface ChainFetchers {
  outspends(txid: string): Promise<EsploraOutspend[]>
  status(txid: string): Promise<TxStatus>
}

/**
 * The chain as Esplora serves it through `fetchers`. A spend at least `SETTLED_DEPTH` blocks below
 * the tip is kept for the session, so a step whose tracked outputs are all spent that deep is not
 * read again: a long loan's older steps are read once, whatever their other outputs (a fee output
 * is never spent). Each transaction is fetched once. The tip is read once per reader. Free of the
 * app's environment, so the Node e2e harness walks offers with its own fetchers.
 */
export function chainReader(
  deps: Pick<PrivateFlowDeps, 'fetchTx' | 'fetchTipHeight'>,
  fetchers: ChainFetchers,
): ChainReader {
  let tip: Promise<number> | undefined
  const tipHeight = () => (tip ??= deps.fetchTipHeight())

  return {
    tx: txid => {
      let tx = walkedTxs.get(txid)
      if (tx === undefined) {
        const fetching = deps.fetchTx(txid)
        // A failed fetch is not kept: the next walk asks again.
        fetching.catch(() => walkedTxs.delete(txid))
        walkedTxs.set(txid, fetching)
        tx = fetching
      }
      return tx
    },
    height: async txid => {
      const status = await fetchers.status(txid)
      if (!status.confirmed) return null
      if (status.block_height === undefined) {
        throw new Error(`Esplora lists ${txid} as confirmed at no height`)
      }
      return status.block_height
    },
    outspends: async (txid, vouts) => {
      // Every output asked for spent deep enough: nothing to read.
      const kept: EsploraOutspend[] = []
      const settled = vouts.every(vout => {
        const spend = settledSpends.get(`${txid}:${vout}`)
        if (spend !== undefined) kept[vout] = spend
        return spend !== undefined
      })
      if (settled) return kept
      const [outspends, tipAt] = await Promise.all([fetchers.outspends(txid), tipHeight()])
      outspends.forEach((spend, vout) => {
        const height = spend.status?.confirmed === true ? spend.status.block_height : undefined
        if (spend.spent && height !== undefined && tipAt - height >= SETTLED_DEPTH) {
          settledSpends.set(`${txid}:${vout}`, spend)
        }
      })
      return outspends
    },
  }
}

/** A confirmed spend of `outpoint`, or undefined for an unspent output or a spend in the mempool. */
function confirmedSpend(
  spend: EsploraOutspend | undefined,
  outpoint: string,
): { txid: string; vin: number; height: number } | undefined {
  if (spend === undefined) throw new Error(`Esplora lists no output ${outpoint}`)
  if (!spend.spent || spend.status?.confirmed !== true) return undefined
  const { txid, vin } = spend
  const height = spend.status.block_height
  if (txid === undefined || vin === undefined || height === undefined) {
    throw new Error(`Esplora lists ${outpoint} as spent, by no confirmed transaction`)
  }
  return { txid, vin, height }
}

/** Whether `output` holds exactly one explicit unit of `nft`, as `./loan` checks it. */
function holdsNft(output: TxOut | undefined, nft: string): output is TxOut {
  return output !== undefined && output.asset()?.toString() === nft && output.value() === NFT_AMOUNT
}

/** Whether `output` holds exactly one explicit unit of `nft` at a provably unspendable script. */
function burnsNft(output: TxOut | undefined, nft: string): boolean {
  return holdsNft(output, nft) && output.scriptPubkey().isProvablyUnspendable()
}

/** The SHA-256 of `output`'s script, as the covenants pin scripts; undefined without the output. */
function scriptHash(output: TxOut | undefined): string | undefined {
  return output?.scriptPubkey().jet_sha256_hex()
}

function sameScript(a: Script, b: Script): boolean {
  const left = a.bytes()
  const right = b.bytes()
  return left.length === right.length && left.every((byte, index) => byte === right[index])
}

/**
 * The input at which the borrower's branches spend the loan: the installment's and the full
 * repayment's are one (a type error here if they ever part).
 */
const BORROWER_LOAN_INPUT: typeof REPAYMENT_INPUT.offer = INSTALLMENT_INPUT.loan

/** What one spend changes: a new status, and the outputs of the spender to track. */
interface Effect {
  status?: PrivateOfferStatus
  outputs: [vout: number, type: PrivateUtxoType][]
}

/** A spend of the pending offer: the cancellation burns the lender NFT; the acceptance creates the loan. */
function pendingSpend(offer: VerifiedOffer, tx: Transaction): Effect | undefined {
  const outputs = tx.outputs
  if (burnsNft(outputs[CANCELLATION_OUTPUT.lenderNftBurn], offer.opened.lenderNft())) {
    return { status: 'cancelled', outputs: [] }
  }
  const loan = outputs[ACCEPTANCE_OUTPUT.activeOffer]
  if (loan !== undefined && sameScript(loan.scriptPubkey(), offer.scripts.activeOffer)) {
    return {
      status: 'active',
      outputs: [
        [ACCEPTANCE_OUTPUT.activeOffer, 'active_offer'],
        [ACCEPTANCE_OUTPUT.principal, 'principal'],
      ],
    }
  }
  return undefined
}

/**
 * A spend of a loan output at input `vin`. The borrower's branches spend it at input 1 and move
 * the borrower NFT to output 0: the full repayment burns it there and pays the repayment lock at
 * output 1; an installment pays the installment lock at output 2 and the carries' lock at outputs
 * 3 and 4. The liquidation spends it at input 0 and burns the lender NFT at output 0.
 */
function loanSpend(offer: VerifiedOffer, tx: Transaction, vin: number): Effect | undefined {
  const { scripts, opened } = offer
  const outputs = tx.outputs
  if (vin === BORROWER_LOAN_INPUT) {
    const nft = outputs[INSTALLMENT_OUTPUT.borrowerNft]
    if (!holdsNft(nft, opened.borrowerNft())) return undefined
    if (
      burnsNft(outputs[REPAYMENT_OUTPUT.borrowerNftBurn], opened.borrowerNft()) &&
      scriptHash(outputs[REPAYMENT_OUTPUT.repayment]) === scripts.repaymentOutputScriptHash
    ) {
      return { status: 'repaid', outputs: [[REPAYMENT_OUTPUT.repayment, 'repayment']] }
    }
    const installment =
      scriptHash(outputs[INSTALLMENT_OUTPUT.installment]) === scripts.installmentOutputScriptHash &&
      [INSTALLMENT_OUTPUT.carry, INSTALLMENT_OUTPUT.secondCarry].every(
        vout => scriptHash(outputs[vout]) === scripts.principalOutputScriptHash,
      )
    if (!installment) return undefined
    return {
      outputs: [
        [INSTALLMENT_OUTPUT.loan, 'active_offer'],
        [INSTALLMENT_OUTPUT.installment, 'installment'],
        [INSTALLMENT_OUTPUT.carry, 'carry'],
        [INSTALLMENT_OUTPUT.secondCarry, 'carry'],
      ],
    }
  }
  if (
    vin === LIQUIDATION_INPUT.offer &&
    burnsNft(outputs[LIQUIDATION_OUTPUT.lenderNftBurn], opened.lenderNft())
  ) {
    return { status: 'liquidated', outputs: [] }
  }
  return undefined
}

/** A transaction of the offer the walk reads, with the outputs it tracks there. */
interface Step {
  txid: string
  height: number
  tracked: Map<number, PrivateUtxoType>
}

/**
 * The offer's tracking, walked from its creation: its status and every UTXO its transactions
 * created, spent or not, by `created_at_height`, then in the order the walk found their
 * transaction, then by `vout`. `null` while the creation is in the mempool. Rejects if a request
 * fails, and if the loan has more steps than a loan can have (`MAX_LOAN_INSTALLMENTS`
 * installments after the acceptance), so a hostile chain source cannot make it read for ever.
 */
export async function walkOffer(
  offer: VerifiedOffer,
  chain: ChainReader,
): Promise<OfferTracking | null> {
  const creationTxid = offer.creationTx.txid().toString()
  const created = await chain.height(creationTxid)
  if (created === null) return null

  let status: PrivateOfferStatus = 'pending'
  let updated = created
  let loanOutputs = 0
  const utxos: { utxo: PrivateUtxo; order: number }[] = []
  const steps: Step[] = [
    {
      txid: creationTxid,
      height: created,
      tracked: new Map([
        [CREATION_OUTPUT.pendingOffer, 'pending_offer'],
        [CREATION_OUTPUT.carrySupply, 'carry'],
      ]),
    },
  ]

  /** Tracks `outputs` of `txid`; one already tracked keeps its first type. */
  const track = (txid: string, height: number, tx: Transaction, outputs: Effect['outputs']) => {
    let step = steps.find(known => known.txid === txid)
    if (step === undefined) {
      step = { txid, height, tracked: new Map() }
      steps.push(step)
    }
    for (const [vout, type] of outputs) {
      if (vout >= tx.outputs.length || step.tracked.has(vout)) continue
      if (type === 'active_offer') {
        loanOutputs += 1
        if (loanOutputs > MAX_LOAN_INSTALLMENTS + 1) {
          throw new Error('the loan has more steps than a loan can have')
        }
      }
      step.tracked.set(vout, type)
    }
  }

  for (let order = 0; order < steps.length; order += 1) {
    const step = steps[order]
    const outspends = await chain.outspends(step.txid, [...step.tracked.keys()])
    const tracked = [...step.tracked].sort(([a], [b]) => a - b)
    for (const [vout, type] of tracked) {
      const spend = confirmedSpend(outspends[vout], `${step.txid}:${vout}`)
      utxos.push({
        order,
        utxo: {
          utxo_type: type,
          txid: step.txid,
          vout,
          created_at_height: step.height,
          spent_txid: spend?.txid ?? null,
          spent_at_height: spend?.height ?? null,
        },
      })
      if (spend === undefined || (type !== 'pending_offer' && type !== 'active_offer')) continue

      const spender = await chain.tx(spend.txid)
      const effect =
        type === 'pending_offer'
          ? pendingSpend(offer, spender)
          : loanSpend(offer, spender, spend.vin)
      if (effect === undefined) continue
      if (effect.status !== undefined) {
        status = effect.status
        updated = spend.height
      }
      track(spend.txid, spend.height, spender, effect.outputs)
    }
  }

  utxos.sort(
    (a, b) =>
      a.utxo.created_at_height - b.utxo.created_at_height ||
      a.order - b.order ||
      a.utxo.vout - b.utxo.vout,
  )
  return {
    status,
    created_at_height: created,
    updated_at_height: updated,
    utxos: utxos.map(({ utxo }) => utxo),
  }
}
