/*
 * Spoiler mode in the app: the account's settings (com.professorbutts.sports.spoilers, rkey self), which mode
 * is on, and which games are covered in the panel. The rules live in spoilerRules.ts.
 */

import {useCallback} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {useLabelerSubscriptionMutation} from '#/state/queries/labeler'
import {RQKEY_ROOT as POST_FEED_KEY} from '#/state/queries/post-feed'
import {
  usePreferencesQuery,
  useSetContentLabelMutation,
} from '#/state/queries/preferences'
import {postThreadQueryKeyRoot} from '#/state/queries/usePostThread/types'
import {usePdsClient, useSession} from '#/state/session'
import {getPlaceholder} from '#/components/Post/Embed/Scoreboard/gameState'
import {com} from '#/lexicons'
import {type PanelGame} from './api'
import {gameUri} from './FanBlock'
import {useFavoritesSync} from './favorites'
import {ANY_LEAGUE, SPOILER_LABELER_DID} from './spoilerLabels'
import {
  activeMode,
  favoriteKeys,
  forgetSpoilerSettings,
  isGameCovered,
  loadSpoilerSettings,
  SPOILERS,
  teamKey,
  toggledGame,
} from './spoilerRules'
import {
  getSavedSpoilers,
  hasStoredFavorites,
  setSavedSpoilers,
  setSpoilerSettings,
  type SpoilerMode,
  type SpoilerSettings,
  undoSpoilerSettings,
  useFavoriteTeams,
  useSpoilerSettings,
  useSpoilersRead,
} from './state'

const settingsKey = (did: string | undefined) => [
  'sports-panel',
  'spoilers',
  did,
]
/** Everything that shows posts and can have covers. */
const POST_KEYS = [
  POST_FEED_KEY,
  postThreadQueryKeyRoot,
  'search-posts',
  'post-quotes',
  'bookmarks',
  'grouped-notifications',
]

/** Loads the account's settings, once per account however many ask. */
function useSpoilerSettingsSync() {
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const {agent} = usePdsClient()
  return useQuery({
    queryKey: settingsKey(did),
    enabled: !!did,
    queryFn: async () => {
      await loadSpoilerSettings(did!, path =>
        agent.fetchHandler(path, {method: 'GET'}),
      )
      return true
    },
    staleTime: Infinity,
    retry: 5,
  })
}

/** Saves one after the other: each names the record it replaces. */
let saving: Promise<unknown> = Promise.resolve()

/**
 * Saves settings to this device and the account, then reloads posts so covers follow. Only replaces the record that
 * was read: when another device has changed it since, nothing is saved and it's read again.
 */
export function useSaveSpoilerSettings() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const queryClient = useQueryClient()
  return useCallback(
    async (next: SpoilerSettings) => {
      if (!did || !getSavedSpoilers(did)) return
      const reloadPosts = () =>
        POST_KEYS.forEach(
          key => void queryClient.invalidateQueries({queryKey: [key]}),
        )
      const send = async () => {
        const saved = getSavedSpoilers(did)
        // One before this didn't get through, and this one has its change too
        if (!saved) throw new Error('Not saved')
        try {
          const {cid} = await client.call(com.atproto.repo.putRecord, {
            repo: did,
            collection: SPOILERS,
            rkey: 'self',
            record: {
              $type: SPOILERS,
              mode: next.mode,
              games: next.games.slice(-200),
              updatedAt: new Date().toISOString(),
            },
            swapRecord: saved.cid as `baf${string}` | null,
            validate: false,
          })
          setSavedSpoilers(did, {settings: next, cid})
        } catch (e) {
          undoSpoilerSettings(did)
          forgetSpoilerSettings(did)
          void queryClient.invalidateQueries({queryKey: settingsKey(did)})
          reloadPosts()
          throw e
        }
      }
      setSpoilerSettings(did, next)
      reloadPosts()
      const sent = saving.then(send, send)
      saving = sent
      await sent
    },
    [client, did, queryClient],
  )
}

/** Spoiler mode state and the one way to change it, shared by the Sports panel switch and the column's menu. */
export function useSpoilerMode() {
  const {hasSession, currentAccount} = useSession()
  const did = currentAccount?.did
  const {data: preferences, isPending} = usePreferencesQuery()
  const subscribe = useLabelerSubscriptionMutation()
  const setLabel = useSetContentLabelMutation()
  const settings = useSpoilerSettings(did)
  const isRead = useSpoilersRead(did)
  const {failureCount, refetch} = useSpoilerSettingsSync()
  const save = useSaveSpoilerSettings()
  const labeler = preferences?.moderationPrefs.labelers.find(
    x => x.did === SPOILER_LABELER_DID,
  )
  const active =
    !!labeler && (labeler.labels[ANY_LEAGUE] ?? 'warn') !== 'ignore'
  const mode: SpoilerMode = active ? activeMode(settings.mode) : 'off'
  const busy = subscribe.isPending || setLabel.isPending
  const setMode = async (next: SpoilerMode) => {
    if (busy || !isRead) return
    try {
      if (next !== 'off' && !labeler) {
        await subscribe.mutateAsync({did: SPOILER_LABELER_DID, subscribe: true})
      }
      if ((next === 'off') !== !active) {
        await setLabel.mutateAsync({
          label: ANY_LEAGUE,
          visibility: next === 'off' ? 'ignore' : 'warn',
          labelerDid: SPOILER_LABELER_DID,
        })
      }
      if (next !== settings.mode) await save({...settings, mode: next})
    } catch {
      // the controls fall back to the saved setting
    }
  }
  return {
    available: hasSession && !!preferences,
    /** The preferences aren't here yet, so it isn't known whether anything is covered. */
    pending: hasSession && isPending,
    mode,
    /** Whether the account's settings are here. Before that nothing can be changed. */
    ready: isRead,
    failed: !isRead && failureCount > 0,
    retry: () => void refetch(),
    busy,
    setMode,
  }
}

export type GameCover = {
  covered: boolean
  /** Without a mode there's none. It does nothing while the account's settings aren't here. */
  eye?: {failed: boolean; toggle?: () => void}
}

/** Whether a game's score is covered in the panel, and the way to cover or show this one game. */
export function useGameCover(game: PanelGame): GameCover {
  const {hasSession, currentAccount} = useSession()
  const did = currentAccount?.did
  const settings = useSpoilerSettings(did)
  const favorites = useFavoriteTeams(did)
  const teams = useFavoritesSync()
  const {available, pending, mode, ready, failed} = useSpoilerMode()
  const save = useSaveSpoilerSettings()
  // While it isn't known whose games to cover, nothing is given away
  if (pending) return {covered: true}
  if (!hasSession || !available || mode === 'off') return {covered: false}
  const uri = gameUri(game.rkey)
  const keys = [game.away, game.home]
    .filter(s => s?.abbreviation && !getPlaceholder(s))
    .map(s => teamKey(game.league, s.abbreviation as string))
  const favs = favoriteKeys(favorites)
  const now = {...settings, mode}
  const covered = isGameCovered(uri, keys, now, favs)
  const byMode = isGameCovered(uri, keys, {...now, games: []}, favs)
  const unknown =
    (!ready && !failed) ||
    (mode === 'myTeams' &&
      teams.isPending &&
      (!teams.failureCount || !hasStoredFavorites(did)))
  return {
    covered: covered || unknown,
    eye: {
      failed,
      toggle:
        ready && !unknown
          ? () =>
              void save(toggledGame(now, uri, covered, byMode)).catch(() => {})
          : undefined,
    },
  }
}
