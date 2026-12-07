// Propose on the canvas's figures, with a static send panel. `/dev/borrow/propose` is path 1 with
// the pasted key matching; `?empty`, `?different` and `?invalid` show the key check's other states.
// `/dev/borrow/propose-key` is path 2 with a key that is not in the directory; `?entry` gives the
// key a listed name with terms, and `?entry-without-terms` one without. `?blank` opens either form
// empty, with no proposal to sum up.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import type { ProposeLender } from '@/areas/borrow/ProposeView'
import ProposeView from '@/areas/borrow/ProposeView'
import KeyCheck from '@/components/KeyCheck'
import type { KeyCheckEvent, KeyCheckInput, KeyCheckView } from '@/privateLending/keyCheck'
import type { ProposalForm } from '@/privateLending/proposalCheck'

import { FIXTURE_PAIR } from '../lender/fixtures'
import { FIXTURE_PROPOSE } from './fixtures'

const { directory, pasted } = FIXTURE_PROPOSE
const EMPTY_FORM: ProposalForm = { principal: '', days: '', collateral: '', aprPercent: '' }
/** Acme's key with its last character changed: not a valid key. */
const MISTYPED_KEY = `${directory.keyText.slice(0, -1)}q`
/** The fixture's stand-in for the directory's key, where the check lets a proposal go. */
const DIRECTORY_SEND_TO = 'directory'

/** What the key check shows for `input`, as `useKeyCheck` would, without the wasm. */
function fixtureKeyView(input: KeyCheckInput): KeyCheckView {
  const value = input.value.trim()
  if (value === '') return { state: 'empty', sendTo: input.anywayFor }
  if (value === directory.keyText) return { state: 'match', sendTo: DIRECTORY_SEND_TO }
  if (value === directory.otherKeyText) {
    return { state: 'different', sendTo: null, pastedKeyText: value }
  }
  return { state: 'invalid', sendTo: null }
}

/** The fixture's form and message: the canvas's figures, or empty with `?blank`. */
function useFixtureForm(figures: ProposalForm) {
  const blank = useSearchParams()[0].has('blank')
  const [form, setForm] = useState(blank ? EMPTY_FORM : figures)
  const [message, setMessage] = useState('')
  return {
    blank,
    form,
    onFieldChange: (field: keyof ProposalForm, value: string) =>
      setForm(current => ({ ...current, [field]: value })),
    message,
    onMessageChange: setMessage,
  }
}

/** Path 1: a proposal to Acme Capital, from its directory card. */
export function ProposeFixture() {
  const [params] = useSearchParams()
  const { blank, ...form } = useFixtureForm(directory.form)
  const [input, setInput] = useState<KeyCheckInput>(() => ({
    value: params.has('empty')
      ? ''
      : params.has('different')
        ? directory.otherKeyText
        : params.has('invalid')
          ? MISTYPED_KEY
          : directory.keyText,
    anywayFor: null,
  }))
  const view = fixtureKeyView(input)
  const onInput = (event: KeyCheckEvent) =>
    setInput(current =>
      event.type === 'input'
        ? { value: event.value, anywayFor: null }
        : {
            ...current,
            anywayFor: event.checked && current.value.trim() === '' ? DIRECTORY_SEND_TO : null,
          },
    )

  return (
    <ProposeView
      lender={{
        path: 'directory',
        name: directory.name,
        keyText: directory.keyText,
        keyCheck: (
          <KeyCheck
            lenderName={directory.name}
            input={input}
            view={view}
            onInput={onInput}
            onProposeToPasted={() => undefined}
          />
        ),
      }}
      pair={FIXTURE_PAIR}
      {...form}
      hints={directory.hints}
      errors={null}
      summary={blank ? null : directory.summary}
      outsider={directory.outsider}
      coinProblem={null}
      hasUnsentCreation={false}
      blocked={view.sendTo === null ? 'key' : blank ? 'form' : null}
      onSend={() => undefined}
    />
  )
}

/** Path 2: a proposal to the key the borrower pasted, or a lender's link. */
export function ProposeKeyFixture() {
  const [params] = useSearchParams()
  const { blank, ...form } = useFixtureForm(pasted.form)
  const entry = params.has('entry')
    ? { name: 'Northwind Bank', hasTerms: true }
    : params.has('entry-without-terms')
      ? { name: 'Lookalike Capital', hasTerms: false }
      : undefined
  const lender: ProposeLender = {
    path: 'pasted',
    keyText: pasted.keyText,
    ...(entry === undefined ? {} : { entry }),
  }

  return (
    <ProposeView
      lender={lender}
      pair={FIXTURE_PAIR}
      {...form}
      hints={entry?.hasTerms ? pasted.entryHints : pasted.hints}
      errors={null}
      summary={blank ? null : pasted.summary}
      outsider={pasted.outsider}
      coinProblem={null}
      hasUnsentCreation={false}
      blocked={blank ? 'form' : null}
      onSend={() => undefined}
    />
  )
}
