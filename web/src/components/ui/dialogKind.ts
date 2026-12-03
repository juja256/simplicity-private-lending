/** A dialog is a centred modal, or a bottom drawer on a phone (spec 6.4). */
export type DialogKind = 'modal' | 'drawer'

/** Below this width a dialog opens as a bottom drawer: the spec's phone breakpoint (section 7). */
export const PHONE_QUERY = '(max-width: 639px)'

/**
 * The kind a dialog takes: chosen from the viewport (`isPhone`) as the dialog opens, then kept
 * while it stays open, so a rotation or a resize never swaps a modal for a drawer, which would
 * unmount a transaction being signed. Null while closed, so the next opening chooses again.
 */
export function dialogKind(
  previous: DialogKind | null,
  isOpen: boolean,
  isPhone: boolean,
): DialogKind | null {
  if (!isOpen) return null
  return previous ?? (isPhone ? 'drawer' : 'modal')
}
