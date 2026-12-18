import { useState } from 'react'
import type { ReorderRowProps } from './ReorderRow'

export default function ReorderRow({ children, list, id, disabled, onDrop, onContextMenu, onDoubleClick }: ReorderRowProps) {
  const [edge, setEdge] = useState<'top' | 'bottom'>()
  const format = 'application/x-compasscad-' + list
  return <div draggable={!disabled} style={{
    minWidth: 0, borderRadius: 7,
    boxShadow: edge ? `inset 0 ${edge === 'top' ? '2' : '-2'}px #0080ff` : undefined,
    paddingTop: edge === 'top' ? 2 : undefined, paddingBottom: edge === 'bottom' ? 2 : undefined
  }} onDragStart={event => {
    if (disabled) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(format, id)
  }} onDragOver={event => {
    if (disabled || !event.dataTransfer.types.includes(format)) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    setEdge(event.clientY < rect.top + rect.height / 2 ? 'top' : 'bottom')
  }} onDragLeave={event => {
    if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setEdge(undefined)
  }} onDragEnd={() => setEdge(undefined)} onDrop={event => {
    setEdge(undefined)
    if (disabled || !event.dataTransfer.types.includes(format)) return
    event.preventDefault()
    const source = event.dataTransfer.getData(format)
    const rect = event.currentTarget.getBoundingClientRect()
    if (source !== id) onDrop(source, event.clientY < rect.top + rect.height / 2)
  }} onContextMenu={event => {
    if (!onContextMenu) return
    event.preventDefault()
    onContextMenu()
  }} onDoubleClick={event => {
    if (!(event.target instanceof Element) || !event.target.closest('[aria-label]')) onDoubleClick?.()
  }}>
    {children}
  </div>
}
