import type { ReactNode } from 'react'

const STYLE = {
  private: 'bg-private text-on-private',
  public: 'bg-public text-public-text',
} as const

/**
 * Says who can see the figures beside it (spec 5.2): "Private" for what only the two parties
 * hold, "Public" for what the chain shows anyone. One per group of figures, never one per figure.
 */
export default function PrivacyTag({
  kind,
  children,
}: {
  kind: 'private' | 'public'
  children?: ReactNode
}) {
  return (
    <span
      className={`text-note inline-flex items-center rounded-full px-3 py-[3px] font-semibold whitespace-nowrap ${STYLE[kind]}`}
    >
      {children ?? (kind === 'private' ? 'Private' : 'Public')}
    </span>
  )
}
