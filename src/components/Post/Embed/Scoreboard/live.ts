/*
 * The card service's live state for a game, laid over the game record.
 *
 * The score bot writes a game record only at milestones: when it's created,
 * at the start, on status and period changes, on score changes at most every
 * few minutes, and at the final. What happens in between (score, clock,
 * situation, last play) is in its live entries, which the card service serves
 * one game at a time at /live/<did>/<rkey>.json (scoreboard live.js). The
 * embed polls that while the game is on and lays a newer entry over the record
 * by the card service's own rule. With no entry it shows the record alone.
 */

import {
  type Competitor,
  type Game,
  type GameStatus,
  type Period,
  type Situation,
} from './types'
import {getRefreshInterval, isInProgress} from './utils'

const LIVE_ORIGIN = 'https://scores.professorbutts.com'
/** An older entry isn't live; the card service answers 404 for it too. */
export const LIVE_MAX_AGE = 120_000
/** How often to ask the card service while the game is on or about to start. */
export const LIVE_POLL = 15_000
/** How often to re-read the record while live entries come in. */
export const RECORD_POLL_WITH_LIVE = 60_000

/** One game's newest state from the score bot, as the card service serves it. */
export type LiveEntry = {
  status: GameStatus
  /** scoreDisplay: the games of each set, for a tennis match. */
  home: {score: number; scoreDisplay?: string}
  away: {score: number; scoreDisplay?: string}
  period?: Period
  clock?: string
  situation?: Situation
  lastPlay?: string
  /** Why it stands still, e.g. 'Rain'. */
  statusReason?: string
  /** When the bot saw this state. */
  updatedAt: string
  /** updatedAt of the last game record the bot wrote. */
  recordAt?: string
  /** The entry's age when the card service answered. */
  ageMs: number
}

const STATUSES = [
  'scheduled',
  'live',
  'halftime',
  'interval',
  'delayed',
  'suspended',
  'final',
  'postponed',
  'canceled',
]

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function hasScore(v: unknown) {
  return (
    isObject(v) &&
    typeof v.score === 'number' &&
    Number.isInteger(v.score) &&
    v.score >= 0
  )
}

/**
 * A usable entry: a known status, whole scores of 0 or more, a parseable
 * updatedAt and its age. The other fields are checked where they're used.
 */
export function isLiveEntry(v: unknown): v is LiveEntry {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    STATUSES.includes(v.status) &&
    hasScore(v.home) &&
    hasScore(v.away) &&
    typeof v.updatedAt === 'string' &&
    !Number.isNaN(Date.parse(v.updatedAt)) &&
    typeof v.ageMs === 'number' &&
    v.ageMs >= 0
  )
}

export function isGameOver(status: string) {
  return status === 'final' || status === 'postponed' || status === 'canceled'
}

export function liveUrl(did: string, rkey: string) {
  return `${LIVE_ORIGIN}/live/${encodeURIComponent(did)}/${encodeURIComponent(rkey)}.json`
}

/** A side's score from the entry; the sets of a tennis match go with it. */
function liveSide(team: Competitor, side: LiveEntry['home']): Competitor {
  return typeof side.scoreDisplay === 'string'
    ? {...team, score: side.score, scoreDisplay: side.scoreDisplay}
    : {...team, score: side.score}
}

function livePeriod(p: Period | undefined): Period | undefined {
  if (!p || !Number.isInteger(p.number) || p.number < 0) return
  return typeof p.label === 'string' && p.label
    ? {number: p.number, label: p.label}
    : {number: p.number}
}

/**
 * The game with a newer live entry laid over it, by the card service's rule
 * (scoreboard live.js overlay): status, both scores, period, clock, situation,
 * last play and updatedAt come from the entry, everything else from the
 * record, and what the entry lacks is dropped (there is no clock at halftime).
 * The record comes back as it is when the entry is missing, unusable, over two
 * minutes old or not newer than the record, or once the record says the game
 * is over.
 */
export function mergeLive(
  game: Game,
  entry: LiveEntry | null | undefined,
): Game {
  if (!isLiveEntry(entry) || entry.ageMs > LIVE_MAX_AGE) return game
  if (isGameOver(game.status)) return game
  if (!(Date.parse(entry.updatedAt) > Date.parse(game.updatedAt))) return game
  return {
    ...game,
    status: entry.status,
    home: liveSide(game.home, entry.home),
    away: liveSide(game.away, entry.away),
    period: livePeriod(entry.period),
    clock:
      typeof entry.clock === 'string' && entry.clock ? entry.clock : undefined,
    situation: isObject(entry.situation) ? entry.situation : undefined,
    lastPlay:
      typeof entry.lastPlay === 'string' && entry.lastPlay
        ? entry.lastPlay
        : undefined,
    statusReason:
      typeof entry.statusReason === 'string' ? entry.statusReason : undefined,
    updatedAt: entry.updatedAt,
  }
}

/** How often to ask for the live state: until it says the game is over. */
export function getLiveRefreshInterval(entry: LiveEntry | null | undefined) {
  return entry && isGameOver(entry.status) ? false : LIVE_POLL
}

/**
 * How often to re-read the record: as getRefreshInterval says, but once a
 * minute while the game is on and the card service answers, since the record
 * then only changes at milestones.
 */
export function getRecordRefreshInterval(
  game: Game,
  liveAnswering: boolean,
  now = Date.now(),
) {
  const every = getRefreshInterval(game, now)
  return every && liveAnswering && isInProgress(game.status)
    ? RECORD_POLL_WITH_LIVE
    : every
}

/**
 * True when the record in hand is behind the live state: the bot has written
 * a newer record since (a milestone), or the game is over and the record
 * doesn't say so yet.
 */
export function isRecordBehind(game: Game, entry: LiveEntry) {
  if (isGameOver(entry.status) && !isGameOver(game.status)) return true
  const at =
    typeof entry.recordAt === 'string' ? Date.parse(entry.recordAt) : NaN
  return at > Date.parse(game.updatedAt)
}
