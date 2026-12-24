/*
 * What a game's row in the Sports panel says next to its scores: where the
 * game stands, and a line under the row for what it has no room for.
 */

import {
  getDecision,
  getEarlyEnd,
  getGameNumberLabel,
  getNoResult,
  getStatusReason,
  getStatusWord,
  getUnsetStart,
  getUnsetStartText,
  hasMissedStart,
  hasStarted,
  isNewStatus,
} from '#/components/Post/Embed/Scoreboard/gameState'
import {type Game} from '#/components/Post/Embed/Scoreboard/types'
import {type PanelGame} from './api'

function startText(iso: string) {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return d.toLocaleString(
    undefined,
    today
      ? {hour: 'numeric', minute: '2-digit'}
      : {weekday: 'short', hour: 'numeric', minute: '2-digit'},
  )
}

/** Where a game stands: "Q3 4:12", "Final", "Intermission". */
export function statusText(g: PanelGame) {
  if (g.status === 'halftime') return 'Half'
  if (g.status === 'live') return [g.period, g.clock].filter(Boolean).join(' ')
  const early = getEarlyEnd(g)
  if (early) return early === 'walkover' ? 'Walkover' : `Final, ${early}`
  if (g.status === 'final')
    return getNoResult(g) ?? (g.period ? `Final/${g.period}` : 'Final')
  const unset = getUnsetStartText(g, {month: 'short', day: 'numeric'})
  if (g.status === 'scheduled') return unset ?? startText(g.startsAt)
  if (isNewStatus(g.status)) return getStatusWord(g)
  return g.status[0].toUpperCase() + g.status.slice(1)
}

/** The same for a covered game: nothing in it tells the score, like overtime, a set or a walkover would. */
export function coveredStatusText(g: PanelGame) {
  if (g.status === 'final') return 'Final'
  if (g.status === 'live') return 'Live'
  if (g.status === 'interval') return 'Break'
  return statusText(g)
}

/**
 * A line under a game for what its row has no room for: "Game 2", why it
 * stands still and where it stopped, when it was to start, or who won when the
 * score doesn't say.
 */
export function noteText(g: PanelGame, others: PanelGame[]) {
  const stopped = isNewStatus(g.status)
  const unset = getUnsetStart(g)
  const reason =
    stopped || g.status === 'postponed' || getNoResult(g)
      ? getStatusReason(g)
      : undefined
  // Where it stopped: "Top 5th", "End P1". A break can have that for its name ("Lunch"), and a delay for its reason.
  const at = stopped ? [g.period, g.clock].filter(Boolean).join(' ') : ''
  const said = [getStatusWord(g), reason].some(
    x => x?.toLowerCase() === at.toLowerCase(),
  )
  return [
    getGameNumberLabel(g, others),
    reason,
    hasMissedStart(g) ? `Was set for ${startText(g.startsAt)}` : '',
    said ? '' : at,
    g.status === 'suspended' && hasStarted(g)
      ? 'To be finished another day'
      : '',
    unset && (stopped || g.status === 'postponed') ? getUnsetStartText(g) : '',
    getDecision(g),
  ]
    .filter(Boolean)
    .join(' \u00b7 ')
}

/** What the panel's list knows about a game, as a record for the scorecard. */
export function gameFromList(g: PanelGame): Game {
  return {
    sport: g.sport ?? '',
    league: g.leagueLabel.replace(/^[^\p{L}\p{N}]+/u, ''),
    startsAt: g.startsAt,
    status: g.status,
    home: g.home,
    away: g.away,
    // The list has only the period's name; a number says that there is one
    period: g.period ? {number: 1, label: g.period} : undefined,
    clock: g.clock,
    startTimeTbd: g.startTimeTbd,
    startDay: g.startDay,
    gameNumber: g.gameNumber,
    statusReason: g.statusReason,
    result: g.result,
    updatedAt: '',
  }
}
