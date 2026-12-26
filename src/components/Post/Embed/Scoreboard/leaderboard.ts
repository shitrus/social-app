import {
  getStatusWord,
  getWaitInterval,
  isNewStatus,
  saysStart,
} from './gameState'
import {
  type Entrant,
  type Leaderboard,
  type LeaderboardSnapshot,
  type LeaderboardView,
  type NextSession,
  type Phase,
  type Progress,
  type Standings,
} from './types'

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isEntrant(v: unknown): v is Entrant {
  return isObject(v) && typeof v.name === 'string'
}

export function isLeaderboard(v: unknown): v is Leaderboard {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    typeof v.name === 'string' &&
    Array.isArray(v.standings) &&
    v.standings.every(isEntrant)
  )
}

/** Season standings record, drawn on the leaderboard card. */
export function isStandings(v: unknown): v is Standings {
  return (
    isObject(v) &&
    typeof v.name === 'string' &&
    Array.isArray(v.standings) &&
    v.standings.every(isEntrant)
  )
}

/** Standings shown as a leaderboard with a 'standings' status. */
export function standingsToLeaderboard(s: Standings): Leaderboard {
  return {
    sport: s.sport,
    league: s.league,
    name: s.season ? `${s.season} ${s.name}` : s.name,
    season: s.season,
    startsAt: s.updatedAt,
    status: 'standings',
    standings: s.standings,
    afterEvent: s.afterEvent,
    next: s.next,
    updatedAt: s.updatedAt,
  }
}

/** The bot writes a table only when somebody asks for it: one this old isn't current. */
const TABLE_MAX_AGE = 7 * 24 * 60 * 60_000

/** The day a table is from, when it is too old to be called current. */
export function getTableDate(board: Leaderboard, now = Date.now()) {
  const at = Date.parse(board.updatedAt)
  return board.status === 'standings' && now - at > TABLE_MAX_AGE
    ? new Date(at)
    : undefined
}

/** "Nov 6", with the year when it isn't this one. */
export function formatTableDate(
  d: Date,
  month: 'short' | 'long' = 'short',
  now = Date.now(),
) {
  const isThisYear = d.getFullYear() === new Date(now).getFullYear()
  return d.toLocaleDateString(month === 'long' ? 'en-US' : undefined, {
    month,
    day: 'numeric',
    year: isThisYear ? undefined : 'numeric',
  })
}

/** The next session that changes a table, while that is still to come. */
export function getNext(
  board: Leaderboard,
  now = Date.now(),
): NextSession | undefined {
  const {next} = board
  const isToCome = next?.startsAt
    ? Date.parse(next.startsAt) > now
    : !getTableDate(board, now)
  return isToCome ? next : undefined
}

/** "Sao Paulo GP FP1, Fri, Nov 6, 10:30 AM" */
export function formatNext(next: {name: string; startsAt?: string}) {
  const d = next.startsAt ? new Date(next.startsAt) : undefined
  const when =
    d && !Number.isNaN(d.getTime())
      ? d.toLocaleString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : undefined
  return [next.name, when].filter(Boolean).join(' \u00b7 ')
}

export function isLeaderboardSnapshot(v: unknown): v is LeaderboardSnapshot {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    Array.isArray(v.standings) &&
    v.standings.every(isEntrant)
  )
}

/** delayed, interval, or a word we don't know: shown as it is, never taken for the end. */
export function isUnknownWord(status: string) {
  return isNewStatus(status) && status !== 'suspended' && status !== 'standings'
}

export function isLeaderboardLive(status: string) {
  return status === 'live' || status === 'suspended'
}

/** What the words around a board may say, as getPhase for a game. */
export function getBoardPhase(board: Leaderboard): Phase {
  const {status, progress} = board
  if (status === 'live') return 'live'
  if (status === 'final') return 'final'
  if (status === 'scheduled') return 'waiting'
  if (status !== 'postponed' && status !== 'canceled') return 'held'
  // A golf record is in round 1 and everybody even before the first tee time.
  const hasBegun =
    !!progress?.lap ||
    (progress?.round ?? 0) > 1 ||
    (board.sport === 'golf' &&
      board.standings.some(
        e => !!e.thru || !!e.today || !!e.toPar || !!e.rounds?.length,
      ))
  if (hasBegun) return 'stopped'
  return status === 'canceled' ? 'canceled' : 'postponed'
}

/** Live events refresh every 30s; events about to start check every minute. */
export function getLeaderboardRefreshInterval(
  board: Leaderboard | undefined,
  now = Date.now(),
) {
  if (!board) return false
  if (isLeaderboardLive(board.status)) return 30_000
  if (isUnknownWord(board.status)) return 60_000
  if (board.status === 'scheduled')
    return getWaitInterval(board.startsAt, 60_000, now)
  return false
}

export function applyLeaderboardSnapshot(
  board: Leaderboard,
  snapshot: LeaderboardSnapshot,
  words?: string,
): LeaderboardView {
  return {
    ...board,
    // Moved since the post, or nobody knows: no start rather than today's.
    startsAt:
      snapshot.status !== 'scheduled' || saysStart(words, board.startsAt)
        ? board.startsAt
        : '',
    status: snapshot.status,
    standings: snapshot.standings,
    // The session is the record's own, everything else in it is of today.
    progress: {session: board.progress?.session, ...snapshot.progress},
    // These two lines are about the newest table, not about this one.
    afterEvent: undefined,
    next: undefined,
    isSnapshot: true,
  }
}

function sameEntrant(a?: Entrant, b?: Entrant, isTable = false) {
  return (
    // A team whose name is only written in another way keeps its short code.
    (a?.name === b?.name ||
      (isTable && !!a?.shortName && a.shortName === b?.shortName)) &&
    (a?.score ?? a?.toPar) === (b?.score ?? b?.toPar) &&
    (a?.thru ?? a?.laps) === (b?.thru ?? b?.laps)
  )
}

/** True when the top of the live board differs from the posted copy. */
export function hasLeaderboardChanged(
  board: Leaderboard,
  snapshot: LeaderboardSnapshot,
) {
  if (board.status !== snapshot.status) return true
  const where = (p?: Progress) =>
    getProgressLabel(p && {...p, session: undefined})
  if (where(board.progress) !== where(snapshot.progress)) return true
  const isTable = board.status === 'standings'
  for (let i = 0; i < 3; i++) {
    if (!sameEntrant(board.standings[i], snapshot.standings[i], isTable))
      return true
  }
  return false
}

export function isHighlighted(entrant: Entrant, highlight: string[]) {
  const name = entrant.name.toLowerCase()
  return highlight.some(h => h.toLowerCase() === name)
}

/**
 * The highlighted names as a table has them now. A post keeps the names of its
 * day ("Freiburg"); where the table says "SC Freiburg" today, the short code is
 * the same in both.
 */
export function matchHighlight(
  board: Leaderboard,
  highlight: string[],
  posted: Entrant[],
) {
  // Only a table's short codes stand for one team: two golfers can share "C. Smith".
  if (board.status !== 'standings') return highlight
  return highlight.map(name => {
    if (board.standings.some(e => isHighlighted(e, [name]))) return name
    const code = posted.find(e => isHighlighted(e, [name]))?.shortName
    const same = code ? board.standings.filter(e => e.shortName === code) : []
    return same.length === 1 ? same[0].name : name
  })
}

export type Row = {
  entrant: Entrant
  /** Place as shown in the row. */
  position: string
  /** A driver listed under their constructor, drawn indented. */
  member: boolean
}

function toRow(standings: Entrant[], e: Entrant): Row {
  return {
    entrant: e,
    position: getPositionLabel(e, Math.max(standings.indexOf(e), 0)),
    member: false,
  }
}

/**
 * The three rows the card has room for: the top three, or the top two plus
 * the first highlighted entrant when they are further down. A highlighted
 * constructor with members fills the card with itself and two drivers.
 */
export function pickRows(standings: Entrant[], highlight: string[]): Row[] {
  const pinned = highlight.length
    ? standings.find(e => isHighlighted(e, highlight))
    : undefined
  if (pinned?.members?.length) {
    return [
      toRow(standings, pinned),
      ...pinned.members.slice(0, 2).map(m => ({
        entrant: m,
        position: m.positionLabel ?? (m.position ? String(m.position) : ''),
        member: true,
      })),
    ]
  }
  const top = standings.slice(0, 3)
  if (pinned && !top.includes(pinned)) {
    return [...standings.slice(0, 2), pinned].map(e => toRow(standings, e))
  }
  return top.map(e => toRow(standings, e))
}

/** Room for the widest place on the card, on one line: "18", "T12", "T105". */
export function getPlaceWidth(rows: Row[]) {
  return Math.max(26, ...rows.map(r => 8 + 8 * r.position.length))
}

export function formatToPar(n: number) {
  if (n === 0) return 'E'
  return n > 0 ? `+${n}` : `${n}`
}

/**
 * A soccer table has the games as its score ("P14 W10 D1 L3") and the points
 * at the end of its detail ("GD +16 · 31 pts"), but it is the points that count.
 */
function isSoccerRow(e: Entrant) {
  return e.points != null && /^P\d+ W\d/.test(e.score ?? '')
}

/** Main figure for a row: golf to-par, a race gap, or points. */
export function getEntrantScore(e: Entrant) {
  if (isSoccerRow(e)) return `${e.points} pts`
  return e.score ?? (e.toPar != null ? formatToPar(e.toPar) : undefined)
}

/** Secondary figure for a row, e.g. "Thru 14" or "72 laps". */
export function getEntrantDetail(e: Entrant) {
  if (isSoccerRow(e)) {
    const difference = e.detail?.replace(/( \u00b7 )?\d+ pts$/, '')
    return [e.score, difference].filter(Boolean).join(' \u00b7 ')
  }
  if (e.detail) return e.detail
  if (e.thru) return e.thru === 'F' ? 'F' : `Thru ${e.thru}`
  if (e.laps != null) return `${e.laps} laps`
}

export function getPositionLabel(e: Entrant, index: number) {
  return e.positionLabel ?? String(e.position ?? index + 1)
}

const FLAGS: Record<string, string> = {
  green: 'Green flag',
  yellow: 'Yellow flag',
  red: 'Red flag',
  checkered: 'Checkered flag',
  white: 'White flag',
  safetyCar: 'Safety car',
  virtualSafetyCar: 'Virtual safety car',
}

const SESSIONS: Record<string, string> = {
  practice: 'Practice',
  qualifying: 'Qualifying',
  sprint: 'Sprint',
  race: 'Race',
}

/** Which session of a race weekend it is, "Practice 2" by its record's key. */
export function getSession(p?: Progress, rkey?: string) {
  const practice = /-fp(\d)$/.exec(rkey ?? '')
  if (practice) return `Practice ${practice[1]}`
  return p?.session ? SESSIONS[p.session] : undefined
}

/** A race that hasn't begun lists its drivers as they will start. */
export function isStartingGrid(board: Leaderboard) {
  const session = board.progress?.session ?? 'race'
  return (
    board.sport === 'motorsport' &&
    board.status === 'scheduled' &&
    board.standings.length > 0 &&
    (session === 'race' || session === 'sprint')
  )
}

export function getProgressLabel(p?: Progress, rkey?: string) {
  if (!p) return getSession(p, rkey)
  const parts: (string | undefined)[] = []
  if (p.round != null) {
    parts.push(p.playoff ? 'Playoff' : `Round ${p.round}`)
    if (p.cutLine) parts.push(`Cut ${p.cutLine}`)
  }
  parts.push(getSession(p, rkey))
  if (p.stage != null) parts.push(`Stage ${p.stage}`)
  if (p.lap != null) {
    parts.push(p.totalLaps ? `Lap ${p.lap}/${p.totalLaps}` : `Lap ${p.lap}`)
  }
  if (p.flag && FLAGS[p.flag]) parts.push(FLAGS[p.flag])
  if (typeof p.cautions === 'number' && p.cautions >= 0) {
    parts.push(`${p.cautions} caution${p.cautions === 1 ? '' : 's'}`)
  }
  return parts.filter(Boolean).join(' · ') || undefined
}

const FLAG_PILLS: Record<string, {label: string; bg: string; fg: string}> = {
  green: {label: 'GREEN', bg: '#16a34a', fg: '#ffffff'},
  yellow: {label: 'CAUTION', bg: '#facc15', fg: '#111827'},
  red: {label: 'RED FLAG', bg: '#b91c1c', fg: '#ffffff'},
  white: {label: 'WHITE FLAG', bg: '#f8fafc', fg: '#111827'},
  safetyCar: {label: 'SAFETY CAR', bg: '#facc15', fg: '#111827'},
  virtualSafetyCar: {label: 'VSC', bg: '#facc15', fg: '#111827'},
}

/** The track flag as a pill while a race is live (not on a snapshot). */
export function getFlagPill(board: LeaderboardView) {
  if (board.isSnapshot || board.status !== 'live') return undefined
  const f = board.progress?.flag
  return typeof f === 'string' ? FLAG_PILLS[f] : undefined
}

/** A racing entrant's race-control note, when the record has one. */
export function getEntrantNote(e: Entrant) {
  return typeof e.note === 'string' && e.note.trim() ? e.note.trim() : undefined
}

/** Complete text description of a leaderboard card, for screen readers. */
export function getLeaderboardAltText(
  board: LeaderboardView,
  highlight: string[] = [],
) {
  const out = ['Leaderboard.']
  out.push(
    `${[board.league, board.season, board.name].filter(Boolean).join(', ')}.`,
  )
  const status =
    board.status === 'standings'
      ? board.afterEvent
        ? `Standings after ${board.afterEvent}`
        : 'Season standings'
      : board.status === 'final'
        ? 'Final'
        : board.status === 'scheduled'
          ? 'Not started'
          : board.status === 'suspended'
            ? 'Suspended'
            : board.status === 'postponed'
              ? 'Postponed'
              : board.status === 'canceled'
                ? 'Canceled'
                : isUnknownWord(board.status)
                  ? getStatusWord(board)
                  : // What a post kept isn't live any more.
                    !board.isSnapshot && 'Live'
  const progress = getProgressLabel(board.progress, board.rkey)
  const state = [status, progress].filter(Boolean).join(', ')
  if (state) out.push(`${state}.`)
  if (isStartingGrid(board)) out.push('Starting grid.')
  const rows = pickRows(board.standings, highlight)
  rows.forEach(({entrant: e, position, member}) => {
    const bits = [
      member
        ? `Driver ${e.name}${position ? `, P${position}` : ''}`
        : `${position}: ${e.name}`,
      e.team,
      getEntrantScore(e),
      getEntrantDetail(e),
      getEntrantNote(e),
    ].filter(Boolean)
    out.push(`${bits.join(', ')}.`)
  })
  if (board.venue) out.push(`${board.venue}.`)
  const tableDate = getTableDate(board)
  const phase = getBoardPhase(board)
  if (board.isSnapshot) {
    out.push(
      phase === 'waiting'
        ? 'Not started when posted.'
        : 'Standings when posted.',
    )
  } else if (tableDate) {
    out.push(`Standings on ${formatTableDate(tableDate, 'long')}.`)
  } else if (board.status === 'standings') {
    out.push('Current standings.')
  } else if (phase === 'live') {
    out.push('Live standings.')
  } else if (phase === 'final') {
    out.push('Final results.')
  } else if (phase === 'held') {
    out.push('Standings so far.')
  }
  const next = getNext(board)
  if (next) out.push(`Next update: ${formatNext(next)}.`)
  return out.join(' ')
}
