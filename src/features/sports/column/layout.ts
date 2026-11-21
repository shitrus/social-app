/*
 * When the Sports feed column shows. See ./const.ts for how it makes room.
 */

import {useMediaQuery} from 'react-responsive'

import {useSession} from '#/state/session'
import {IS_WEB} from '#/env'
import {SPORTS_COLUMN_MIN_WINDOW_WIDTH} from './const'
import {useSportsColumnOpen} from './state'

/** True when the window is wide enough for the column (web only). */
export function useSportsColumnFits() {
  const wide = useMediaQuery({minWidth: SPORTS_COLUMN_MIN_WINDOW_WIDTH})
  return IS_WEB && wide
}

/** True when the column should be on screen for this route. */
export function useSportsColumnVisible(routeName: string) {
  const fits = useSportsColumnFits()
  const open = useSportsColumnOpen()
  const {hasSession} = useSession()
  return fits && open && hasSession && !routeName.startsWith('Messages')
}
