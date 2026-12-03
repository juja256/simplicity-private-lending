// What the console's pure rules hand its views: a pill and a figure, as text.

/** A `StatusPill`: its tone and its text. */
export interface PillView {
  tone: 'good' | 'neutral' | 'warning'
  text: string
}

/** A `Figure`: its label and value, with a hover text such as an exact figure. */
export interface FigureView {
  label: string
  value: string
  title?: string
}
