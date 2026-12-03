// The wallet menu's rules: pure, so tests import it.

/** Disconnect in the wallet menu: whether it is disabled, and why, shown under it. */
export interface DisconnectOffer {
  isDisabled: boolean
  /** Why Disconnect is disabled; null while it is offered. */
  reason: string | null
}

/**
 * Disconnect, the wallet menu's only way to another wallet, waits while a private transaction is
 * built, signed or broadcast (`txRunning`, from `useTxProgress`): disconnecting would take away the
 * page that shows the run, which would carry on out of sight.
 */
export function disconnectOffer({ txRunning }: { txRunning: boolean }): DisconnectOffer {
  return txRunning
    ? { isDisabled: true, reason: 'Finish the transaction first.' }
    : { isDisabled: false, reason: null }
}
