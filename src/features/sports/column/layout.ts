/*
 * When the Sports feed column shows. See ./const.ts for how it makes room.
 */

import {useMediaQuery} from 'react-responsive'

import {IS_WEB} from '#/env'
import {SPORTS_COLUMN_MIN_WINDOW_WIDTH} from './const'
import {useSportsColumnOpen} from './state'

/** True when the window is wide enough for the column (web only). */
export function useSportsColumnFits() {
  const wide = useMediaQuery({minWidth: SPORTS_COLUMN_MIN_WINDOW_WIDTH})
  return IS_WEB && wide
}

/** The right sidebar, where the Sports panel opens: not on narrow windows, Chat has none, and the Sports screen is it. */
export function hasSportsPanel(routeName: string, rightNavVisible: boolean) {
  return (
    rightNavVisible &&
    !routeName.startsWith('Messages') &&
    routeName !== 'Sports'
  )
}

/** What the Sports button in the left menu opens. */
export function sportsButtonOpens({
  routeName,
  rightNavVisible,
  columnFits,
  columnOpen,
}: {
  routeName: string
  rightNavVisible: boolean
  columnFits: boolean
  columnOpen: boolean
}): 'column' | 'panel' | 'screen' {
  if (routeName === 'Sports') return 'screen'
  if (columnFits && !columnOpen) return 'column'
  return hasSportsPanel(routeName, rightNavVisible) ? 'panel' : 'screen'
}

/**
 * True when the column should be on screen for this route: on Home when the window fits it and it's toggled open
 * (the trophy button by the feeds button, the column's X, or the left nav's Sports; Cyrus 2026-12-08, 2026-12-16),
 * nowhere else.
 * Collapsed, Home gets the stock centered layout like every other screen.
 */
export function useSportsColumnVisible(routeName: string) {
  const fits = useSportsColumnFits()
  const open = useSportsColumnOpen()
  return fits && open && routeName === 'Home'
}
