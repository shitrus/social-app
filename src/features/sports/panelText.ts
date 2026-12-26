/*
 * What a game's row in the Sports panel says next to its scores: where the
 * game stands, and a line under the row for what it has no room for.
 */

import {
  getDayPlayed,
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
import {type PanelBoard, type PanelGame, type PanelStandingsRow} from './api'
import {type FavoriteTeam, isFavorite} from './state'

/** Text that isn't broken into two lines. */
const oneLine = (text: string) => text.replace(/\s/g, '\u00a0')

const TIME = {hour: 'numeric', minute: '2-digit'} as const

/** "4:30 PM", "Sat 4:30 PM", and with the date where a weekday could be another week's: "Fri, Jan 1, 4:00 PM". */
export function startText(iso: string, now = Date.now()) {
  const d = new Date(iso)
  const days = Math.round(
    (new Date(iso).setHours(12, 0, 0, 0) -
      new Date(now).setHours(12, 0, 0, 0)) /
      86400e3,
  )
  if (!days) return oneLine(d.toLocaleString(undefined, TIME))
  if (Math.abs(days) <= 6)
    return oneLine(d.toLocaleString(undefined, {weekday: 'short', ...TIME}))
  const date = {weekday: 'short', month: 'short', day: 'numeric'} as const
  return `${oneLine(d.toLocaleDateString(undefined, date))}, ${oneLine(d.toLocaleTimeString(undefined, TIME))}`
}

/** The day a finished game was played: "Dec 22". */
export function dayText(g: PanelGame) {
  const day = getDayPlayed(g)
  return day
    ? oneLine(
        day.toLocaleDateString(undefined, {month: 'short', day: 'numeric'}),
      )
    : undefined
}

const SCORE_OLD = 3 * 60e3
/** The time a score was read, once that is a while ago: "8:14 PM". */
export function scoreTime(g: PanelGame, now: number) {
  const at = Date.parse(g.at ?? '')
  return now - at > SCORE_OLD
    ? oneLine(new Date(at).toLocaleTimeString(undefined, TIME))
    : undefined
}

/** Games on now in the order they matter: the person's teams, ranked teams, the rest. */
export function sortLive(games: PanelGame[], favorites: FavoriteTeam[]) {
  const place = (g: PanelGame) => {
    const sides = [g.away, g.home]
    if (sides.some(s => isFavorite(favorites, g.league, s.abbreviation ?? '')))
      return 0
    return sides.some(s => s.rank) ? 1 : 2
  }
  return [...games].sort((x, y) => place(x) - place(y))
}

/** The start of a list with at most `limit` games to see: those of folded leagues don't count. */
export function shorten(games: PanelGame[], folded: string[], limit: number) {
  let seen = 0
  const end = games.findIndex(g => !folded.includes(g.league) && ++seen > limit)
  return end < 0 ? games : games.slice(0, end)
}

/** Whether a game is done, played or not: nobody is watching it now. */
export function isOver({status}: {status: string}) {
  return status === 'final' || status === 'postponed' || status === 'canceled'
}

/** The points of a team in a table whose score doesn't have them, as in soccer and hockey. */
export function tablePoints({points, score}: PanelStandingsRow) {
  return /\bpts?\b/.test(score ?? '') ? undefined : points
}

/** Where a leaderboard's event stands. */
export function boardStatusText(b: PanelBoard) {
  return b.status === 'scheduled' ? startText(b.startsAt) : getStatusWord(b)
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
