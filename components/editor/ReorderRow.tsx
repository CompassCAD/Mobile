import type { ReactNode } from 'react'

export interface ReorderRowProps {
  children: ReactNode
  list: 'layers' | 'hierarchy'
  id: string
  disabled?: boolean
  onDrop: (source: string, above: boolean) => void
  onContextMenu?: () => void
  onDoubleClick?: () => void
}

export default function ReorderRow({ children }: ReorderRowProps) {
  return children
}
