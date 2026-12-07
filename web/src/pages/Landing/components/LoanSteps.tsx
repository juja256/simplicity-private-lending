import { LOAN_STEPS, SECTION_IDS, SECTION_TITLES } from '../landingContent'

/** How a loan runs (6.1): four numbered steps, since they are a sequence. */
export function LoanSteps() {
  return (
    <section
      id={SECTION_IDS.how}
      className='mx-auto flex max-w-[1200px] flex-col gap-10 px-4 pt-24 pb-12 sm:px-8'
    >
      <h2 className='font-display text-title-phone sm:text-title font-bold text-balance'>
        {SECTION_TITLES.how}
      </h2>
      <ol className='grid list-none grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-5'>
        {LOAN_STEPS.map(({ title, text }, index) => (
          <li key={title} className='bg-surface flex flex-col gap-3 rounded-3xl p-6'>
            <span className='font-display text-private-ink text-[40px] leading-none font-bold'>
              {index + 1}
            </span>
            <h3 className='font-sans font-semibold'>{title}</h3>
            <p className='text-ink-body text-[15px]'>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
