/*
 * "My teams" as real follows: a com.professorbutts.sports.list (#favorites) plus
 * one listitem per team in the viewer's own repo, written with validate: false.
 * Fixed record keys (favorites, favorites-<league>-<abbr>) let add and remove use
 * putRecord / deleteRecord without knowing uris. localStorage stays as a cache,
 * one per account.
 *
 * On the first load per account in a session, the list in the repo (read by
 * spoilerRules.ts, for the panel and the spoiler covers alike) becomes the source
 * of truth. Without one, the account's cached list stays, or an example shows.
 * Only what the viewer adds or removes is written: not the example, and nothing
 * this browser holds, which may be someone else's.
 */

import {useQuery, useQueryClient} from '@tanstack/react-query'

import {RQKEY as POST_FEED_KEY} from '#/state/queries/post-feed'
import {truncateAndInvalidate} from '#/state/queries/util'
import {usePdsClient, useSession} from '#/state/session'
import {useTeamNameQuery} from '#/components/Post/Embed/Scoreboard/useScoreRecordQuery'
import {com} from '#/lexicons'
import {SPORTS_FEEDS} from './column/state'
import {teamUri} from './Rankings'
import {accountHasList, loadFavoriteTeams} from './spoilerRules'
import {
  addFavoriteTeam,
  changeFavoriteTeam,
  type FavoriteTeam,
  hasStoredFavorites,
  removeFavoriteTeam,
  savedName,
} from './state'

const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
const FAVORITES = 'com.professorbutts.sports.list#favorites'
const LIST_RKEY = 'favorites'

type Client = ReturnType<typeof usePdsClient>
type Did = `did:${string}:${string}`
type Nsid = `${string}.${string}.${string}`

const itemRkey = (league: string, team: string) =>
  `favorites-${league}-${team.toLowerCase()}`

async function writeItem(client: Client, did: string, f: FavoriteTeam) {
  await client.call(com.atproto.repo.putRecord, {
    repo: did as Did,
    collection: ITEM as Nsid,
    rkey: itemRkey(f.league, f.team),
    record: {
      $type: ITEM,
      list: `at://${did}/${LIST}/${LIST_RKEY}`,
      subject: teamUri(f.league, f.team),
      createdAt: new Date().toISOString(),
    },
    validate: false,
  })
  if (accountHasList.get(did)) return
  // Only now, or an x right after the + would overtake the team. If this fails, the next team brings the list.
  await client
    .call(com.atproto.repo.putRecord, {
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
    .then(
      () => accountHasList.set(did, true),
      () => {},
    )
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
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const {agent} = usePdsClient()
  return useQuery({
    queryKey: ['sports-panel', 'teams', did],
    enabled: !!did,
    queryFn: async () => {
      await loadFavoriteTeams(did!, path =>
        agent.fetchHandler(path, {method: 'GET'}),
      )
      return true
    },
    staleTime: Infinity,
    retry: 5,
  })
}

/** A team's name: as saved here, else from its public record. The abbreviation until that's here. */
export function useTeamName(f: FavoriteTeam) {
  const saved = savedName(f)
  const {data} = useTeamNameQuery(saved ? undefined : teamUri(f.league, f.team))
  return saved ?? data ?? f.team
}

/* Add / remove that update the cache now and the repo in the background. */
export function useFavoriteActions() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const queryClient = useQueryClient()

  // The index and its feed learn of a change a moment later
  const refresh = (f: FavoriteTeam) =>
    setTimeout(() => {
      void queryClient.invalidateQueries({
        queryKey: ['sports-panel', 'followers', teamUri(f.league, f.team)],
      })
      void truncateAndInvalidate(
        queryClient,
        POST_FEED_KEY(`feedgen|${SPORTS_FEEDS.myteams}`),
      )
    }, 2500)

  return {
    add: async (f: FavoriteTeam) => {
      if (!did) return addFavoriteTeam(did, f)
      await changeFavoriteTeam(did, f, true, () => writeItem(client, did, f))
      refresh(f)
    },
    remove: async (f: FavoriteTeam) => {
      // The example isn't in an account that has no list, so there's nothing to delete
      const onlyHere =
        !hasStoredFavorites(did) && !!did && accountHasList.get(did) === false
      if (!did || onlyHere) return removeFavoriteTeam(did, f.league, f.team)
      await changeFavoriteTeam(did, f, false, () => deleteItem(client, did, f))
      refresh(f)
    },
  }
}
