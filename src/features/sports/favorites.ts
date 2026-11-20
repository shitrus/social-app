/*
 * "My teams" as real follows: a com.professorbutts.sports.list (#favorites) plus
 * one listitem per team in the viewer's own repo, written with validate: false.
 * Fixed record keys (favorites, favorites-<league>-<abbr>) let add and remove use
 * putRecord / deleteRecord without knowing uris. localStorage stays as a cache.
 *
 * On the first load per account in a session, the repo list (via sports-index
 * getLists) becomes the source of truth. Teams that were only in this browser
 * are written once; with neither, the Bengals default shows but isn't written.
 */

import {useEffect} from 'react'
import {useQueryClient} from '@tanstack/react-query'

import {usePdsClient, useSession} from '#/state/session'
import {com} from '#/lexicons'
import {listsKey, parseTeamUri, teamUri, useMyLists} from './Rankings'
import {
  addFavoriteTeam,
  type FavoriteTeam,
  getFavoriteTeams,
  hasStoredFavorites,
  removeFavoriteTeam,
  setFavoriteTeams,
} from './state'

const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
const FAVORITES = 'com.professorbutts.sports.list#favorites'
const LIST_RKEY = 'favorites'
const MERGED_KEY = 'sportsPanel.favoritesMerged'

type Client = ReturnType<typeof usePdsClient>
type Did = `did:${string}:${string}`
type Nsid = `${string}.${string}.${string}`

const itemRkey = (league: string, team: string) =>
  `favorites-${league}-${team.toLowerCase()}`

/* The viewer's favorites list uri, once known (sync or first write). */
const listUris = new Map<string, string>()
const synced = new Set<string>()

function mergedBefore(did: string) {
  try {
    return (
      JSON.parse(globalThis.localStorage?.getItem(MERGED_KEY) || '[]') as string[]
    ).includes(did)
  } catch {
    return false
  }
}
function markMerged(did: string) {
  try {
    const all = JSON.parse(
      globalThis.localStorage?.getItem(MERGED_KEY) || '[]',
    ) as string[]
    if (!all.includes(did)) all.push(did)
    globalThis.localStorage?.setItem(MERGED_KEY, JSON.stringify(all))
  } catch {}
}

async function ensureList(client: Client, did: string) {
  const known = listUris.get(did)
  if (known) return known
  const res = await client.call(com.atproto.repo.putRecord, {
    repo: did as Did,
    collection: LIST as Nsid,
    rkey: LIST_RKEY,
    record: {
      $type: LIST,
      name: 'my teams',
      purpose: FAVORITES,
      createdAt: new Date().toISOString(),
    },
    validate: false,
  })
  listUris.set(did, res.uri)
  return res.uri
}

async function writeItem(client: Client, did: string, f: FavoriteTeam) {
  const list = await ensureList(client, did)
  await client.call(com.atproto.repo.putRecord, {
    repo: did as Did,
    collection: ITEM as Nsid,
    rkey: itemRkey(f.league, f.team),
    record: {
      $type: ITEM,
      list,
      subject: teamUri(f.league, f.team),
      createdAt: new Date().toISOString(),
    },
    validate: false,
  })
}

async function deleteItem(client: Client, did: string, f: FavoriteTeam) {
  await client.call(com.atproto.repo.deleteRecord, {
    repo: did as Did,
    collection: ITEM as Nsid,
    rkey: itemRkey(f.league, f.team),
  })
}

/* Call once where the panel mounts. */
export function useFavoritesSync() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const queryClient = useQueryClient()
  const {data} = useMyLists(did)

  useEffect(() => {
    if (!did || !data || synced.has(did)) return
    synced.add(did)
    const lists = data.lists.filter(l => l.purpose === FAVORITES)
    const remote =
      lists.find(l => l.uri.endsWith(`/${LIST}/${LIST_RKEY}`)) ??
      lists[lists.length - 1]
    const local = getFavoriteTeams()
    const localReal = hasStoredFavorites() ? local : []

    let next: FavoriteTeam[]
    let toWrite: FavoriteTeam[] = []
    if (remote) {
      listUris.set(did, remote.uri)
      const cached = new Map(local.map(f => [teamUri(f.league, f.team), f]))
      next = []
      for (const it of remote.items) {
        const ref = parseTeamUri(it.subject)
        if (!ref) continue
        next.push(
          cached.get(it.subject) ?? {
            league: ref.league,
            team: ref.abbr.toUpperCase(),
            name: ref.abbr.toUpperCase(),
          },
        )
      }
      if (!mergedBefore(did)) {
        const have = new Set(remote.items.map(i => i.subject))
        toWrite = localReal.filter(f => !have.has(teamUri(f.league, f.team)))
        next = [...next, ...toWrite]
      }
    } else {
      next = local
      toWrite = localReal
    }
    setFavoriteTeams(next)
    if (!toWrite.length) {
      if (remote) markMerged(did)
      return
    }
    void (async () => {
      try {
        for (const f of toWrite) await writeItem(client, did, f)
        markMerged(did)
        setTimeout(() => {
          void queryClient.invalidateQueries({queryKey: listsKey(did)})
        }, 2500)
      } catch {
        // Not merged: try again next session.
      }
    })()
  }, [did, data, client, queryClient])
}

/* Add / remove that update the cache now and the repo in the background. */
export function useFavoriteActions() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const queryClient = useQueryClient()

  const refresh = (f: FavoriteTeam) =>
    setTimeout(() => {
      void queryClient.invalidateQueries({queryKey: listsKey(did)})
      void queryClient.invalidateQueries({
        queryKey: ['sports-panel', 'followers', teamUri(f.league, f.team)],
      })
    }, 2500)

  return {
    add: async (f: FavoriteTeam) => {
      addFavoriteTeam(f)
      if (!did) return
      await writeItem(client, did, f)
      refresh(f)
    },
    remove: async (f: FavoriteTeam) => {
      removeFavoriteTeam(f.league, f.team)
      if (!did) return
      await deleteItem(client, did, f)
      refresh(f)
    },
  }
}
