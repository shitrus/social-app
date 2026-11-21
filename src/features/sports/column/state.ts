/*
 * The Sports feed column's local settings: on/off and which feed it shows.
 * Kept in localStorage, like the Sports panel's settings in ../state.ts.
 */

import {useSyncExternalStore} from 'react'

/** The sports feed generators. Both are served by the sports feed service. */
export const SPORTS_FEEDS = {
  live: 'at://did:plc:kh6nd4blegayjjicfmda2ra6/app.bsky.feed.generator/live',
  myteams:
    'at://did:plc:kh6nd4blegayjjicfmda2ra6/app.bsky.feed.generator/myteams',
} as const

export type SportsFeedKey = keyof typeof SPORTS_FEEDS

const OPEN_KEY = 'sportsColumn.open'
const FEED_KEY = 'sportsColumn.feed'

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

let open = read<boolean>(OPEN_KEY, true)
let feed = read<SportsFeedKey>(FEED_KEY, 'live')
if (!(feed in SPORTS_FEEDS)) feed = 'live'

const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useSportsColumnOpen() {
  return useSyncExternalStore(subscribe, () => open)
}
export function setSportsColumnOpen(next: boolean) {
  open = next
  write(OPEN_KEY, open)
  emit()
}

export function useSportsColumnFeed() {
  return useSyncExternalStore(subscribe, () => feed)
}
export function setSportsColumnFeed(next: SportsFeedKey) {
  feed = next
  write(FEED_KEY, feed)
  emit()
}
