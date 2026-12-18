export const ALLOCATION_COLORS = [
  '#67a5ff', '#42d3b0', '#f4bd60', '#b99aff', '#f282a4',
  '#57cfe8', '#df9c62', '#a3d66c', '#e19fe6', '#8fbcff',
  '#d4ca72', '#7ccf99', '#faab90', '#b5a4df', '#84b8c0',
  '#dda2b6', '#a3b971', '#e4bd9b', '#8faad4', '#c4b1a3',
]

export const DEFAULT_REMAINING_COLOR = '#73829d'

export function defaultAllocationColor(index: number): string {
  return ALLOCATION_COLORS[index % ALLOCATION_COLORS.length]
}

export function normalizeAllocationColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback
}
