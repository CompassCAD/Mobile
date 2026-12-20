import Select from '@/assets/icons/navigate.svg'
import Navigate from '@/assets/icons/pan.svg'
import Move from '@/assets/icons/move.svg'
import Delete from '@/assets/icons/delete.svg'
import AddPoint from '@/assets/icons/point.svg'
import AddLine from '@/assets/icons/line.svg'
import AddCircle from '@/assets/icons/circle.svg'
import AddArc from '@/assets/icons/arc.svg'
import AddRectangle from '@/assets/icons/rectangle.svg'
import AddPicture from '@/assets/icons/image.svg'
import AddPolygon from '@/assets/icons/polygon.svg'
import AddBoundbox from '@/assets/icons/boundbox.svg'
import AddLabel from '@/assets/icons/text.svg'
import AddMeasure from '@/assets/icons/measure.svg'
import Hierarchy from '@/assets/icons/hierarchy.svg'
import { componentTypes } from '@/editor/engine/Component'
import type { Icon } from './Controls'

export const tools = [
  { icon: Select, key: 'Select', locale: 'select', shortcut: 'q' },
  { icon: Navigate, key: 'Navigate', locale: 'navigate', shortcut: 'w' },
  { icon: Move, key: 'Move', locale: 'move', shortcut: 'e' },
  { icon: Delete, key: 'Delete', locale: 'delete', shortcut: 't' },
  { icon: AddPoint, key: 'AddPoint', locale: 'addPoint', shortcut: 'a' },
  { icon: AddLine, key: 'AddLine', locale: 'addLine', shortcut: 's' },
  { icon: AddCircle, key: 'AddCircle', locale: 'addCircle', shortcut: 'd' },
  { icon: AddArc, key: 'AddArc', locale: 'addArc', shortcut: 'f' },
  { icon: AddRectangle, key: 'AddRectangle', locale: 'addRectangle', shortcut: 'g' },
  { icon: AddPicture, key: 'AddPicture', locale: 'addImage', shortcut: 'z' },
  { icon: AddPolygon, key: 'AddPolygon', locale: 'addPolygon', shortcut: 'x' },
  { icon: AddBoundbox, key: 'AddBoundbox', locale: 'addBoundbox', shortcut: 'c' },
  { icon: AddLabel, key: 'AddLabel', locale: 'addLabel', shortcut: 'v' },
  { icon: AddMeasure, key: 'AddMeasure', locale: 'addMeasure', shortcut: 'b' }
] as const

/**
 * Tool rail of the tablet/desktop-like workspace: exactly these buttons, in this order.
 * Phones keep using the full `tools` list. Add a key here to expose another tool on tablets
 * (e.g. 'AddPolygon'); keyboard shortcuts keep working for every tool in `tools` regardless.
 */
export const TABLET_TOOL_KEYS = [
  'Select', 'Navigate', 'Move', 'Delete', 'AddPoint', 'AddLine', 'AddCircle', 'AddArc',
  'AddRectangle', 'AddPicture', 'AddLabel', 'AddMeasure', 'AddBoundbox'
] as const

export const tabletTools = TABLET_TOOL_KEYS.map(key => tools.find(tool => tool.key === key)!)

export const componentIcons: Record<number, Icon> = {
  [componentTypes.point]: AddPoint, [componentTypes.line]: AddLine,
  [componentTypes.circle]: AddCircle, [componentTypes.arc]: AddArc,
  [componentTypes.rectangle]: AddRectangle, [componentTypes.picture]: AddPicture,
  [componentTypes.shape]: Hierarchy, [componentTypes.polygon]: AddPolygon,
  [componentTypes.boundBox]: AddBoundbox, [componentTypes.label]: AddLabel,
  [componentTypes.measure]: AddMeasure
}
