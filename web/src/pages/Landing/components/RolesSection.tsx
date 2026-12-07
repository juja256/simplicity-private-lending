import { ROLES, SECTION_IDS } from '../landingContent'
import { EntranceLink } from './LandingHero'

/** If you borrow / If you lend (6.1): what each side does, and its area's entrance. */
export function RolesSection() {
  return (
    <section
      id={SECTION_IDS.lenders}
      className='mx-auto grid max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(min(440px,100%),1fr))] gap-12 px-4 pt-12 pb-24 sm:px-8'
    >
      {ROLES.map(({ title, text, action }) => (
        <div key={title} className='flex flex-col items-start gap-5'>
          <h2 className='font-display text-title-phone font-bold'>{title}</h2>
          <p className='text-ink-body'>{text}</p>
          <EntranceLink {...action} />
        </div>
      ))}
    </section>
  )
}
