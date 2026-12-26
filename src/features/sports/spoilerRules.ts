/*
 * Spoiler mode rules, without imports that need the session (its client's fetch wrapper uses them): which games
 * get covered (a per-game setting wins, else the mode), and loading the account's settings record and teams.
 */

import {accumulate} from '#/lib/async/accumulate'
import {timeout} from '#/lib/async/timeout'
import {
  type FavoriteTeam,
  getFavoriteTeams,
  getSpoilerSettings,
  savingFavoriteTeams,
  setFavoriteTeams,
  setSavedSpoilers,
  setSpoilerSettings,
  type SpoilerMode,
  type SpoilerSettings,
} from './state'

export const SPOILERS = 'com.professorbutts.sports.spoilers'
const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
/** For all reads of a load together. Lists of posts wait for it. */
const LOAD_TIMEOUT_MS = 5_000

/** A team's record key, as game records name it: "nfl-cin". */
export const teamKey = (league: string, team: string) =>
  `${league}-${team.toLowerCase()}`

export function favoriteKeys(favorites: FavoriteTeam[]) {
  return new Set(favorites.map(f => teamKey(f.league, f.team)))
}

/**
 * The mode where Bluesky's own setting for our label is on. The app switches that off along with the mode, so with
 * no mode it was chosen on the labeler's page, and that is for any league.
 */
export const activeMode = (mode: SpoilerMode) => (mode === 'off' ? 'all' : mode)

/** Whether a game's score posts are covered. */
export function isGameCovered(
  game: string,
  teams: string[],
  settings: SpoilerSettings,
  favorites: Set<string>,
) {
  const own = settings.games.find(g => g.game === game)
  if (own) return own.cover
  if (settings.mode === 'all') return true
  if (settings.mode === 'myTeams') return teams.some(k => favorites.has(k))
  return false
}

function parse(value: unknown): SpoilerSettings | null {
  if (!value || typeof value !== 'object') return null
  const v = value as {mode?: unknown; games?: unknown}
  const mode: SpoilerMode =
    v.mode === 'off' || v.mode === 'all' || v.mode === 'myTeams'
      ? v.mode
      : 'myTeams'
  const games = Array.isArray(v.games)
    ? v.games.filter(
        (g): g is {game: string; cover: boolean} =>
          !!g &&
          typeof (g as {game?: unknown}).game === 'string' &&
          typeof (g as {cover?: unknown}).cover === 'boolean',
      )
    : []
  return {mode, games: games.map(g => ({game: g.game, cover: g.cover}))}
}

type RepoAnswer = {
  cid?: string
  value?: unknown
  records?: {uri: string; value: Record<string, unknown>}[]
  cursor?: string
}
/** Asks the account's own server. For a record that isn't there the answer is empty. */
type ReadRepo = (
  method: string,
  params: Record<string, string>,
) => Promise<RepoAnswer>

async function loadSettings(did: string, read: ReadRepo) {
  const {value, cid} = await read('getRecord', {
    collection: SPOILERS,
    rkey: 'self',
  })
  const settings = parse(value)
  if (settings) setSpoilerSettings(did, settings)
  setSavedSpoilers(did, {
    settings: settings ?? getSpoilerSettings(did),
    cid: cid ?? null,
  })
}

/** Whether an account has a #favorites list, once that's known. */
export const accountHasList = new Map<string, boolean>()

async function loadTeams(did: string, read: ReadRepo): Promise<void> {
  // The answer may not have what's still on its way
  for (let s; (s = savingFavoriteTeams(did));) await s
  const before = getFavoriteTeams(did)
  const loadItems = accumulate(async after => {
    const {records = [], cursor} = await read('listRecords', {
      collection: ITEM,
      limit: '100',
      ...(after ? {cursor: after} : {}),
    })
    return {
      items: records.map(r => r.value),
      // The last page has a cursor too
      cursor: records.length < 100 ? undefined : cursor,
    }
  })
  const [items, list] = await Promise.all([
    loadItems,
    read('getRecord', {collection: LIST, rkey: 'favorites'}),
  ])
  // Changed here in the meantime, so this answer may be too old
  if (getFavoriteTeams(did) !== before) return loadTeams(did, read)
  accountHasList.set(did, !!list.value)
  const uris = items
    .filter(v => String(v.list).endsWith(`/${LIST}/favorites`))
    .sort((x, y) => String(x.createdAt).localeCompare(String(y.createdAt)))
    .map(v => String(v.subject))
  // An emptied list counts, but where there's no list what's saved here stays
  if (uris.length || list.value) setFavoriteTeams(did, uris)
}

const loads = new Map<string, Promise<void>>()
/** Runs a load once. Requests in the meantime wait for it too; after a failure or no answer the next one tries again. */
function once(key: string, load: () => Promise<void>) {
  let running = loads.get(key)
  if (!running) {
    running = Promise.race([
      load(),
      timeout(LOAD_TIMEOUT_MS).then(() => {
        throw new Error('No answer')
      }),
    ])
    loads.set(key, running)
    running.catch(() => loads.delete(key))
  }
  return running
}

/** Reaches the account's own PDS (the session agent without the appview proxy). */
type FetchFromPds = (path: `/${string}`) => Promise<Response>
export const readRepo =
  (did: string, fetchFromPds: FetchFromPds): ReadRepo =>
  async (method, params) => {
    const q = new URLSearchParams({repo: did, ...params})
    const res = await fetchFromPds(`/xrpc/com.atproto.repo.${method}?${q}`)
    if (res.ok) return (await res.json()) as RepoAnswer
    if (method === 'getRecord' && res.status === 400) return {}
    throw new Error(`${method} ${res.status}`)
  }

/** Loads the account's teams once per account. Without a list in the account, the device's stay. */
export function loadFavoriteTeams(did: string, fetchFromPds: FetchFromPds) {
  return once(`teams ${did}`, () => loadTeams(did, readRepo(did, fetchFromPds)))
}

/** Loads the account's settings once per account. A missing record keeps the device's. */
export function loadSpoilerSettings(did: string, fetchFromPds: FetchFromPds) {
  return once(`settings ${did}`, () =>
    loadSettings(did, readRepo(did, fetchFromPds)),
  )
}
/** Lets the settings be loaded again. */
export function forgetSpoilerSettings(did: string) {
  loads.delete(`settings ${did}`)
}

/** Loads the settings and the teams, as far as that goes. */
export async function loadSpoilerRules(
  did: string | undefined,
  fetchFromPds: FetchFromPds,
) {
  if (!did) return
  await Promise.allSettled([
    loadSpoilerSettings(did, fetchFromPds),
    loadFavoriteTeams(did, fetchFromPds),
  ])
}

/** Flips one game's cover against what the mode would do (and drops the exception when it matches again). */
export function toggledGame(
  settings: SpoilerSettings,
  game: string,
  coveredNow: boolean,
  coveredByMode: boolean,
): SpoilerSettings {
  const rest = settings.games.filter(g => g.game !== game)
  const want = !coveredNow
  return {
    ...settings,
    games: want === coveredByMode ? rest : [...rest, {game, cover: want}],
  }
}
