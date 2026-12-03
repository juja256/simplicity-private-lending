import type { SVGProps } from 'react'

export default function MonitorIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      fill='none'
      role='presentation'
      focusable='false'
      aria-hidden='true'
      viewBox='0 0 20 20'
      xmlns='http://www.w3.org/2000/svg'
      stroke='currentColor'
      strokeWidth='1.6'
      strokeLinecap='round'
      strokeLinejoin='round'
      {...props}
    >
      <rect x='2.5' y='3.5' width='15' height='10' rx='2' />
      <path d='M7 17h6M10 13.5V17' />
    </svg>
  )
}
