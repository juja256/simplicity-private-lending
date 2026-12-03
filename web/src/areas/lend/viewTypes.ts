// What the console's pure rules hand its views: a pill, a figure and a row's action, as text.
import type { OfferActionButton } from '@/privateLending/offerView'

/** A `StatusPill`: its tone and its text. */
export interface PillView {
  tone: 'good' | 'neutral' | 'warning'
  text: string
}

/** A `Figure`: its label and value, with a hover text such as an exact figure. */
export interface FigureView {
  label: string
  value: string
  title?: string
}

/** How a row's action is drawn, as `offerActionState` gives it. */
export type ActionVariant = OfferActionButton<string>['variant']

/**
 * A row's action, as the ledger's action cell draws it: a link to a page (Review), or a button
 * that runs `onPress` (a dialog's action, or Discard).
 */
export type ActionView =
  | { kind: 'link'; to: string; label: string; variant: ActionVariant }
  | { kind: 'button'; label: string; variant: ActionVariant; onPress: () => void }
