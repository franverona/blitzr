'use client'

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useId } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import {
  DEFAULT_SIDEBAR_LAYOUT,
  type NavKey,
  reorderSidebar,
  type SidebarItem,
} from '@/lib/sidebar'
import { NAV_ICONS } from './NavLinks'
import { GripVerticalIcon } from './NavIcons'
import { useSettings } from './SettingsProvider'
import { buttonClass } from './styles'
import { Switch } from './Switch'

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/** Settings → Sidebar: drag to reorder the nav sections, switch one off to move it under "More". */
export function SidebarSettings() {
  const s = getStrings()
  const { sidebarLayout, setSidebarLayout } = useSettings()
  // dnd-kit's own counter-based ids differ between server and client renders.
  const dndId = useId()
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const isDefault = sidebarLayout.every(
    (item, i) => item.key === DEFAULT_SIDEBAR_LAYOUT[i].key && !item.hidden,
  )
  const total = sidebarLayout.length
  const label = (key: string | number) => s.nav[key as NavKey] ?? String(key)
  const position = (key: string | number) => sidebarLayout.findIndex((i) => i.key === key) + 1

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) {
      setSidebarLayout(reorderSidebar(sidebarLayout, String(active.id), String(over.id)))
    }
  }

  function toggle(key: NavKey) {
    setSidebarLayout(
      sidebarLayout.map((item) => (item.key === key ? { ...item, hidden: !item.hidden } : item)),
    )
  }

  return (
    <>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[verticalOnly]}
        onDragEnd={handleDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: s.settings.sidebarDragInstructions },
          announcements: {
            onDragStart: ({ active }) =>
              s.settings.sidebarDragPickedUp(label(active.id), position(active.id), total),
            onDragOver: ({ active, over }) =>
              over
                ? s.settings.sidebarDragMoved(label(active.id), position(over.id), total)
                : undefined,
            onDragEnd: ({ active, over }) =>
              over
                ? s.settings.sidebarDragDropped(label(active.id), position(over.id), total)
                : s.settings.sidebarDragCancelled(label(active.id)),
            onDragCancel: ({ active }) => s.settings.sidebarDragCancelled(label(active.id)),
          },
        }}
      >
        <SortableContext
          items={sidebarLayout.map((item) => item.key)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="flex flex-col gap-1">
            {sidebarLayout.map((item) => (
              <SortableRow key={item.key} item={item} onToggle={() => toggle(item.key)} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div>
        <button
          type="button"
          onClick={() => setSidebarLayout([...DEFAULT_SIDEBAR_LAYOUT])}
          disabled={isDefault}
          className={buttonClass({ size: 'sm' })}
        >
          {s.settings.sidebarReset}
        </button>
      </div>
    </>
  )
}

function SortableRow({ item, onToggle }: { item: SidebarItem; onToggle: () => void }) {
  const s = getStrings()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.key })
  const Icon = NAV_ICONS[item.key]
  const label = s.nav[item.key]

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md border px-2 py-1.5 ${
        isDragging
          ? 'relative z-10 border-zinc-300 bg-white shadow-md dark:border-zinc-700 dark:bg-zinc-800'
          : 'border-transparent'
      }`}
    >
      {/* The handle spans the label so the whole row is a drag target, but not the switch. */}
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={s.settings.sidebarDragHandle(label)}
        className={`flex flex-1 touch-none items-center gap-2 rounded text-left focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <GripVerticalIcon className="size-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
        <Icon
          className={`size-5 shrink-0 ${item.hidden ? 'text-zinc-400 dark:text-zinc-600' : ''}`}
        />
        <span className={item.hidden ? 'text-zinc-500 dark:text-zinc-500' : ''}>{label}</span>
      </button>
      <label className="flex cursor-pointer">
        <Switch
          checked={!item.hidden}
          onChange={onToggle}
          ariaLabel={s.settings.sidebarShow(label)}
        />
      </label>
    </li>
  )
}
