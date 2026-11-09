/*
 * The Sports panel's local settings: whether it's open and the favorite teams.
 * Kept in this browser only; nothing here is written to the account.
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
