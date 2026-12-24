import {AtUri} from '@atproto/syntax'

import {
  getDecision,
  getEarlyEnd,
  getGameNumberLabel,
  getNoResult,
  getPlaceholder,
  getSets,
  getStatusReason,
  getStatusWord,
  getUnsetStart,
  getWinner,
  hasMissedStart,
  hasStarted,
  isNewStatus,
} from './gameState'
import {isLeaderboardSnapshot} from './leaderboard'
import {
  type Attachment,
  type Competitor,
  type Game,
  GAME_COLLECTION,
  type GameView,
  LEADERBOARD_COLLECTION,
  LEGACY_ATTACHMENT_FIELD,
  type Period,
  SCOREBOARD_FIELD,
  type Snapshot,
  STANDINGS_COLLECTION,
} from './types'

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isScore(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0
}

function isCompetitor(v: unknown): v is Competitor {
  return isObject(v) && typeof v.name === 'string' && isScore(v.score)
}

function isSnapshot(v: unknown): v is Snapshot {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    isScore(v.homeScore) &&
    isScore(v.awayScore)
  )
}

/** Emoji marking which team has the ball, by sport. */
export function getPossessionEmoji(sport: string) {
  switch (sport) {
    case 'basketball':
      return '\u{1F3C0}'
    case 'football':
      return '\u{1F3C8}'
    default:
      return undefined
  }
}

/**
 * Reads the scoreboard attachment off a post record, if it has a usable one.
 * Posts carry it as an extra top-level field next to a normal link card.
 */
export function getScoreboardAttachment(
  record: unknown,
): Attachment | undefined {
  if (!isObject(record)) return
  const attachment = record[SCOREBOARD_FIELD] ?? record[LEGACY_ATTACHMENT_FIELD]
  if (!isObject(attachment) || typeof attachment.game !== 'string') return
  let collection: string
  try {
    const uri = new AtUri(attachment.game)
    if (!uri.rkey || !uri.host.startsWith('did:')) return
    collection = uri.collection
  } catch {
    return
  }
  const alt = typeof attachment.alt === 'string' ? attachment.alt : undefined
  if (collection === GAME_COLLECTION && isSnapshot(attachment.snapshot)) {
    return {
      kind: 'game',
      game: attachment.game,
      snapshot: attachment.snapshot,
      alt,
    }
  }
  if (
    (collection === LEADERBOARD_COLLECTION ||
      collection === STANDINGS_COLLECTION) &&
    isLeaderboardSnapshot(attachment.snapshot)
  ) {
    const highlight = Array.isArray(attachment.highlight)
      ? attachment.highlight.filter((h): h is string => typeof h === 'string')
      : []
    return {
      kind: 'leaderboard',
      game: attachment.game,
      snapshot: attachment.snapshot,
      highlight,
      alt,
    }
  }
}

export function isGame(v: unknown): v is Game {
  return (
    isObject(v) &&
    typeof v.status === 'string' &&
    isCompetitor(v.home) &&
    isCompetitor(v.away)
  )
}

export function isInProgress(status: string) {
  return status === 'live' || status === 'halftime' || status === 'interval'
}

/**
 * How often to poll the game record, or false to stop. Live games refresh
 * often; scheduled games check in now and then so the card flips to live
 * near kickoff; finished games stop.
 */
export function getRefreshInterval(game: Game | undefined, now = Date.now()) {
  if (!game) return false
  if (isInProgress(game.status)) return 15_000
  // Held up, or a word we don't know: not over, so keep looking. A suspended game goes on another day.
  if (isNewStatus(game.status))
    return game.status === 'suspended' ? 5 * 60_000 : 30_000
  if (game.status === 'scheduled') {
    const unset = getUnsetStart(game)
    if (unset) {
      // Its startsAt is only a placeholder: check in now and then around its day.
      const day = unset.day?.getTime() ?? NaN
      return Math.abs(day - now) < 24 * 60 * 60_000 ? 5 * 60_000 : false
    }
    const start = Date.parse(game.startsAt)
    if (Number.isNaN(start)) return false
    const untilStart = start - now
    // Within an hour of start (or past it but not yet flipped to live)
    if (untilStart < 60 * 60_000) return 30_000
    return false
  }
  return false
}

/**
 * The game as it was when the post was made: teams and colors from the live
 * record, score and clock from the post's own snapshot.
 */
export function applySnapshot(game: Game, snapshot: Snapshot): GameView {
  const {homeScoreDisplay, awayScoreDisplay} = snapshot
  return {
    ...game,
    status: snapshot.status,
    home: {
      ...game.home,
      score: snapshot.homeScore,
      scoreDisplay: homeScoreDisplay,
    },
    away: {
      ...game.away,
      score: snapshot.awayScore,
      scoreDisplay: awayScoreDisplay,
    },
    // The sets of a tennis match are the post's own, not what came later.
    stats: homeScoreDisplay && awayScoreDisplay ? game.stats : undefined,
    // Why it stands still now says nothing about that moment.
    statusReason:
      game.status === snapshot.status ? game.statusReason : undefined,
    period: snapshot.period,
    clock: snapshot.clock,
    situation: snapshot.situation,
    lastPlay: snapshot.lastPlay,
    isSnapshot: true,
  }
}

/**
 * True when the live game shows something the snapshot doesn't, so the
 * "show live score" control is worth offering.
 */
export function hasChangedSinceSnapshot(game: Game, snapshot: Snapshot) {
  return (
    game.status !== snapshot.status ||
    game.home.score !== snapshot.homeScore ||
    game.away.score !== snapshot.awayScore ||
    (game.period?.label ?? game.period?.number) !==
      (snapshot.period?.label ?? snapshot.period?.number) ||
    (game.clock ?? '') !== (snapshot.clock ?? '') ||
    // Tennis: games won inside a set
    (!!snapshot.homeScoreDisplay &&
      game.home.scoreDisplay !== snapshot.homeScoreDisplay) ||
    (!!snapshot.awayScoreDisplay &&
      game.away.scoreDisplay !== snapshot.awayScoreDisplay)
  )
}

export function teamName(team: Competitor) {
  return getPlaceholder(team) || team.name || team.abbreviation || 'Team'
}

export function teamShortName(team: Competitor) {
  return team.abbreviation || team.name || 'Team'
}

/**
 * Only https images, so a record can't point the app at local or
 * insecure URLs. A logo blob is served from the record's own PDS.
 */
export function getLogoUri(
  team: Competitor,
  repo: {did: string; pds?: string},
): string | undefined {
  const cid = team.logo?.ref?.$link
  if (cid && repo.pds) {
    return `${repo.pds.replace(/\/$/, '')}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(repo.did)}&cid=${encodeURIComponent(cid)}`
  }
  if (team.logoUrl && /^https:\/\//.test(team.logoUrl)) return team.logoUrl
}

/** Accepts only plain `#rrggbb` colors from the record. */
export function getTeamColor(team: Competitor): string | undefined {
  if (team.color && /^#[0-9a-fA-F]{6}$/.test(team.color)) return team.color
}

const ROUNDS: Record<string, string> = {
  wildcard: 'Wild Card',
  divisional: 'Divisional',
  conference: 'Conference Championship',
  superbowl: 'Super Bowl',
  'first-four': 'First Four',
  'round-of-128': 'Round of 128',
  'round-of-64': 'Round of 64',
  'round-of-32': 'Round of 32',
  'round-of-16': 'Round of 16',
  'third-place': 'Third place',
  qualifying: 'Qualifying',
  group: 'Group stage',
}
/** Rounds that only a tennis card names; other sports' cards never have. */
const TENNIS_ROUNDS: Record<string, string> = {
  quarterfinal: 'Quarterfinal',
  semifinal: 'Semifinal',
  final: 'Final',
}

export function getRoundLabel(game: Game) {
  const round =
    game.round &&
    (ROUNDS[game.round] ??
      (game.sport === 'tennis' ? TENNIS_ROUNDS[game.round] : undefined))
  if (!round) return
  return game.round === 'conference' && game.conference
    ? `${game.conference} Championship`
    : round
}

/** A tennis match is known by its tournament: "Wimbledon 2026". */
function getTournament(game: Game) {
  return game.sport === 'tennis' && typeof game.title === 'string'
    ? game.title
    : undefined
}

/** The card's top line: "NFL", "MLB · Game 2", "ATP · Wimbledon 2026 · Final". */
export function getHeading(game: Game) {
  return [
    game.league,
    getTournament(game),
    getRoundLabel(game),
    getGameNumberLabel(game),
  ]
    .filter(Boolean)
    .join(' \u00b7 ')
}

/** Whether the card shows scores: not before a start, nor for a walkover. */
export function showsScore(game: Game) {
  if (isNewStatus(game.status) || getUnsetStart(game)) return hasStarted(game)
  return game.status !== 'scheduled' && getEarlyEnd(game) !== 'walkover'
}

/** Tennis, while the source gives the points: "Tiebreak 4-2, Zverev serving". */
function getTennisLabel(game: Game) {
  const s = game.situation
  if (!s || game.sport !== 'tennis') return
  const server =
    s.server === 'home'
      ? game.home
      : s.server === 'away'
        ? game.away
        : undefined
  const points =
    typeof s.homePoints === 'string' && typeof s.awayPoints === 'string'
      ? `${s.homePoints}-${s.awayPoints}`
      : ''
  return (
    [
      [s.tiebreak === true && 'Tiebreak', points].filter(Boolean).join(' '),
      server && `${teamName(server)} serving`,
    ]
      .filter(Boolean)
      .join(', ') || undefined
  )
}

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** Short down-and-distance or count line, e.g. "3rd & 7 at PIT 42". */
export function getSituationLabel(game: Game) {
  const s = game.situation
  if (!s || !isInProgress(game.status)) return
  if (game.sport === 'tennis') return getTennisLabel(game)
  if (s.down != null) {
    const dist = s.distance === 0 ? 'Goal' : (s.distance ?? '')
    return [`${ordinal(s.down)} & ${dist}`, s.yardLine && `at ${s.yardLine}`]
      .filter(Boolean)
      .join(' ')
  }
  if (s.outs != null || s.balls != null) {
    const bases = [s.onFirst && '1st', s.onSecond && '2nd', s.onThird && '3rd']
      .filter(Boolean)
      .join(' & ')
    return [
      s.balls != null && `${s.balls}-${s.strikes ?? 0}`,
      s.outs != null && `${s.outs} out${s.outs === 1 ? '' : 's'}`,
      bases && `on ${bases}`,
    ]
      .filter(Boolean)
      .join(', ')
  }
  // NBA: "DEN 5 TO, 4 fouls · IND 4 TO, 5 fouls · DEN bonus"
  if (s.homeTimeouts != null || s.awayTimeouts != null || s.homeFouls != null) {
    const team = (t: Competitor, to?: number, f?: number) =>
      [
        to != null && `${teamShortName(t)} ${to} TO`,
        f != null && `${f} foul${f === 1 ? '' : 's'}`,
      ]
        .filter(Boolean)
        .join(', ')
    const bonusTeam =
      s.bonus === 'home'
        ? game.home
        : s.bonus === 'away'
          ? game.away
          : undefined
    return [
      team(game.away, s.awayTimeouts, s.awayFouls),
      team(game.home, s.homeTimeouts, s.homeFouls),
      s.bonus === 'both'
        ? 'both in bonus'
        : bonusTeam && `${teamShortName(bonusTeam)} bonus`,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const side = (v?: string) =>
    v === 'home' ? game.home : v === 'away' ? game.away : undefined
  const pp = side(s.powerPlay)
  const en = s.emptyNet === 'both' ? 'Both nets empty' : side(s.emptyNet)
  if (
    s.homeSinBin ||
    s.awaySinBin ||
    s.homeRedCards ||
    s.awayRedCards ||
    s.stoppageTime
  ) {
    const reds = (t: Competitor, n?: number) =>
      n ? `${teamShortName(t)} ${'\u{1F7E5}'.repeat(Math.min(n, 3))}` : ''
    const bin = (t: Competitor, n?: number) =>
      n ? `${teamShortName(t)} ${n} in sin bin` : ''
    return [
      s.stoppageTime && `+${s.stoppageTime.replace(/^\+/, '')}`,
      bin(game.home, s.homeSinBin),
      bin(game.away, s.awaySinBin),
      reds(game.home, s.homeRedCards),
      reds(game.away, s.awayRedCards),
    ]
      .filter(Boolean)
      .join(', ')
  }
  if (pp || en) {
    return [
      pp && `Power play ${teamShortName(pp)}`,
      typeof en === 'string' ? en : en && `${teamShortName(en)} empty net`,
    ]
      .filter(Boolean)
      .join(', ')
  }
}

function periodName(p?: {label?: string; number?: number}): string {
  if (!p) return ''
  const label = p.label || ''
  const end = /^End (.+)$/.exec(label)
  if (end) return `end of the ${periodName({label: end[1]})}`
  const qh = /^([QH])(\d)$/.exec(label)
  if (qh) return `${ordinal(+qh[2])} ${qh[1] === 'Q' ? 'quarter' : 'half'}`
  const ot = /^(\d*)OT$/.exec(label)
  if (ot) return ot[1] ? `${ordinal(+ot[1])} overtime` : 'overtime'
  return label || (p.number ? `period ${p.number}` : '')
}

export function formatDay(d: Date | undefined) {
  return d?.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function formatGameDate(startsAt: string) {
  const d = new Date(startsAt)
  if (Number.isNaN(d.getTime())) return
  return formatDay(d)
}

export function formatKickoff(startsAt: string) {
  const d = new Date(startsAt)
  if (Number.isNaN(d.getTime())) return
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * Complete text description of the card, for screen readers. Mirrors the alt
 * text the card service writes for its images.
 */
export function getAltText(game: GameView) {
  const {away: a, home: h} = game
  const team = (t: Competitor) =>
    `${t.rank ? `#${t.rank} ` : ''}${teamName(t)}${t.record ? ` (${t.record})` : ''}`
  const score = () => {
    if (a.score === h.score) return `Tied ${a.score} to ${h.score}`
    const [lead, trail] = h.score > a.score ? [h, a] : [a, h]
    return `${teamName(lead)} ${lead.score}, ${teamName(trail)} ${trail.score}`
  }
  const out = ['Scoreboard.']
  const round = getRoundLabel(game)
  const tennis = game.sport === 'tennis'
  const head = [
    game.league,
    tennis ? getTournament(game) : game.season,
    round,
    getGameNumberLabel(game),
  ]
    .filter(Boolean)
    .join(', ')
  if (head) out.push(`${head}.`)
  // In tennis the sides are only the first and the second one listed.
  out.push(
    tennis ? `${team(h)} against ${team(a)}.` : `${team(a)} at ${team(h)}.`,
  )
  const reason = getStatusReason(game)
  const unset = getUnsetStart(game)
  const unsetText = unset?.day
    ? `On ${unset.day.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })}, the time isn\u2019t set.`
    : `The ${game.status === 'scheduled' ? '' : 'new '}date isn\u2019t set.`
  switch (game.status) {
    case 'scheduled': {
      if (unset) {
        out.push(unsetText)
        break
      }
      const d = new Date(game.startsAt)
      out.push(
        Number.isNaN(d.getTime())
          ? 'Scheduled.'
          : `Starts ${d.toLocaleString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              timeZoneName: 'short',
            })}.`,
      )
      break
    }
    case 'postponed':
      out.push(reason ? `Postponed, ${reason}.` : 'Postponed.')
      if (unset) out.push(unsetText)
      break
    case 'canceled':
      out.push(reason ? `Canceled, ${reason}.` : 'Canceled.')
      break
    case 'halftime':
      out.push(`Halftime. ${score()}.`)
      break
    case 'final': {
      if (getNoResult(game)) {
        out.push(
          `Abandoned${reason ? ` (${reason})` : ''}, no result.`,
          tennis ? `${getTennisScore(game)}.` : `${score()} when it stopped.`,
        )
        break
      }
      if (tennis) {
        out.push(...getTennisResult(game))
        break
      }
      out.push(
        `Final${/OT/i.test(game.period?.label || '') ? ' in overtime' : ''}. ${score()}.`,
      )
      const decision = getDecision(game)
      if (decision) out.push(`${decision}.`)
      break
    }
    default: {
      const stopped = isNewStatus(game.status)
      const word = stopped ? getStatusWord(game) : 'Live'
      const later =
        game.status === 'suspended' && hasStarted(game)
          ? ', to be finished another day'
          : ''
      out.push(`${[word, reason].filter(Boolean).join(', ')}${later}.`)
      if (stopped && !hasStarted(game)) {
        const at = hasMissedStart(game) && formatKickoff(game.startsAt)
        out.push(`Not started yet${at ? `, was set for ${at}` : ''}.`)
        if (unset) out.push(unsetText)
        break
      }
      out.push(`${tennis ? getTennisScore(game) : score()}.`)
      const pn = periodName(game.period)
      const when = [
        pn && pn[0].toUpperCase() + pn.slice(1),
        // Rugby's clock counts up ("54'"): "minute 54", not "54' left".
        game.clock &&
          (/^\d+'/.test(game.clock)
            ? `minute ${parseInt(game.clock, 10)}`
            : `${game.clock} left`),
      ]
        .filter(Boolean)
        .join(', ')
      if (when) out.push(`${when}.`)
      const points = getTennisLabel(game)
      if (points) out.push(`${points}.`)
      const s = game.situation || {}
      if (s.down != null) {
        const side =
          s.possession === 'home'
            ? game.home
            : s.possession === 'away'
              ? game.away
              : undefined
        const pos = side ? `${teamName(side)} ball, ` : ''
        out.push(
          `${pos}${ordinal(s.down)} and ${s.distance === 0 ? 'goal' : (s.distance ?? '')}${s.yardLine ? ` at the ${s.yardLine}` : ''}.`,
        )
      } else if (s.outs != null || s.balls != null) {
        const bases = [
          s.onFirst && 'first',
          s.onSecond && 'second',
          s.onThird && 'third',
        ].filter(Boolean)
        out.push(
          [
            s.outs != null && `${s.outs} out${s.outs === 1 ? '' : 's'}`,
            bases.length
              ? `runner${bases.length > 1 ? 's' : ''} on ${bases.join(' and ')}`
              : 'bases empty',
            s.balls != null && `count ${s.balls}-${s.strikes ?? 0}`,
          ]
            .filter(Boolean)
            .join(', ') + '.',
        )
      }
      const pick = (v?: string) =>
        v === 'home' ? game.home : v === 'away' ? game.away : undefined
      const pp = pick(s.powerPlay)
      if (pp) out.push(`${teamName(pp)} on the power play.`)
      const en = pick(s.emptyNet)
      if (en) out.push(`${teamName(en)} have pulled their goalie.`)
      for (const [t, n] of [
        [game.home, s.homeSinBin],
        [game.away, s.awaySinBin],
      ] as const) {
        if (n)
          out.push(
            `${teamName(t)} ${n === 1 ? 'have a player' : `have ${n} players`} in the sin bin.`,
          )
      }
      if (s.homeRedCards || s.awayRedCards) {
        out.push(
          `Red cards: ${teamName(game.home)} ${s.homeRedCards ?? 0}, ${teamName(game.away)} ${s.awayRedCards ?? 0}.`,
        )
      }
      if (s.stoppageTime)
        out.push(`${s.stoppageTime} minutes of stoppage time.`)
      if (s.homeTimeouts != null || s.awayTimeouts != null) {
        const tl = (t: Competitor, n: number) =>
          `${teamName(t)} ${n} timeout${n === 1 ? '' : 's'} left`
        out.push(
          [
            s.awayTimeouts != null && tl(game.away, s.awayTimeouts),
            s.homeTimeouts != null && tl(game.home, s.homeTimeouts),
          ]
            .filter(Boolean)
            .join(', ') + '.',
        )
      }
      if (s.homeFouls != null && s.awayFouls != null)
        out.push(
          `Team fouls this period: ${teamName(game.away)} ${s.awayFouls}, ${teamName(game.home)} ${s.homeFouls}.`,
        )
      if (s.bonus === 'both') out.push('Both teams in the bonus.')
      else if (s.bonus === 'home' || s.bonus === 'away')
        out.push(
          `${teamName(s.bonus === 'home' ? game.home : game.away)} in the bonus.`,
        )
      if (isRedZone(game)) out.push('In the red zone.')
      const lp = getLastPlay(game)
      if (lp) out.push(`Last play: ${lp.replace(/[.\s]+$/, '')}.`)
    }
  }
  if (game.venue) out.push(`${game.venue}.`)
  out.push(game.isSnapshot ? 'Score when posted.' : 'Live score.')
  return out.join(' ')
}

/** "6-7 (7-9), 7-6 (7-2), 6-3, 6-4": each set, `first` side first. */
function getSetList(game: Game, first: 'home' | 'away' = 'home') {
  const pair = (h: number, a: number) =>
    first === 'home' ? `${h}-${a}` : `${a}-${h}`
  return getSets(game)
    .map(s =>
      s.decider
        ? `${pair(s.home, s.away)} in a match tiebreak`
        : s.homeTiebreak != null && s.awayTiebreak != null
          ? `${pair(s.home, s.away)} (${pair(s.homeTiebreak, s.awayTiebreak)})`
          : pair(s.home, s.away),
    )
    .join(', ')
}

function getTennisScore(game: Game) {
  const {home: h, away: a} = game
  const sets = getSetList(game)
  return `Sets: ${teamName(h)} ${h.score}, ${teamName(a)} ${a.score}${sets ? `. By set, ${teamName(h)} first: ${sets}` : ''}`
}

function getTennisResult(game: Game) {
  const side = getWinner(game)
  if (!side) return [`Final. ${getTennisScore(game)}.`]
  const won = teamName(game[side])
  const lost = teamName(game[side === 'home' ? 'away' : 'home'])
  const early = getEarlyEnd(game)
  if (early === 'walkover') return [`Walkover, won by ${won}.`]
  const sets = getSetList(game, side)
  return [
    `Final. ${won} beat ${lost}${sets ? ` ${sets}` : ''}.`,
    ...(early
      ? [`${lost} ${early === 'retired' ? 'retired' : 'defaulted'}.`]
      : []),
  ]
}

/** The last play while the game is live, or undefined. Records are unchecked JSON. */
export function getLastPlay(game: Game) {
  if (game.status !== 'live' || typeof game.lastPlay !== 'string') return
  return game.lastPlay.replace(/\s+/g, ' ').trim() || undefined
}

/** True while live and ESPN says the team with the ball is inside the 20. */
export function isRedZone(game: Game) {
  return game.status === 'live' && game.situation?.isRedZone === true
}

export function getPeriodLabel(period?: Period) {
  return period?.label || (period?.number ? `P${period.number}` : undefined)
}
