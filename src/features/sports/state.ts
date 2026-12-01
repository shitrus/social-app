/*
 * The Sports panel's local settings: whether it's open and the favorite teams.
 * Favorites are cached here; favorites.ts keeps them in the account as a
 * #favorites list.
 */

import {useSyncExternalStore} from 'react'

export type FavoriteTeam = {league: string; team: string; name: string}

const FAVORITES_KEY = 'sportsPanel.favorites'
const OPEN_KEY = 'sportsPanel.open'
const DEFAULT_FAVORITES: FavoriteTeam[] = [
  {league: 'nfl', team: 'CIN', name: 'Cincinnati Bengals'},
]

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

const storedFavorites = (() => {
  try {
    return globalThis.localStorage?.getItem(FAVORITES_KEY) != null
  } catch {
    return false
  }
})()
let favorites = read<FavoriteTeam[]>(FAVORITES_KEY, DEFAULT_FAVORITES)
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

export function useFavoriteTeams() {
  return useSyncExternalStore(subscribe, () => favorites)
}
export function getFavoriteTeams() {
  return favorites
}
/** False when the list is only the built-in default (nothing saved here yet). */
export function hasStoredFavorites() {
  return storedFavorites
}
/** Replace the cache, e.g. with the repo's #favorites list. */
export function setFavoriteTeams(list: FavoriteTeam[]) {
  favorites = list
  write(FAVORITES_KEY, favorites)
  emit()
}
export function isFavorite(list: FavoriteTeam[], league: string, team: string) {
  return list.some(f => f.league === league && f.team === team)
}
export function addFavoriteTeam(f: FavoriteTeam) {
  if (isFavorite(favorites, f.league, f.team)) return
  favorites = [...favorites, f]
  write(FAVORITES_KEY, favorites)
  emit()
}
export function removeFavoriteTeam(league: string, team: string) {
  favorites = favorites.filter(f => !(f.league === league && f.team === team))
  write(FAVORITES_KEY, favorites)
  emit()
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
