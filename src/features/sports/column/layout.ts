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
