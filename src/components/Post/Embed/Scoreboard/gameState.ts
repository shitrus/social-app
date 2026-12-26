/*
 * What a game record says about its start, its sides and where it stands, in
 * the words people see. This is for what the records of December 2026 can say
 * on top of the older ones: the start isn't set (startTimeTbd, startDay), a
 * side isn't known (placeholder), which game of a doubleheader (gameNumber),
 * delayed, suspended, interval, a status word nobody told us about, when play
 * goes on (resumesAt), and tennis sets. A record with none of that reads as it
 * always did.
 *
 * Shared by the post embed and the Sports panel. Records are unchecked JSON,
 * so every field is looked at before it is used.
 */

const KNOWN_STATUSES = [
  'scheduled',
  'live',
  'halftime',
  'final',
  'postponed',
  'canceled',
]
const LINE_SCORE = 'com.professorbutts.sports.defs#lineScore'

type SideState = {
  name?: string
  abbreviation?: string
  score?: number
  teamRef?: string
  placeholder?: string
  scoreDisplay?: string
  winner?: boolean
}

/** How a finished game was decided (defs#result), when the record says it. */
export type GameResult = {outcome?: string; method?: string; text?: string}

/** The part of a game record, or of a game in the panel's list, read here. */
export type GameState = {
  status: string
  sport?: string
  startsAt?: string
  startTimeTbd?: boolean
  startDay?: string
  gameNumber?: number
  statusReason?: string
  resumesAt?: string
  /** An object on the record, its label in the panel's list. */
  period?: {number?: number; label?: string} | string
  result?: GameResult
  stats?: unknown
  /** A post's own view of the game. */
  isSnapshot?: boolean
  home: SideState
  away: SideState
}

/** The games one side won in a set, or the points in a match tiebreak. */
export type SetScore = {
  home: number
  away: number
  homeTiebreak?: number
  awayTiebreak?: number
  /** A tiebreak played instead of the last set: home and away are its points. */
  decider?: boolean
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0
}

function oneLine(v: unknown, max: number) {
  if (typeof v !== 'string') return ''
  const chars = [...v.replace(/\s+/g, ' ').trim()]
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
    : chars.join('')
}

/** What a list of ours says for a word out of a record. */
function lookUp(words: Record<string, string>, key: unknown) {
  return typeof key === 'string' && Object.hasOwn(words, key)
    ? words[key]
    : undefined
}

/** delayed, suspended, interval, or a word we don't know. None of them means the game is over. */
export function isNewStatus(status: unknown): boolean {
  return (
    typeof status === 'string' &&
    status.trim() !== '' &&
    !KNOWN_STATUSES.includes(status)
  )
}

/*
 * A planned stop has a name of its own in most sports: the one on the record
 * ("Lunch", "Stumps"), else the usual one. The card service has the same list
 * (scoreboard gamestate.js), so a post's card and its picture say the same.
 */
const BREAKS: Record<string, string> = {
  cricket: 'Interval',
  snooker: 'Interval',
  hockey: 'Intermission',
  volleyball: 'Between sets',
  tennis: 'Between sets',
  badminton: 'Between games',
  'table-tennis': 'Between games',
  squash: 'Between games',
  baseball: 'Between innings',
  softball: 'Between innings',
  boxing: 'Between rounds',
  mma: 'Between rounds',
  golf: 'Between rounds',
}
const BREAK_NAME =
  /^(lunch|tea|dinner|supper|stumps|drinks|innings break|interval|mid-session interval|between\b|half-? ?time|quarter-? ?time|three-? ?quarter-? ?time|intermission|break\b|rest day|adjourn)/i

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Where a game stands, as people read it: "Delayed", "Intermission". A word we
 * don't know is shown as it is: 'rain-delay' is "Rain delay".
 */
export function getStatusWord(
  game: Pick<GameState, 'status' | 'sport' | 'period'> & {situation?: unknown},
) {
  if (game.status === 'interval') {
    const names = [
      isObject(game.situation) ? game.situation.state : undefined,
      typeof game.period === 'string' ? game.period : game.period?.label,
    ].map(x => oneLine(x, 64))
    return capitalize(
      names.find(x => BREAK_NAME.test(x)) ??
        lookUp(BREAKS, game.sport) ??
        'Break',
    )
  }
  return oneLine(
    capitalize(
      game.status
        .trim()
        .replace(/[-_]+/g, ' ')
        .replace(
          /([a-z])([A-Z])/g,
          (_, a: string, b: string) => `${a} ${b.toLowerCase()}`,
        ),
    ),
    24,
  )
}

/** Why a game stands still, when the record says so: "Rain". */
export function getStatusReason(game: GameState) {
  return oneLine(game.statusReason, 48) || undefined
}

/**
 * Tennis: the score of each set. The sides' scoreDisplay ("6 7 6") is the
 * newest there is and what a post keeps; the line score adds the tiebreaks of
 * the sets that say the same.
 */
export function getSets(game: GameState): SetScore[] {
  if (game.sport !== 'tennis') return []
  const stats = Array.isArray(game.stats) ? (game.stats as unknown[]) : []
  const block = stats.find(
    (x): x is {periods: unknown[]} =>
      isObject(x) && x.$type === LINE_SCORE && Array.isArray(x.periods),
  )
  const line = (block?.periods ?? []).filter(
    (p): p is Record<string, unknown> & {home: number; away: number} =>
      isObject(p) && isCount(p.home) && isCount(p.away),
  )
  const split = (s: SideState) =>
    oneLine(s.scoreDisplay, 64)
      .split(' ')
      .filter(x => /^\d{1,2}$/.test(x))
      .map(Number)
  const home = split(game.home)
  const away = split(game.away)
  const shown: SetScore[] =
    home.length && home.length === away.length
      ? home.map((x, i) => ({home: x, away: away[i]}))
      : line.map(p => ({home: p.home, away: p.away}))
  return shown.slice(0, 7).map((set, i) => {
    const p = line[i]
    if (
      !p ||
      p.home !== set.home ||
      p.away !== set.away ||
      !isCount(p.homeTiebreak) ||
      !isCount(p.awayTiebreak)
    ) {
      return set
    }
    if (!/match tie/i.test(oneLine(p.label, 64)))
      return {
        ...set,
        homeTiebreak: p.homeTiebreak,
        awayTiebreak: p.awayTiebreak,
      }
    // Its points are of today, a post from during it doesn't know them.
    return game.isSnapshot && game.status !== 'final'
      ? set
      : {home: p.homeTiebreak, away: p.awayTiebreak, decider: true}
  })
}

/**
 * Whether there is a score to show, under way or over. 'delayed', 'suspended'
 * and unknown words don't say (a game can be suspended before anything was
 * played), so the game has to show it: points, a period or a set. The bot, the
 * index and the card service tell it the same way.
 */
export function hasStarted(game: GameState) {
  const {status, period} = game
  if (!isNewStatus(status)) {
    return status === 'live' || status === 'halftime' || status === 'final'
  }
  return (
    status === 'interval' ||
    !!game.home.score ||
    !!game.away.score ||
    (typeof period === 'string' ? period !== '' : !!period?.number) ||
    getSets(game).some(s => s.home > 0 || s.away > 0)
  )
}

/** Noon of the day a record names (YYYY-MM-DD), on this device's calendar. */
function parseDay(day: unknown) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(typeof day === 'string' ? day : '')
  if (!m) return
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12)
  return d.getMonth() === +m[2] - 1 ? d : undefined
}

/**
 * Set while the record says the start time isn't known and play hasn't begun:
 * the day, or no day when that isn't known either. startsAt is then only a
 * placeholder, never a time to show or count down to.
 */
export function getUnsetStart(game: GameState): {day?: Date} | undefined {
  if (game.startTimeTbd !== true || hasStarted(game)) return
  return {day: parseDay(game.startDay)}
}

/** "Tue, Dec 29, time not set" */
export function getUnsetStartText(
  game: GameState,
  format: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  },
) {
  const unset = getUnsetStart(game)
  if (!unset) return
  if (unset.day)
    return `${unset.day.toLocaleDateString(undefined, format)}, time not set`
  return game.status === 'postponed' ? 'New date not set' : 'Date not set'
}

/**
 * The day a game that is over was played, on this device's calendar. One that
 * never got a time has only its day at the venue: startsAt is then the last
 * minute of it, which is the next day further east.
 */
export function getDayPlayed(game: GameState) {
  if (game.startTimeTbd === true) return parseDay(game.startDay)
  const d = new Date(game.startsAt ?? '')
  return Number.isNaN(d.getTime()) ? undefined : d
}

/**
 * Whether startsAt is the start a game was set for and didn't make: it is held
 * up and hasn't begun. That isn't when it will start, so it is never shown as
 * if it were.
 */
export function hasMissedStart(game: GameState) {
  return (
    isNewStatus(game.status) && !hasStarted(game) && game.startTimeTbd !== true
  )
}

/**
 * When a game that is held up is expected to begin or go on, in the viewer's
 * time: "back at 8:15 PM", with the day when that isn't today. Not once that
 * time has passed.
 */
export function getResumeText(game: GameState, now = Date.now()) {
  const at = Date.parse(isNewStatus(game.status) ? (game.resumesAt ?? '') : '')
  if (!(at > now)) return
  const d = new Date(at)
  const time = {hour: 'numeric', minute: '2-digit'} as const
  return `${hasStarted(game) ? 'back' : 'now expected'} ${
    d.toDateString() === new Date(now).toDateString()
      ? `at ${d.toLocaleTimeString(undefined, time)}`
      : d.toLocaleString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          ...time,
        })
  }`
}

const HOUR = 60 * 60_000

/** Whether it starts within the hour, or should have started by now. */
export function isStartNear(startsAt: string, now = Date.now()) {
  return Date.parse(startsAt) - now < HOUR
}

/**
 * How long to wait before the next look at an event that hasn't begun: `near`
 * when it is about to start, else until it is, but never long, since a wait
 * that ends in a hidden tab is started over. False without a start.
 */
export function getWaitInterval(
  startsAt: string,
  near: number,
  now = Date.now(),
) {
  const wait = Date.parse(startsAt) - now
  if (Number.isNaN(wait)) return false
  if (wait < HOUR) return near
  return Math.min(Math.max(wait - HOUR, 30_000), HOUR / 4)
}

/**
 * Whether the words a post came with name this start, "December 20 at 1:00 PM"
 * or "Nov 29, 11:00 AM": they have it as it was then, in New York's time.
 */
export function saysStart(words: string | undefined, startsAt: string) {
  const d = new Date(startsAt)
  if (!words || Number.isNaN(d.getTime())) return false
  const part = (options: Intl.DateTimeFormatOptions) =>
    d
      .toLocaleString('en-US', {timeZone: 'America/New_York', ...options})
      .replace(/\s/g, ' ')
  const month = part({month: 'short'})
  const day = part({day: 'numeric'})
  const time = part({hour: 'numeric', minute: '2-digit'})
  return new RegExp(`\\b${month}[a-z]* ${day}(,| at) ${time}`).test(
    words.replace(/\s/g, ' '),
  )
}

/**
 * The sides in the order they are listed: away over home, but soccer has the
 * home team first (the card service's rule), and tennis the first player named.
 */
export function getSides(game: Pick<GameState, 'sport'>) {
  return game.sport === 'soccer' || game.sport === 'tennis'
    ? (['home', 'away'] as const)
    : (['away', 'home'] as const)
}

/**
 * What will fill a side that isn't known yet: "Winner of Orange Bowl".
 * Nobody follows, picks or roots for a side that has this.
 */
export function getPlaceholder(side: SideState | undefined) {
  return oneLine(side?.placeholder, 128) || undefined
}

/** Enough of a game to tell which one of a doubleheader it is. */
type NumberedGame = Pick<GameState, 'gameNumber' | 'startsAt' | 'startDay'> &
  Partial<Pick<GameState, 'home' | 'away'>>

/**
 * "Game 2". A first game says so only next to its second one in the same list:
 * a 1 alone means nothing.
 */
export function getGameNumberLabel(
  game: NumberedGame,
  others: NumberedGame[] = [],
) {
  const n = game.gameNumber
  if (!isCount(n) || n < 1) return
  const key = (g: NumberedGame) =>
    [
      ...[g.home, g.away]
        .map(s => s?.teamRef || s?.abbreviation || s?.name || '')
        .sort(),
      (parseDay(g.startDay) ?? new Date(g.startsAt ?? '')).toDateString(),
    ].join('|')
  const isFirstOfTwo = () =>
    others.some(
      o => isCount(o.gameNumber) && o.gameNumber > 1 && key(o) === key(game),
    )
  return n > 1 || isFirstOfTwo() ? `Game ${n}` : undefined
}

/**
 * Tennis: a match that ended early. A walkover was never played, a player who
 * defaulted was disqualified.
 */
export function getEarlyEnd(game: GameState) {
  const method = game.result?.method
  return game.sport === 'tennis' &&
    game.status === 'final' &&
    (method === 'retired' || method === 'default' || method === 'walkover')
    ? method
    : undefined
}

/** Over with no score to show: a walkover, or a forfeit without a point. */
export function isWithoutScore(game: GameState) {
  return (
    getEarlyEnd(game) === 'walkover' ||
    (game.status === 'final' &&
      game.result?.method === 'forfeit' &&
      !game.home.score &&
      !game.away.score)
  )
}

/** The side with more points. */
function getLeader(game: GameState): 'home' | 'away' | undefined {
  const [home, away] = [game.home.score ?? 0, game.away.score ?? 0]
  return home === away ? undefined : home > away ? 'home' : 'away'
}

/**
 * Which side won a finished game: by the record's own result when it has one
 * (a shootout or a walkover has no score to go by, and an abandoned game no
 * winner), else by the score.
 */
export function getWinner(game: GameState): 'home' | 'away' | undefined {
  if (game.status !== 'final') return
  const outcome = game.result?.outcome
  if (outcome) {
    return outcome === 'home' || outcome === 'away' ? outcome : undefined
  }
  if (game.home.winner === true) return 'home'
  if (game.away.winner === true) return 'away'
  return getLeader(game)
}

/**
 * A game that started, was stopped for good and has no winner: 'final' on its
 * record, with the score it stopped at. In the card service's words.
 */
export function getNoResult(game: GameState) {
  if (game.status !== 'final' || game.result?.outcome !== 'no-result') return
  return game.sport === 'cricket' ? 'No result' : 'Abandoned'
}

const NOBODY_WON: Record<string, string> = {
  draw: 'Draw',
  void: 'Struck from the record',
}
const WON_BY: Record<string, string> = {
  penalties: ' on penalties',
  shootout: ' in a shootout',
  'super-over': ' in a super over',
  'bowl-out': ' in a bowl-out',
  dls: ' by the DLS method',
  forfeit: ' by forfeit',
}

/**
 * How a finished game was decided, when its score doesn't say who won: "Arsenal
 * won on penalties", "Match drawn". The record's own line comes first.
 * Undefined when the score says it, or the card another way (getEarlyEnd,
 * getNoResult).
 */
export function getDecision(game: GameState) {
  const {outcome, method, text} =
    (game.status === 'final' && game.result) || ({} as GameResult)
  const winner = getWinner(game)
  if (!outcome || getEarlyEnd(game) || getNoResult(game)) return
  if (winner === getLeader(game) && outcome !== 'void') return
  const line = oneLine(text, 128)
  if (line) return line
  if (!winner) return lookUp(NOBODY_WON, outcome)
  const {name, abbreviation} = game[winner]
  return `${name || abbreviation || 'Team'} won${lookUp(WON_BY, method) ?? ''}`
}
