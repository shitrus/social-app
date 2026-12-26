/*
 * The Sports panel's local settings: whether it's open and the favorite teams.
 * Favorites are cached here, one list per account; favorites.ts keeps them in
 * the account as a #favorites list.
 */

import {useSyncExternalStore} from 'react'

/** The account's list has no names: one that isn't known here is left out. */
export type FavoriteTeam = {league: string; team: string; name?: string}

/** Its name as saved here. Older lists have the abbreviation in its place. */
export function savedName({team, name}: FavoriteTeam) {
  return name?.toUpperCase() === team.toUpperCase() ? undefined : name
}

/** The list of visitors who aren't signed in. An account's own is under `<key>.<did>`. */
const FAVORITES_KEY = 'sportsPanel.favorites'
const OPEN_KEY = 'sportsPanel.open'
/** Shown while an account has no list. Never stored, here or in an account. */
const EXAMPLE_FAVORITES: FavoriteTeam[] = [
  {league: 'nfl', team: 'CIN', name: 'Cincinnati Bengals'},
]
const NO_FAVORITES: FavoriteTeam[] = []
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
  return storedFavorites(did) ?? (did ? EXAMPLE_FAVORITES : NO_FAVORITES)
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
    ...(storedFavorites(undefined) ?? EXAMPLE_FAVORITES),
  ].filter(savedName)
  const list = uris.flatMap(uri => {
    const [, league, abbr] = TEAM_URI.exec(uri) ?? []
    if (!league) return []
    const team = abbr.toUpperCase()
    const known = named.find(
      f => f.league === league && f.team.toUpperCase() === team,
    )
    return known ?? {league, team}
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

/** A team in somebody's top 25. */
export type RankedTeam = {subject: string; name?: string; note: string}

/** A top 25 that isn't saved yet, and the saved one it was made from. */
export type RankingDraft = {entries: RankedTeam[]; base: RankedTeam[]}

// Per account and league. It stays until it's saved or discarded.
const DRAFTS_KEY = 'sportsPanel.rankingDraft'
const drafts = new Map<string, RankingDraft | null>()
export function getRankingDraft(did: string | undefined, league: string) {
  if (!did) return null
  const key = `${DRAFTS_KEY}.${did}.${league}`
  let draft = drafts.get(key)
  if (draft === undefined) {
    const stored = read<RankingDraft | RankedTeam[] | null>(key, null)
    // Older ones don't say what they were made from, so nothing counts as removed
    draft = Array.isArray(stored) ? {entries: stored, base: []} : stored
    drafts.set(key, draft)
  }
  return draft
}
export function useRankingDraft(did: string | undefined, league: string) {
  return useSyncExternalStore(subscribe, () => getRankingDraft(did, league))
}
export function setRankingDraft(
  did: string,
  league: string,
  draft: RankingDraft | null,
) {
  const key = `${DRAFTS_KEY}.${did}.${league}`
  drafts.set(key, draft)
  write(key, draft)
  emit()
}

// Spoiler mode (Cyrus 2026-12-01): which games' scores get covered. Cached here per account, like the teams;
// spoilers.ts keeps it in the account as a com.professorbutts.sports.spoilers record.
// 'off' goes with Bluesky's own setting for our label, which is what switches the covers off.
export type SpoilerMode = 'off' | 'myTeams' | 'all'
export type SpoilerGame = {game: string; cover: boolean}
export type SpoilerSettings = {mode: SpoilerMode; games: SpoilerGame[]}
const SPOILERS_KEY = 'sportsPanel.spoilers'
/** Nothing was chosen in the app. */
const NO_SPOILERS: SpoilerSettings = {mode: 'off', games: []}
const spoilers = new Map<string, SpoilerSettings>()
export function getSpoilerSettings(did: string | undefined) {
  if (!did) return NO_SPOILERS
  let settings = spoilers.get(did)
  if (!settings) {
    settings = read(`${SPOILERS_KEY}.${did}`, NO_SPOILERS)
    spoilers.set(did, settings)
  }
  return settings
}
export function useSpoilerSettings(did: string | undefined) {
  return useSyncExternalStore(subscribe, () => getSpoilerSettings(did))
}
export function setSpoilerSettings(did: string, next: SpoilerSettings) {
  spoilers.set(did, next)
  write(`${SPOILERS_KEY}.${did}`, next)
  emit()
}

/** What the accounts hold, once that's known: the settings and their record's cid, null without a record. */
type SavedSpoilers = {settings: SpoilerSettings; cid: string | null}
const savedSpoilers = new Map<string, SavedSpoilers>()
export function getSavedSpoilers(did: string) {
  return savedSpoilers.get(did)
}
/** Whether the account's settings have been read. Before that they can't be changed. */
export function useSpoilersRead(did: string | undefined) {
  return useSyncExternalStore(subscribe, () => !!did && savedSpoilers.has(did))
}
export function setSavedSpoilers(did: string, saved: SavedSpoilers) {
  savedSpoilers.set(did, saved)
  emit()
}
/** After a save that failed: back to what the account held, which has to be read anew. */
export function undoSpoilerSettings(did: string) {
  const saved = savedSpoilers.get(did)
  savedSpoilers.delete(did)
  if (saved) setSpoilerSettings(did, saved.settings)
}

// Somebody can have Bluesky hide all posts with our label. Kept here, because posts load before the preferences do.
const HIDDEN_KEY = 'sportsPanel.spoilersHidden'
export function getSpoilersHidden(did: string | undefined) {
  return !!did && read(`${HIDDEN_KEY}.${did}`, false)
}
export function setSpoilersHidden(did: string, hidden: boolean) {
  if (hidden !== getSpoilersHidden(did)) write(`${HIDDEN_KEY}.${did}`, hidden)
}
