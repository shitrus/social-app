/*
 * Client for the score bot's composer endpoint, which Caddy serves same-origin
 * at /scorecard-api/* on bsky-dev (behind Tinyauth). The endpoint never posts:
 * it only finds games and makes sure the game record is current, then returns
 * what a scorecard post carries. The post itself is written by this app, to the
 * signed-in user's own repo.
 */

export const SCORECARD_API = '/scorecard-api'
/** The score bot's account, which holds the game records. */
export const SCORE_BOT_DID = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const CARD_HOST = 'scores.professorbutts.com'

export type ScorecardGame = {
  league: string
  leagueLabel?: string
  gameId: string
  rkey: string
  status: string
  startsAt?: string
  away: {name?: string; abbreviation?: string; score?: number; rank?: number}
  home: {name?: string; abbreviation?: string; score?: number; rank?: number}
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
  }
  game?: ScorecardGame
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SCORECARD_API}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
  })
  const ct = res.headers.get('content-type') || ''
  if (!ct.includes('application/json')) {
    // Tinyauth's login page, or the app's own HTML when the proxy isn't set up.
    throw new Error(
      res.ok
        ? 'The scorecard service is not reachable from this site.'
        : `Scorecard service error ${res.status}`,
    )
  }
  const body = (await res.json()) as T & {error?: string}
  if (!res.ok)
    throw new Error(body.error || `Scorecard service error ${res.status}`)
  return body
}

export function searchScorecards(q: string, signal?: AbortSignal) {
  return call<ScorecardSearchResult>(`/search?${new URLSearchParams({q})}`, {
    signal,
  })
}

export function prepareScorecard(
  game: {league: string; gameId: string} | {rkey: string},
) {
  return call<ScorecardAttachment>('/prepare', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(game),
  })
}

/**
 * A scores.professorbutts.com game link (/g/<did>/<rkey>, its /s/<token>
 * snapshot form, or /share/<did>/<rkey>) for one of the bot's game records.
 * Returns the game's record key, or undefined for anything else (leaderboards,
 * other repos, other sites), which stay ordinary link cards.
 */
export function parseScorecardUrl(uri: string): string | undefined {
  let url: URL
  try {
    url = new URL(uri)
  } catch {
    return
  }
  if (url.protocol !== 'https:' || url.hostname !== CARD_HOST) return
  const m =
    /^\/(?:g|share)\/([^/]+)\/([a-z]+-[0-9a-z]+)(?:\/s\/[A-Za-z0-9_.-]+)?\/?$/i.exec(
      url.pathname,
    )
  if (!m) return
  let did: string
  try {
    did = decodeURIComponent(m[1])
  } catch {
    return
  }
  if (did !== SCORE_BOT_DID) return
  return m[2]
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object'

/** Error text for display. */
export function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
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
