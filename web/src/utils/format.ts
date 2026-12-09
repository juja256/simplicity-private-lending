import { NETWORK_CONFIG } from '@/constants/network-config'

import { formatCollateralUnits, formatDecimalParts, GROUP_LOCALE } from './decimalText'

export {
  formatCollateralUnits,
  formatPerCollateralRate,
  formatPrincipalPerCollateral,
  formatPrincipalUnits,
} from './decimalText'

const MINUTES_PER_BLOCK = 1 // Liquid ~1 min/block
const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 1440

/** A fee reserve in whole sats of the policy asset, grouped: `"1,000 tLsats"`. */
export function formatFeeReserve(amountSats: bigint): string {
  return `${formatCollateralUnits(amountSats, 0)} ${NETWORK_CONFIG.policyAssetSatsUnit}`
}

// blocks remaining → "Expired" / "~Xm" / "~Xh" / ">Xd".
export function formatTermLeft(blocksLeft: number): string {
  if (blocksLeft <= 0) return 'Expired'
  const minutes = blocksLeft * MINUTES_PER_BLOCK
  if (minutes < MINUTES_PER_HOUR) return `~${minutes}m`
  if (minutes < MINUTES_PER_DAY) return `~${Math.round(minutes / MINUTES_PER_HOUR)}h`
  return `>${Math.floor(minutes / MINUTES_PER_DAY)}d`
}

export function truncateAddress(address: string): string {
  if (!address) return ''
  if (address.length <= 12) return address

  // If it's a long Liquid Confidential address, use a balanced layout
  if (address.length > 50) {
    return `${address.slice(0, 6)}...${address.slice(-6)}`
  }

  // Fallback for standard Bitcoin or Unconfidential Liquid addresses
  return `${address.slice(0, 8)}...${address.slice(-4)}`
}

export const DECIMAL_AMOUNT_RE = /^\d+(\.\d+)?$/

// satoshis + USD price per unit → "$1,234.56", or null if price isn't available.
export function formatUsd(
  amount: bigint,
  decimals: number,
  priceUsd: number | null | undefined,
): string | null {
  if (priceUsd === null || priceUsd === undefined) return null
  const value = (Number(amount) / 10 ** decimals) * priceUsd
  if (!Number.isFinite(value)) return null

  const negative = value < 0
  const [whole = '0', frac = ''] = Math.abs(value).toFixed(2).split('.')
  const formatted = formatDecimalParts(BigInt(whole), frac)
  return negative ? `-$${formatted}` : `$${formatted}`
}

/** The dash a table or a figure shows for a figure not known (yet). */
export const MISSING_FIGURE = '–'

/** A block height, grouped as every page and dialog writes it: `2,749,742`, never `#2749742`. */
export function formatHeight(height: number): string {
  return height.toLocaleString(GROUP_LOCALE)
}

// days → "1 day" / "90 days" / "1,500 days".
export function formatDays(days: number): string {
  return `${days.toLocaleString(GROUP_LOCALE)} ${days === 1 ? 'day' : 'days'}`
}

// blocks → "12 min" / "3 h" / "1 day" / "41 days", rounded down, at Liquid's minute a block.
export function formatBlockSpan(blocks: number): string {
  const minutes = Math.max(0, blocks) * MINUTES_PER_BLOCK
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min`
  if (minutes < MINUTES_PER_DAY) return `${Math.floor(minutes / MINUTES_PER_HOUR)} h`
  return formatDays(Math.floor(minutes / MINUTES_PER_DAY))
}
