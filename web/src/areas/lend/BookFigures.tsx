import { Skeleton } from '@heroui/react'

import Figure from '@/components/Figure'
import PrivacyTag from '@/components/PrivacyTag'

import type { FigureView } from './viewTypes'

const ROW = 'grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-start gap-x-4 gap-y-5'

/**
 * The lender's book in a row of figures (`bookFigures`), tagged at its end as private to the
 * lender: one tag for the row, never one per figure (spec 5.2).
 */
export default function BookFigures({ figures }: { figures: FigureView[] }) {
  return (
    <div className={`${ROW} tabular-nums`}>
      {figures.map(({ label, value, title }) => (
        <Figure
          key={label}
          layout='stat'
          label={label}
          value={<span title={title}>{value}</span>}
        />
      ))}
      <div className='self-center sm:justify-self-end'>
        <PrivacyTag kind='private'>Private to you</PrivacyTag>
      </div>
    </div>
  )
}

/**
 * The row of figures while the scan has not answered: `count` placeholders of its shape, in the
 * line colour, as the skeleton's own matches the page's ground.
 */
export function BookFiguresSkeleton({ count }: { count: number }) {
  return (
    <div className={ROW} aria-hidden='true'>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className='flex flex-col gap-2'>
          <Skeleton className='bg-line h-8 w-28 rounded-lg' />
          <Skeleton className='bg-line h-4 w-24 rounded' />
        </div>
      ))}
    </div>
  )
}
