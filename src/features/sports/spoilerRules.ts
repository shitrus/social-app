/*
 * Spoiler mode rules with no app imports (the session client's fetch wrapper uses them): which games get
 * covered (a per-game setting wins, else the mode), and loading the account's settings record.
 */

import {
  type FavoriteTeam,
  setSpoilerSettings,
  type SpoilerMode,
  type SpoilerSettings,
} from './state'

export const SPOILERS = 'com.professorbutts.sports.spoilers'

/** A team's record key, as game records name it: "nfl-cin". */
export const teamKey = (league: string, team: string) =>
  `${league}-${team.toLowerCase()}`

export function favoriteKeys(favorites: FavoriteTeam[]) {
  return new Set(favorites.map(f => teamKey(f.league, f.team)))
}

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

const loaded = new Set<string>()
/**
 * Loads the account's settings once per account. `fetchFromPds` reaches the account's own PDS (the
 * session agent without the appview proxy). A missing record keeps the device's settings.
 */
export async function loadSpoilerSettings(
  did: string | undefined,
  fetchFromPds: (path: `/${string}`) => Promise<Response>,
) {
  if (!did || loaded.has(did)) return
  loaded.add(did)
  try {
    const q = new URLSearchParams({
      repo: did,
      collection: SPOILERS,
      rkey: 'self',
    })
    const res = await fetchFromPds(`/xrpc/com.atproto.repo.getRecord?${q}`)
    if (!res.ok) return
    const body = (await res.json()) as {value?: unknown}
    const s = parse(body.value)
    if (s) setSpoilerSettings(s)
  } catch {
    loaded.delete(did)
  }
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
