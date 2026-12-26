/*
 * Client for the score bot's composer endpoint, which Caddy serves same-origin
 * at /scorecard-api/* on bsky-dev (behind Tinyauth). The endpoint never posts:
 * it only finds games and makes sure the game record is current, then returns
 * what a scorecard post carries. The post itself is written by this app, to the
 * signed-in user's own repo.
 */

import {type Client} from '@atproto/lex'
import {t} from '@lingui/core/macro'

import {cleanError, isNetworkError} from '#/lib/strings/errors'
import {com} from '#/lexicons'

export const SCORECARD_API = '/scorecard-api'
/** The score bot's account, which holds the game records. */
export const SCORE_BOT_DID = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const CARD_HOST = 'scores.professorbutts.com'

/** Who is asking: the signed-in account and its PDS client (usePdsClient()). */
export type ScorecardAuth = {client: Client; did: string}
const SCORECARD_LXM = 'com.professorbutts.sports.composer'
let cachedToken:
  {did: string; aud: string; token: string; until: number} | undefined

/**
 * A short-lived token from the user's own PDS that proves to the score bot which
 * account is asking. The public site (bsky.professorbutts.com) only allows listed
 * accounts; behind Tinyauth the bot ignores it. Failing to get one is not fatal.
 */
async function authHeader(
  auth?: ScorecardAuth,
): Promise<Record<string, string>> {
  if (!auth?.did || typeof location === 'undefined' || !location.hostname)
    return {}
  const aud = `did:web:${location.hostname}`
  const now = Date.now()
  if (
    cachedToken &&
    cachedToken.did === auth.did &&
    cachedToken.aud === aud &&
    cachedToken.until > now
  ) {
    return {authorization: `Bearer ${cachedToken.token}`}
  }
  try {
    const exp = Math.floor(now / 1000) + 300
    const {token} = await auth.client.call(com.atproto.server.getServiceAuth, {
      aud,
      lxm: SCORECARD_LXM,
      exp,
    })
    cachedToken = {did: auth.did, aud, token, until: now + 240e3}
    return {authorization: `Bearer ${token}`}
  } catch {
    return {}
  }
}

/** A search result: a game, a golf/racing leaderboard, or season standings. */
export type ScorecardGame = {
  kind: 'game' | 'leaderboard' | 'standings'
  /** Pass back to /prepare to get this exact card (with its highlights). */
  key: string
  league: string
  leagueLabel?: string
  /** Games only. */
  gameId?: string
  rkey: string
  status: string
  startsAt?: string
  /** The day at the venue, YYYY-MM-DD. */
  startDay?: string
  /** 2 for the second game of a doubleheader: both have the same title. */
  gameNumber?: number
  away?: {
    name?: string
    abbreviation?: string
    score?: number
    rank?: number
    logoUrl?: string
    /** Set while this side isn't known: nobody to follow or rank. */
    placeholder?: string
  }
  home?: {
    name?: string
    abbreviation?: string
    score?: number
    rank?: number
    logoUrl?: string
    /** Set while this side isn't known: nobody to follow or rank. */
    placeholder?: string
  }
  /** Drivers or players the card points out (leaderboards and standings). */
  highlight?: string[]
  /** e.g. "CIN 21 – ATL 17 · Q3 4:12" */
  line: string
  /** e.g. "Bengals at Falcons" */
  title: string
  /** The game the bot itself would pick for this text. */
  best: boolean
}

export type ScorecardSearchResult = {
  query: string
  note: string
  games: ScorecardGame[]
}

/** What the composer attaches: the same fields the bot puts on its own cards. */
export type ScorecardAttachment = {
  external: {uri: string; title: string; description: string}
  /** Same-origin PNG of the card at this moment, uploaded as the link thumb. */
  imageUrl: string
  scoreboard: {
    $type: 'com.professorbutts.sports.scoreboard'
    game: string
    snapshot: {$type?: string; status: string; [k: string]: unknown}
    alt: string
    highlight?: string[]
  }
  game?: ScorecardGame
}

export async function scorecardCall<T>(
  path: string,
  init?: RequestInit,
  auth?: ScorecardAuth,
): Promise<T> {
  const authHeaders = await authHeader(auth)
  const res = await fetch(`${SCORECARD_API}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...(init?.headers as Record<string, string> | undefined),
      ...authHeaders,
    },
  })
  // Tinyauth's login page and the app's own HTML (no proxy set up) come as 200
  const isJson = res.headers.get('content-type')?.includes('application/json')
  if (!res.ok || !isJson) throw serviceError(res.status)
  return (await res.json()) as T
}

export function searchScorecards(
  q: string,
  signal?: AbortSignal,
  auth?: ScorecardAuth,
) {
  return scorecardCall<ScorecardSearchResult>(
    `/search?${new URLSearchParams({q})}`,
    {signal},
    auth,
  )
}

export type ScorecardRef =
  | {league: string; gameId: string}
  | {kind: ScorecardGame['kind']; key: string}
  | {rkey: string; highlight?: string[]}

/** The /prepare request for a search result. */
export function refFor(g: ScorecardGame): ScorecardRef {
  return g.kind === 'game' && g.gameId
    ? {league: g.league, gameId: g.gameId}
    : {kind: g.kind, key: g.key}
}

export function prepareScorecard(
  game: ScorecardRef,
  auth?: ScorecardAuth,
  signal?: AbortSignal,
) {
  return scorecardCall<ScorecardAttachment>(
    '/prepare',
    {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(game),
      signal,
    },
    auth,
  )
}

/**
 * A scores.professorbutts.com card link (/g/<did>/<rkey>, its /s/<token>
 * snapshot form, or /share/<did>/<rkey>) for one of the score bot's records:
 * a game, a golf/racing leaderboard or season standings. Returns the record
 * key and any highlighted names (?hl=a|b), or undefined for anything else,
 * which stays an ordinary link card.
 */
export function parseScorecardUrl(
  uri: string,
): {rkey: string; highlight: string[]} | undefined {
  let url: URL
  try {
    url = new URL(uri)
  } catch {
    return
  }
  if (url.protocol !== 'https:' || url.hostname !== CARD_HOST) return
  const m =
    /^\/(?:g|share)\/([^/]+)\/([A-Za-z0-9._~:-]+)(?:\/s\/[A-Za-z0-9_.-]+)?\/?$/.exec(
      // Some URL polyfills keep the query on pathname.
      url.pathname.split(/[?#]/)[0],
    )
  if (!m) return
  let did: string
  try {
    did = decodeURIComponent(m[1])
  } catch {
    return
  }
  if (did !== SCORE_BOT_DID || !/^[a-z0-9]+(-[a-z0-9]+)*$/i.test(m[2])) return
  const highlight = (
    new URLSearchParams(uri.split('#')[0].split('?')[1] || '').get('hl') || ''
  )
    .split('|')
    .map(x => x.trim())
    .filter(Boolean)
    .slice(0, 5)
  return {rkey: m[2], highlight}
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object'

/** An error whose message is already a sentence for people. */
export class ServiceError extends Error {}

/** The error for a failed answer of the scorecard service or sports index. */
export function serviceError(status: number) {
  switch (status) {
    case 401:
      return new ServiceError(t`Sign in to use this.`)
    case 429:
      return new ServiceError(t`Too many searches. Try again in a minute.`)
    default:
      return new ServiceError(
        t`The server appears to be experiencing issues. Please try again in a few moments.`,
      )
  }
}

/** Any error as a sentence for people. */
export function errorText(e: unknown) {
  if (e instanceof ServiceError) return e.message
  // What cleanError() doesn't know comes back as it went in, with the mark
  const text = cleanError(isNetworkError(e) ? e : `#${String(e)}`)
  return text.startsWith('#')
    ? t`Something went wrong. Please try again.`
    : text
}

export function isScorecardAttachment(v: unknown): v is ScorecardAttachment {
  if (!isObj(v) || !isObj(v.external) || !isObj(v.scoreboard)) return false
  const {external, scoreboard} = v
  return (
    typeof v.imageUrl === 'string' &&
    v.imageUrl.startsWith(`${SCORECARD_API}/`) &&
    typeof external.uri === 'string' &&
    external.uri.startsWith(`https://${CARD_HOST}/`) &&
    typeof external.title === 'string' &&
    typeof scoreboard.game === 'string' &&
    scoreboard.game.startsWith('at://') &&
    typeof scoreboard.alt === 'string' &&
    isObj(scoreboard.snapshot) &&
    typeof scoreboard.snapshot.status === 'string'
  )
}
