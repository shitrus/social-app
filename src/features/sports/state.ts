/*
 * The Sports panel's local settings: whether it's open and the favorite teams.
 * Favorites are cached here, one list per account; favorites.ts keeps them in
 * the account as a #favorites list.
 */

import {useSyncExternalStore} from 'react'

export type FavoriteTeam = {league: string; team: string; name: string}

/** The list of visitors who aren't signed in. An account's own is under `<key>.<did>`. */
const FAVORITES_KEY = 'sportsPanel.favorites'
const OPEN_KEY = 'sportsPanel.open'
/** Shown while there is no list. Never stored, here or in an account. */
const EXAMPLE_FAVORITES: FavoriteTeam[] = [
  {league: 'nfl', team: 'CIN', name: 'Cincinnati Bengals'},
]
/** Rankings.tsx has a parser too, but the session client can't import that one. */
const TEAM_URI =
  /\/com\.professorbutts\.sports\.team\/([a-z0-9]+)-([a-z0-9-]+)$/i

function read<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value))
  } catch {}
}

let open = read<boolean>(OPEN_KEY, false)
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useSportsPanelOpen() {
  return useSyncExternalStore(subscribe, () => open)
}
export function toggleSportsPanel() {
  open = !open
  write(OPEN_KEY, open)
  emit()
}

const favorites = new Map<string | undefined, FavoriteTeam[] | null>()
const favoritesKey = (did: string | undefined) =>
  did ? `${FAVORITES_KEY}.${did}` : FAVORITES_KEY
/** The list saved here for an account (without a did: for signed-out visitors), or null. */
function storedFavorites(did: string | undefined) {
  let list = favorites.get(did)
  if (list === undefined) {
    list = read<FavoriteTeam[] | null>(favoritesKey(did), null)
    favorites.set(did, list)
  }
  return list
}
function storeFavorites(did: string | undefined, list: FavoriteTeam[] | null) {
  favorites.set(did, list)
  write(favoritesKey(did), list)
  emit()
}
export function useFavoriteTeams(did: string | undefined) {
  return useSyncExternalStore(subscribe, () => getFavoriteTeams(did))
}
export function getFavoriteTeams(did: string | undefined) {
  return storedFavorites(did) ?? EXAMPLE_FAVORITES
}
/** False when the list is only the example (nothing saved here yet). */
export function hasStoredFavorites(did: string | undefined) {
  return storedFavorites(did) !== null
}
/**
 * Replaces the cache with the account's own list, given as team record uris. The account has no names for them:
 * those come from its list here, then from the signed-out one, which all accounts used to share.
 */
export function setFavoriteTeams(did: string, uris: string[]) {
  const named = [
    ...(storedFavorites(did) ?? []),
    ...getFavoriteTeams(undefined),
  ]
  const list = uris.flatMap(uri => {
    const [, league, abbr] = TEAM_URI.exec(uri) ?? []
    if (!league) return []
    const team = abbr.toUpperCase()
    const known = named.find(
      f => f.league === league && f.team.toUpperCase() === team,
    )
    return known ?? {league, team, name: team}
  })
  storeFavorites(did, list)
}
/** The example isn't anybody's pick, so its team can still be added. */
export function isFavorite(list: FavoriteTeam[], league: string, team: string) {
  return (
    list !== EXAMPLE_FAVORITES &&
    list.some(f => f.league === league && f.team === team)
  )
}
export function addFavoriteTeam(did: string | undefined, f: FavoriteTeam) {
  const list = storedFavorites(did) ?? []
  if (isFavorite(list, f.league, f.team)) return
  storeFavorites(did, [...list, f])
}
export function removeFavoriteTeam(
  did: string | undefined,
  league: string,
  team: string,
) {
  const list = storedFavorites(did) ?? []
  storeFavorites(
    did,
    list.filter(f => !(f.league === league && f.team === team)),
  )
}

type Change = {f: FavoriteTeam; on: boolean; saved: boolean}
type Saving = {
  before: FavoriteTeam[] | null
  changes: Change[]
  open: number
  all: Promise<unknown>
}
/** Changes on their way to an account. */
const saving = new Map<string, Saving>()
/** Adds or removes a team here now, and in the account with `save`. What can't be saved is undone here. */
export async function changeFavoriteTeam(
  did: string,
  f: FavoriteTeam,
  on: boolean,
  save: () => Promise<void>,
) {
  const s = saving.get(did) ?? {
    before: storedFavorites(did),
    changes: [],
    open: 0,
    all: Promise.resolve(),
  }
  saving.set(did, s)
  const change = {f, on, saved: false}
  const apply = (c: Change) =>
    c.on
      ? addFavoriteTeam(did, c.f)
      : removeFavoriteTeam(did, c.f.league, c.f.team)
  s.changes.push(change)
  s.open++
  apply(change)
  const sent = save()
  s.all = Promise.allSettled([s.all, sent])
  try {
    await sent
    change.saved = true
  } finally {
    // Only when all are through: a later change may be about the same team
    if (!--s.open) {
      saving.delete(did)
      if (s.changes.some(c => !c.saved)) {
        storeFavorites(did, s.before)
        s.changes.filter(c => c.saved).forEach(apply)
      }
    }
  }
}
/** Done when the changes on their way are; undefined when there are none. */
export function savingFavoriteTeams(did: string) {
  return saving.get(did)?.all
}

// League groups folded up in the panel (Live now, Coming up, Final, Leaderboards), by league key. Per device.
const COLLAPSED_KEY = 'sportsPanel.collapsedLeagues'
let collapsed = read<string[]>(COLLAPSED_KEY, [])
export function useCollapsedLeagues() {
  return useSyncExternalStore(subscribe, () => collapsed)
}
export function toggleLeagueCollapsed(league: string) {
  collapsed = collapsed.includes(league)
    ? collapsed.filter(x => x !== league)
    : [...collapsed, league]
  write(COLLAPSED_KEY, collapsed)
  emit()
}

// Spoiler mode (Cyrus 2026-12-01): which games' score posts get covered. Cached here per device; spoilers.ts keeps
// it in the account as a com.professorbutts.sports.spoilers record.
export type SpoilerMode = 'off' | 'myTeams' | 'all'
export type SpoilerGame = {game: string; cover: boolean}
export type SpoilerSettings = {mode: SpoilerMode; games: SpoilerGame[]}
const SPOILERS_KEY = 'sportsPanel.spoilers'
const DEFAULT_SPOILERS: SpoilerSettings = {mode: 'myTeams', games: []}
let spoilers = read<SpoilerSettings>(SPOILERS_KEY, DEFAULT_SPOILERS)
export function useSpoilerSettings() {
  return useSyncExternalStore(subscribe, () => spoilers)
}
export function getSpoilerSettings() {
  return spoilers
}
export function setSpoilerSettings(next: SpoilerSettings) {
  spoilers = next
  write(SPOILERS_KEY, next)
  emit()
}
