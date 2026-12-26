/*
 * Read-only data for the Sports panel, from the score bot's /panel endpoints.
 * Queries only run while the panel is mounted, and react-query's refetch
 * interval stops when the tab is hidden.
 */

import {useMemo} from 'react'
import {useQuery} from '@tanstack/react-query'

import {type ScorecardAuth, scorecardCall} from '#/lib/scorecard'
import {usePdsClient, useSession} from '#/state/session'
import {type GameResult} from '#/components/Post/Embed/Scoreboard/gameState'
import {type Game} from '#/components/Post/Embed/Scoreboard/types'
import {getRefreshInterval} from '#/components/Post/Embed/Scoreboard/utils'

export type PanelSide = {
  name: string
  abbreviation?: string
  score: number
  rank?: number
  record?: string
  color?: string
  logoUrl?: string
  /** What will fill this side, while it isn't known: 'Winner of Orange Bowl'. */
  placeholder?: string
  /** Tennis: the games of each set, '6 7 6'. */
  scoreDisplay?: string
  winner?: boolean
}
export type PanelGame = {
  kind: 'game'
  rkey: string
  league: string
  leagueLabel: string
  gameId: string
  status: string
  startsAt: string
  /** When its score was last read. */
  at?: string
  period?: string
  clock?: string
  line: string
  title: string
  away: PanelSide
  home: PanelSide
  /* As on the game record, when there is something to say. */
  sport?: string
  startTimeTbd?: boolean
  startDay?: string
  gameNumber?: number
  statusReason?: string
  result?: GameResult
}
export type PanelBoard = {
  kind: 'leaderboard'
  rkey: string
  league: string
  leagueLabel: string
  status: string
  startsAt: string
  name: string
  venue?: string
  line: string
  rows: {
    position?: string | number
    name: string
    score?: string
    detail?: string
  }[]
}
export type PanelLive = {
  feedAt: string | null
  live: PanelGame[]
  finals: PanelGame[]
  upcoming: PanelGame[]
  leaderboards: PanelBoard[]
}
export type PanelStandingsRow = {
  position?: string | number
  name: string
  shortName?: string
  score?: string
  detail?: string
  points?: number
  mine: boolean
}
export type PanelTeam = {
  feedAt: string | null
  league: string
  leagueLabel: string
  team: {name: string; abbreviation: string; logoUrl?: string}
  live: PanelGame | null
  last: PanelGame | null
  next: PanelGame | null
  standings: {
    rkey: string
    league: string
    name: string
    season?: string
    rows: PanelStandingsRow[]
  } | null
}

const LIVE_POLL = 30e3
const TEAM_POLL = 60e3

export function useScorecardAuth(): ScorecardAuth | undefined {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  return useMemo(() => (did ? {client, did} : undefined), [client, did])
}

// The live list comes from the card service's snapshot first (Cyrus 2026-12-16): the score bot writes it after each
// ESPN pass, so the panel keeps working while the bot restarts. Passes are 15 minutes apart in quiet times, and up to
// an hour after trouble with ESPN. So once it's 10 minutes old the bot's own /panel/live is asked first, but the old
// snapshot stays the fallback. Visitors who aren't signed in get it right away: the bot refuses them.
const PANEL_SNAPSHOT = 'https://scores.professorbutts.com/panel/live.json'
const SNAPSHOT_FRESH = 10 * 60e3
const SNAPSHOT_MAX_AGE = 75 * 60e3
async function panelLive(
  signal: AbortSignal,
  auth: ScorecardAuth | undefined,
): Promise<PanelLive> {
  let old: PanelLive | undefined
  try {
    const res = await fetch(PANEL_SNAPSHOT, {signal, cache: 'no-store'})
    if (res.ok) {
      const body = (await res.json()) as PanelLive & {snapshotAt?: string}
      const age = Date.now() - Date.parse(body.snapshotAt ?? '')
      if (age < SNAPSHOT_FRESH) return body
      if (age <= SNAPSHOT_MAX_AGE) old = body
    }
  } catch (e) {
    if (signal.aborted) throw e
  }
  if (old && !auth) return old
  try {
    return await scorecardCall<PanelLive>('/panel/live', {signal}, auth)
  } catch (e) {
    if (!old || signal.aborted) throw e
    return old
  }
}

export function usePanelLive() {
  const auth = useScorecardAuth()
  return useQuery({
    queryKey: ['sports-panel', 'live'],
    queryFn: ({signal}) => panelLive(signal, auth),
    refetchInterval: LIVE_POLL,
    staleTime: 15e3,
  })
}

export function usePanelTeam(league: string, team: string) {
  const auth = useScorecardAuth()
  return useQuery({
    queryKey: ['sports-panel', 'team', league, team],
    queryFn: ({signal}) =>
      scorecardCall<PanelTeam>(
        `/panel/team?${new URLSearchParams({league, team})}`,
        {signal},
        auth,
      ),
    refetchInterval: TEAM_POLL,
    staleTime: 30e3,
  })
}

/*
 * Fan check-ins and ratings, read from the sports-index service (Caddy serves it
 * same-origin at /sports-index/* on bsky-dev, behind Tinyauth). Read-only: the
 * records themselves are written by this app to the viewer's own repo.
 */
export const SPORTS_INDEX = '/sports-index'

export type FanEvent = {
  uri: string
  kind: string
  status?: string
  home_team?: string | null
  away_team?: string | null
  home_name?: string | null
  away_name?: string | null
}
export type FanReview = {
  uri: string
  did: string
  stars: number
  review: string | null
  watched?: string | null
  spoilers: boolean
  createdAt?: string | null
}
export type GameSocial = {
  event: FanEvent | null
  checkins: {
    watching: number
    atVenue: number
    rootingFor: {team: string; count: number}[]
  } | null
  ratings: {count: number; average: number | null; reviews: FanReview[]} | null
  sidelineWatching: number
  /** One per fan across our check-ins and Sideline (newer sports-index only). */
  watchers?: Pick<
    GameWatchers,
    'total' | 'sources' | 'rooting' | 'neutral'
  > | null
}

export type WatcherSide = 'home' | 'away'
export type GameWatchers = {
  uri: string
  total: number
  sources: {sideline: number; checkin: number}
  watchers: {
    did: string
    handle: string | null
    displayName: string | null
    avatar: string | null
    source: 'sideline' | 'checkin'
    rootingFor: {
      side: WatcherSide
      abbr: string | null
      name: string | null
    } | null
  }[]
  rooting: {
    side: WatcherSide
    abbr: string | null
    name: string | null
    count: number
  }[]
  neutral: number
}

export async function sportsIndexCall<T>(
  nsid: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(
    `${SPORTS_INDEX}/xrpc/${nsid}?${new URLSearchParams(params)}`,
    {signal, credentials: 'same-origin'},
  )
  if (!res.ok) throw new Error(`sports-index ${res.status}`)
  return (await res.json()) as T
}

export function gameSocialKey(uri: string) {
  return ['sports-panel', 'social', uri]
}

export function useGameSocial(uri: string, live: boolean) {
  return useQuery({
    queryKey: gameSocialKey(uri),
    queryFn: ({signal}) =>
      sportsIndexCall<GameSocial>(
        'com.professorbutts.sports.getGameSocial',
        {uri},
        signal,
      ),
    refetchInterval: live ? LIVE_POLL : false,
    staleTime: 15e3,
    retry: 1,
  })
}

/** A game's whole record. The bot refuses visitors, so signed out it isn't asked. */
export function usePanelGame(rkey: string, live: boolean) {
  const auth = useScorecardAuth()
  return useQuery({
    enabled: !!auth,
    queryKey: ['sports-panel', 'game', rkey],
    queryFn: ({signal}) =>
      scorecardCall<{record: Game}>(
        `/panel/game?${new URLSearchParams({rkey})}`,
        {signal},
        auth,
      ),
    // The list can say that it is over before this record does.
    refetchInterval: q =>
      live ? LIVE_POLL : getRefreshInterval(q.state.data?.record),
    staleTime: 15e3,
    retry: false,
  })
}

/** Who's watching a game: our check-ins plus Sideline's, one per fan (getGameWatchers). */
export function useGameWatchers(
  uri: string | undefined,
  {enabled = true, live = false}: {enabled?: boolean; live?: boolean} = {},
) {
  return useQuery({
    queryKey: ['sports-panel', 'watchers', uri],
    queryFn: ({signal}) =>
      sportsIndexCall<GameWatchers>(
        'com.professorbutts.sports.getGameWatchers',
        {uri: uri!},
        signal,
      ),
    enabled: enabled && !!uri,
    staleTime: 60e3,
    refetchInterval: live ? 60e3 : false,
    retry: false,
  })
}
