import PrivacyTag from '@/components/PrivacyTag'

import { HIDDEN_GROUPS, SECTION_IDS, SECTION_TITLES } from '../landingContent'

/**
 * Exactly what is hidden, and what isn't (6.1, in 5.5's terms): what only the two parties read,
 * what everyone reads, and what is not promised.
 */
export function WhatIsHidden() {
  return (
    <section id={SECTION_IDS.hidden} className='bg-surface'>
      <div className='mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-24 sm:px-8'>
        <h2 className='font-display text-title-phone sm:text-title font-bold text-balance'>
          {SECTION_TITLES.hidden}
        </h2>
        <div className='grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-5'>
          {HIDDEN_GROUPS.map(group =>
            group.kind === 'not-promised' ? (
              <div
                key={group.tag}
                className='border-line flex flex-col items-start gap-4 rounded-3xl border p-7'
              >
                <span className='border-muted text-muted text-note rounded-full border px-3 py-[3px]'>
                  {group.tag}
                </span>
                <p className='text-ink-body'>{group.text}</p>
              </div>
            ) : (
              <div
                key={group.tag}
                className='bg-background flex flex-col items-start gap-4 rounded-3xl p-7'
              >
                <PrivacyTag kind={group.kind}>{group.tag}</PrivacyTag>
                <ul className='text-ink-body list-disc space-y-2 pl-5'>
                  {group.items.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  )
}
