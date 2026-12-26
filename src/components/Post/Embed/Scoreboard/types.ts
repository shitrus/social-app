/*
 * Hand-written types for the com.professorbutts.sports.* records. These
 * lexicons are not part of `#/lexicons`, so records arrive as unknown JSON and
 * are checked by the guards in `./utils`.
 *
 * Lexicons: com.professorbutts.sports.game, com.professorbutts.sports.defs,
 * com.professorbutts.sports.scoreboard (formerly .attachment)
 */

import {type GameResult} from './gameState'

export const GAME_COLLECTION = 'com.professorbutts.sports.game'
export const LEADERBOARD_COLLECTION = 'com.professorbutts.sports.leaderboard'
export const STANDINGS_COLLECTION = 'com.professorbutts.sports.standings'
/** Post field that carries the scoreboard. */
export const SCOREBOARD_FIELD = 'com.professorbutts.sports.scoreboard'
/** Older name for the same field, still on posts made before the rename. */
export const LEGACY_ATTACHMENT_FIELD = 'com.professorbutts.sports.attachment'

export type GameStatus =
  | 'scheduled'
  | 'live'
  | 'halftime'
  | 'final'
  | 'postponed'
  | 'canceled'
  /** Held up, back the same day; stopped until another day; a planned stop. */
  | 'delayed'
  | 'suspended'
  | 'interval'
  | (string & {})

/**
 * What the words around a score may say. Only a game that is on is live, and
 * only one that is over and was decided has a final score.
 */
export type Phase =
  | 'waiting'
  | 'live'
  | 'held'
  | 'final'
  | 'stopped'
  /** Called off without a score. Its record can't tell whether play had begun. */
  | 'postponed'
  | 'canceled'
  /** Over without a score: a walkover. */
  | 'off'

export type Period = {
  number: number
  /** Display label, e.g. 'Q3', '2nd Half', 'OT'. */
  label?: string
}

export type FootballSituation = {
  possession?: 'home' | 'away' | (string & {})
  down?: number
  distance?: number
  yardLine?: string
  /** Possession team is inside the opponent's 20 (ESPN's flag). */
  isRedZone?: boolean
}

export type BaseballSituation = {
  balls?: number
  strikes?: number
  outs?: number
  onFirst?: boolean
  onSecond?: boolean
  onThird?: boolean
}

export type BasketballSituation = {
  possession?: 'home' | 'away' | (string & {})
  homeTimeouts?: number
  awayTimeouts?: number
  homeFouls?: number
  awayFouls?: number
  bonus?: 'home' | 'away' | 'both' | (string & {})
}

export type HockeySituation = {
  powerPlay?: 'home' | 'away' | (string & {})
  homeSkaters?: number
  awaySkaters?: number
  emptyNet?: 'home' | 'away' | 'both' | (string & {})
}

/** Rugby union: players in the sin bin now, and players sent off. */
export type RugbySituation = {
  homeSinBin?: number
  awaySinBin?: number
  homeRedCards?: number
  awayRedCards?: number
}

export type SoccerSituation = {
  /** Announced added time, e.g. '3'. */
  stoppageTime?: string
  homeRedCards?: number
  awayRedCards?: number
}

/** Points are as called: '0', '15', '30', '40', 'AD', or the count in a tiebreak. */
export type TennisSituation = {
  server?: 'home' | 'away' | (string & {})
  homePoints?: string
  awayPoints?: string
  tiebreak?: boolean
}

/**
 * A union member of com.professorbutts.sports.defs#situation. Older records
 * have no `$type` and mix football and baseball fields, so every field is
 * optional and readers look at the fields themselves.
 */
export type Situation = {$type?: string} & FootballSituation &
  BaseballSituation &
  Omit<BasketballSituation, 'possession'> &
  HockeySituation &
  SoccerSituation &
  RugbySituation &
  TennisSituation

export type BlobRef = {
  ref?: {$link?: string}
  mimeType?: string
}

export type Competitor = {
  name: string
  abbreviation?: string
  score: number
  record?: string
  color?: string
  secondaryColor?: string
  rank?: number
  logo?: BlobRef
  logoUrl?: string
  profile?: string
  /** com.professorbutts.sports.team record */
  teamRef?: string
  /** What will fill this side, while it isn't known: 'Winner of Orange Bowl'. */
  placeholder?: string
  /** The score as the sport writes it; in tennis the games of each set, '6 7 6'. */
  scoreDisplay?: string
  winner?: boolean
}

export type Game = {
  sport: string
  league: string
  season?: string
  venue?: string
  startsAt: string
  status: GameStatus
  home: Competitor
  away: Competitor
  period?: Period
  clock?: string
  situation?: Situation
  updatedAt: string
  round?: string
  conference?: string
  /** ESPN's last play, one line, while live. */
  lastPlay?: string
  /** Event name, e.g. 'Wimbledon 2026'. */
  title?: string
  /** True while the start time isn't set: startsAt is then a placeholder. */
  startTimeTbd?: boolean
  /** Day at the venue, YYYY-MM-DD. Left out when it isn't known. */
  startDay?: string
  /** 2 for the second game of a doubleheader. */
  gameNumber?: number
  /** Why it was postponed, delayed or suspended, e.g. 'Rain'. */
  statusReason?: string
  /** When play is expected to begin or go on, while it is held up. */
  resumesAt?: string
  /** Who won and how, on finished games. */
  result?: GameResult
  /** Stats blocks (a union). Read here: the line score of a tennis match. */
  stats?: unknown
}

export type Snapshot = {
  capturedAt: string
  status: GameStatus
  homeScore: number
  awayScore: number
  period?: Period
  clock?: string
  situation?: Situation
  lastPlay?: string
  /** competitor.scoreDisplay at that moment. */
  homeScoreDisplay?: string
  awayScoreDisplay?: string
}

/** Post field pointing at a two-sided game. */
export type GameAttachment = {
  kind: 'game'
  /** at:// URI of the game record. Always resolves to the latest state. */
  game: string
  snapshot: Snapshot
  /** Full description of the scoreboard at the snapshot moment. */
  alt?: string
}

/** Post field pointing at a leaderboard event (golf, motorsport). */
export type LeaderboardAttachment = {
  kind: 'leaderboard'
  /** at:// URI of the leaderboard record. */
  game: string
  snapshot: LeaderboardSnapshot
  /** Entrant names the post is about. */
  highlight: string[]
  alt?: string
}

export type Attachment = GameAttachment | LeaderboardAttachment

export type Entrant = {
  name: string
  position?: number
  positionLabel?: string
  shortName?: string
  team?: string
  number?: string
  country?: string
  color?: string
  score?: string
  toPar?: number
  today?: string
  thru?: string
  laps?: number
  lapsLed?: number
  detail?: string
  rounds?: number[]
  state?: string
  profile?: string
  photoUrl?: string
  points?: number
  /** Standings: drivers in a constructor or team. */
  members?: Entrant[]
  /** Racing: short race-control note, e.g. "Speeding penalty, lap 198", "Out, lap 222". */
  note?: string
}

/** A union member of com.professorbutts.sports.defs#progress. */
export type Progress = {
  $type?: string
  /** Golf */
  round?: number
  totalRounds?: number
  cutLine?: string
  playoff?: boolean
  /** Motorsport */
  lap?: number
  totalLaps?: number
  stage?: number
  session?: string
  flag?: string
  /** Racing: cautions so far (NASCAR). */
  cautions?: number
}

export type Leaderboard = {
  /** Its record's key, which alone says which practice it is: 'f1-600057448-fp2'. */
  rkey?: string
  sport: string
  league: string
  name: string
  season?: string
  venue?: string
  startsAt: string
  endsAt?: string
  status: GameStatus | 'suspended' | 'standings'
  progress?: Progress
  standings: Entrant[]
  /** Standings: last event counted. */
  afterEvent?: string
  /** Standings: the next session that will change them. */
  next?: NextSession
  updatedAt: string
}

export type NextSession = {
  name: string
  startsAt?: string
}

export type Standings = {
  sport: string
  league: string
  name: string
  table?: string
  season?: string
  afterEvent?: string
  next?: NextSession
  standings: Entrant[]
  updatedAt: string
}

export type LeaderboardSnapshot = {
  capturedAt: string
  status: string
  standings: Entrant[]
  progress?: Progress
}

export type LeaderboardView = Leaderboard & {
  isSnapshot: boolean
}

/**
 * The state that the card draws: the live record, or the live record with the
 * post's snapshot laid over it.
 */
export type GameView = Game & {
  /** True when this is the score at posting time rather than right now. */
  isSnapshot: boolean
}
