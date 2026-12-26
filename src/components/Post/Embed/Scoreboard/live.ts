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

import {getUnsetStart, isNewStatus, isStartNear} from './gameState'
import {
  type Competitor,
  type Game,
  type GameStatus,
  type Period,
  type Situation,
  type Snapshot,
} from './types'
import {
  getRefreshInterval,
  hasChangedSinceSnapshot,
  isInProgress,
  laySnapshot,
} from './utils'

const LIVE_ORIGIN = 'https://scores.professorbutts.com'
/** An older entry isn't live; the card service answers 404 for it too. */
export const LIVE_MAX_AGE = 120_000
/** How often to ask the card service while the game is on or about to start. */
export const LIVE_POLL = 15_000
/** A card doesn't wait longer for the live state: then the record is all there is. */
export const LIVE_TIMEOUT = 5_000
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
  /** Why it stands still, e.g. 'Rain', and when it is expected to go on. */
  statusReason?: string
  resumesAt?: string
  /** Stats blocks that change with it: the line score of a tennis match. */
  stats?: unknown
  /** When the bot saw this state. */
  updatedAt: string
  /** updatedAt of the last game record the bot wrote. */
  recordAt?: string
  /** The entry's age when the card service answered. */
  ageMs: number
}

/** A status is a word: one we don't know yet is shown as it is. */
const STATUS = /^[a-z][a-z0-9 _-]{0,47}$/i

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
 * A usable entry: a status word, whole scores of 0 or more, a parseable
 * updatedAt and its age. The other fields are checked where they're used.
 */
export function isLiveEntry(v: unknown): v is LiveEntry {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    STATUS.test(v.status) &&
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

function blocks(stats: unknown): unknown[] {
  return Array.isArray(stats) ? (stats as unknown[]) : []
}

/** The entry's stats blocks, and the record's of other kinds. */
function liveStats(game: Game, entry: LiveEntry) {
  const fresh = blocks(entry.stats)
  if (!fresh.length) return game.stats
  const kind = (x: unknown) => (isObject(x) ? x.$type : undefined)
  const kinds = fresh.map(kind)
  return [...fresh, ...blocks(game.stats).filter(x => !kinds.includes(kind(x)))]
}

/**
 * One side's score from the entry. In tennis the sets go with it: as text, or
 * in the entry's line score, which the record's older text must not hide.
 */
function liveSide(game: Game, entry: LiveEntry, at: 'home' | 'away') {
  const {score, scoreDisplay} = entry[at]
  const team: Competitor = {...game[at], score}
  if (typeof scoreDisplay === 'string') return {...team, scoreDisplay}
  if (game.sport === 'tennis' && blocks(entry.stats).length)
    return {...team, scoreDisplay: undefined}
  return team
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
 * Why a game stands still, and until when, goes with the state it came with,
 * and an entry can bring the sets of a tennis match.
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
  const stop = (key: 'statusReason' | 'resumesAt') =>
    typeof entry[key] === 'string' && entry[key]
      ? entry[key]
      : entry.status === game.status
        ? game[key]
        : undefined
  return {
    ...game,
    status: entry.status,
    home: liveSide(game, entry, 'home'),
    away: liveSide(game, entry, 'away'),
    period: livePeriod(entry.period),
    clock:
      typeof entry.clock === 'string' && entry.clock ? entry.clock : undefined,
    situation: isObject(entry.situation) ? entry.situation : undefined,
    lastPlay:
      typeof entry.lastPlay === 'string' && entry.lastPlay
        ? entry.lastPlay
        : undefined,
    statusReason: stop('statusReason'),
    resumesAt: stop('resumesAt'),
    stats: liveStats(game, entry),
    updatedAt: entry.updatedAt,
  }
}

/** How far a post's clock may be ahead of ours, as in the card service. */
const FUTURE_SLACK = 60_000

/**
 * Whether a post has a newer state than the record in hand: the bot doesn't
 * write one for every change, and ours can be an older copy. A record that says
 * it is over or held up always stands: the bot writes that at once, and stamps
 * a post a little later than it read the score.
 */
export function isPostNewer(
  record: {status: string; updatedAt: string},
  snapshot: {capturedAt: string},
  now = Date.now(),
) {
  const at = Date.parse(snapshot.capturedAt)
  return (
    !isGameOver(record.status) &&
    (!isNewStatus(record.status) || record.status === 'standings') &&
    Date.parse(record.updatedAt) < at &&
    at <= now + FUTURE_SLACK
  )
}

/** The game with the state of a post laid over it when that is a newer one. */
export function mergePost(game: Game, snapshot: Snapshot): Game {
  return isPostNewer(game, snapshot) && hasChangedSinceSnapshot(game, snapshot)
    ? laySnapshot(game, snapshot)
    : game
}

/** Whether there can be a live state: the game is on, or about to start. */
export function isLiveExpected(game: Game, now = Date.now()) {
  // Not for a suspended game or one without a time: nothing comes in.
  if (game.status === 'suspended' || getUnsetStart(game)) return false
  return game.status === 'scheduled'
    ? isStartNear(game.startsAt, now)
    : !isGameOver(game.status)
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
