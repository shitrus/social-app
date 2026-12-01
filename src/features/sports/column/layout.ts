/*
 * When the Sports feed column shows. See ./const.ts for how it makes room.
 */

import {useMediaQuery} from 'react-responsive'

import {IS_WEB} from '#/env'
import {SPORTS_COLUMN_MIN_WINDOW_WIDTH} from './const'

/** True when the window is wide enough for the column (web only). */
export function useSportsColumnFits() {
  const wide = useMediaQuery({minWidth: SPORTS_COLUMN_MIN_WINDOW_WIDTH})
  return IS_WEB && wide
}

/**
 * True when the column should be on screen for this route: always on Home when the window fits it, nowhere else
 * (Cyrus 2026-12-01). Other screens get the stock centered layout.
 */
export function useSportsColumnVisible(routeName: string) {
  const fits = useSportsColumnFits()
  return fits && routeName === 'Home'
}
