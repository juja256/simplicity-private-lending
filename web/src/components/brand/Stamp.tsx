import { type CSSProperties, useId } from 'react'

import { STAMP_TEXT } from './outlines'

/**
 * The CONFIDENTIAL stamp (spec 5.7): two rounded frames and the word, 300 × 92 units, in
 * `currentColor`. `texture` breaks the ink with a turbulence mask, for large sizes only.
 */
export default function Stamp({
  texture = false,
  className,
  style,
}: {
  texture?: boolean
  className?: string
  style?: CSSProperties
}) {
  // useId's characters are not all valid in a url(#…) reference.
  const filterId = `stamp-ink-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  return (
    <svg
      viewBox='0 0 300 92'
      aria-hidden='true'
      focusable='false'
      className={className}
      style={{ display: 'block', overflow: 'visible', ...style }}
    >
      {texture && (
        <defs>
          <filter id={filterId} x='-5%' y='-10%' width='110%' height='120%'>
            <feTurbulence
              type='fractalNoise'
              baseFrequency='0.85'
              numOctaves='2'
              seed='11'
              result='noise'
            />
            <feColorMatrix
              in='noise'
              type='matrix'
              values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.55'
              result='mask'
            />
            <feComposite in='SourceGraphic' in2='mask' operator='in' />
          </filter>
        </defs>
      )}
      <g filter={texture ? `url(#${filterId})` : undefined}>
        <g fill='none' stroke='currentColor'>
          <rect x='3' y='3' width='294' height='86' rx='10' strokeWidth='5' />
          <rect x='12' y='12' width='276' height='68' rx='5' strokeWidth='2' />
        </g>
        <path d={STAMP_TEXT} fill='currentColor' />
      </g>
    </svg>
  )
}
