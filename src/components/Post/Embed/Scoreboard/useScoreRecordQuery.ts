import {useEffect, useMemo} from 'react'
import {type DidDocument, getPdsEndpoint} from '@atproto/common-web'
import {AtUri} from '@atproto/syntax'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {SCORE_BOT_DID} from '#/lib/scorecard'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {
  getLeaderboardRefreshInterval,
  isLeaderboard,
  isStandings,
  standingsToLeaderboard,
} from './leaderboard'
import {
  getLiveRefreshInterval,
  getRecordRefreshInterval,
  isLiveEntry,
  isLiveExpected,
  isRecordBehind,
  LIVE_TIMEOUT,
  type LiveEntry,
  liveUrl,
  mergeLive,
} from './live'
import {
  type Game,
  GAME_COLLECTION,
  type Leaderboard,
  LEADERBOARD_COLLECTION,
  STANDINGS_COLLECTION,
} from './types'
import {isGame} from './utils'

export type ScoreRecord =
  {kind: 'game'; value: Game} | {kind: 'leaderboard'; value: Leaderboard}

/** Whether an answer is older than the last one, which then stays. */
function isOlder(next: {updatedAt: string}, last?: {updatedAt: string} | null) {
  return !!last && Date.parse(next.updatedAt) < Date.parse(last.updatedAt)
}

const useRepoPdsQueryKeyRoot = 'scoreboard-repo-pds'
const useGameQueryKeyRoot = 'scoreboard-game'
const liveQueryKeyRoot = 'scoreboard-live'

async function resolvePds(did: string, signal?: AbortSignal) {
  let url: string
  if (did.startsWith('did:plc:')) {
    url = `https://plc.directory/${did}`
  } else if (did.startsWith('did:web:')) {
    const domain = did.slice('did:web:'.length)
    if (domain.includes(':')) throw new Error('Unsupported did:web')
    url = `https://${decodeURIComponent(domain)}/.well-known/did.json`
  } else {
    throw new Error('Unsupported DID method')
  }
  const res = await fetch(url, {signal})
  if (!res.ok) throw new Error(`DID lookup failed: ${res.status}`)
  const pds = getPdsEndpoint((await res.json()) as DidDocument)
  if (!pds) throw new Error('No PDS in DID document')
  return pds
}

/**
 * The PDS that hosts a repo. Game records are read straight from the
 * poster's PDS, since the appview does not index unknown collections.
 */
function useRepoPdsQuery(did: string | undefined) {
  return useQuery({
    queryKey: createQueryKey(useRepoPdsQueryKeyRoot, {did}),
    queryFn: ({signal}) => resolvePds(did!, signal),
    enabled: !!did,
    staleTime: STALE.HOURS.ONE,
    retry: 1,
  })
}

/**
 * Latest state of a com.professorbutts.sports.game or .leaderboard record,
 * polled while the event is live or about to start. The score bot's games
 * also get the card service's newer live state laid over them (./live).
 */
export function useScoreRecordQuery(gameUri: string | undefined) {
  const uri = gameUri ? new AtUri(gameUri) : undefined
  const did = uri?.host
  const {data: pds, error: pdsError} = useRepoPdsQuery(did)
  const queryClient = useQueryClient()
  const recordQueryKey = createQueryKey(useGameQueryKeyRoot, {uri: gameUri})
  const liveQueryKey = createQueryKey(liveQueryKeyRoot, {uri: gameUri})

  const query = useQuery({
    queryKey: recordQueryKey,
    queryFn: async ({signal}): Promise<ScoreRecord> => {
      const params = new URLSearchParams({
        repo: uri!.host,
        collection: uri!.collection,
        rkey: uri!.rkey,
      })
      const res = await fetch(
        `${pds!.replace(/\/$/, '')}/xrpc/com.atproto.repo.getRecord?${params}`,
        {signal, cache: 'no-store'},
      )
      if (!res.ok) throw new Error(`getRecord failed: ${res.status}`)
      const body = (await res.json()) as {value?: unknown}
      const newest = (next: ScoreRecord) => {
        const last = queryClient.getQueryData<ScoreRecord>(recordQueryKey)
        return last && isOlder(next.value, last.value) ? last : next
      }
      if (uri!.collection === GAME_COLLECTION && isGame(body.value)) {
        return newest({kind: 'game', value: body.value})
      }
      if (
        uri!.collection === LEADERBOARD_COLLECTION &&
        isLeaderboard(body.value)
      ) {
        const value = {...body.value, rkey: uri!.rkey}
        return newest({kind: 'leaderboard', value})
      }
      if (uri!.collection === STANDINGS_COLLECTION && isStandings(body.value)) {
        const value = standingsToLeaderboard(body.value)
        return newest({kind: 'leaderboard', value})
      }
      throw new Error('Not a scoreboard record')
    },
    enabled: !!uri && !!pds,
    staleTime: STALE.SECONDS.FIFTEEN,
    refetchInterval: q => {
      const rec = q.state.data
      if (!rec) return false
      if (rec.kind !== 'game') return getLeaderboardRefreshInterval(rec.value)
      const live = queryClient.getQueryState<LiveEntry | null>(liveQueryKey)
      return getRecordRefreshInterval(
        rec.value,
        live?.status === 'success' && !!live.data,
      )
    },
    retry: 1,
  })

  // Between the bot's milestone writes, the card service has the newer state
  // (score, clock, situation, last play), polled while the game is on or about
  // to start. Without an entry (a 404, or one that's stale or older than the
  // record) the record shows as it is; after a poll that fails or brings
  // nothing newer the last entry stays until the record is newer.
  const record = query.data
  const game = record?.kind === 'game' ? record.value : undefined
  const {data: live, isLoading: isLivePending} = useQuery({
    queryKey: liveQueryKey,
    queryFn: async ({signal}): Promise<LiveEntry | null> => {
      const limit = new AbortController()
      const stop = () => limit.abort()
      signal.addEventListener('abort', stop)
      setTimeout(stop, LIVE_TIMEOUT)
      const res = await fetch(liveUrl(did!, uri!.rkey), {
        signal: limit.signal,
        cache: 'no-store',
      })
      if (!res.ok && res.status !== 404)
        throw new Error(`Live state failed: ${res.status}`)
      const body: unknown = res.ok ? await res.json() : null
      const last = queryClient.getQueryData<LiveEntry | null>(liveQueryKey)
      if (isLiveEntry(body) && !isOlder(body, last)) return body
      // An error keeps the last one: the record alone would be a step back.
      if (last) throw new Error('No newer live state')
      return null
    },
    enabled:
      did === SCORE_BOT_DID &&
      uri?.collection === GAME_COLLECTION &&
      !!game &&
      isLiveExpected(game),
    staleTime: 10_000,
    refetchInterval: q => getLiveRefreshInterval(q.state.data),
    retry: 0,
    // Also on status changes: the record's poll above depends on it.
    notifyOnChangeProps: ['data', 'status'],
  })

  const data = useMemo((): ScoreRecord | undefined => {
    if (!game || !live) return record
    const value = mergeLive(game, live)
    return value === game ? record : {kind: 'game', value}
  }, [record, game, live])

  // A milestone (or the final) the record in hand doesn't have yet: read the
  // record now rather than at its next poll.
  const behind =
    game && live && isRecordBehind(game, live)
      ? `${live.status} ${live.recordAt}`
      : ''
  const {refetch} = query
  useEffect(() => {
    if (behind) void refetch()
  }, [behind, refetch])

  return {
    ...query,
    data,
    pds,
    did,
    isError: query.isError || !!pdsError,
    /**
     * There may be a newer state than data: the record is an older copy that is
     * being read again, or the live state hasn't answered yet.
     */
    isNewestPending: query.isFetching || isLivePending || (!pds && !pdsError),
  }
}

const teamQueryKeyRoot = 'scoreboard-team'

/** A team record's conference ("SEC"), for college conference logos. Read from the team's own PDS, cached for hours. */
type Team = {name?: unknown; conference?: unknown}

function useTeamQuery(
  teamRef: string | undefined,
  select: (team: Team | null) => string | null,
) {
  const uri = teamRef?.startsWith('at://') ? new AtUri(teamRef) : undefined
  const {data: pds} = useRepoPdsQuery(uri?.host)
  return useQuery({
    queryKey: createQueryKey(teamQueryKeyRoot, {uri: teamRef}),
    queryFn: async ({signal}): Promise<Team | null> => {
      const params = new URLSearchParams({
        repo: uri!.host,
        collection: uri!.collection,
        rkey: uri!.rkey,
      })
      const res = await fetch(
        `${pds!.replace(/\/$/, '')}/xrpc/com.atproto.repo.getRecord?${params}`,
        {signal},
      )
      if (!res.ok) return null
      const body = (await res.json()) as {value?: Team}
      return body.value ?? null
    },
    select,
    enabled: !!uri && !!pds,
    staleTime: STALE.HOURS.ONE * 6,
    retry: 1,
  })
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : null)

export function useTeamConferenceQuery(teamRef: string | undefined) {
  return useTeamQuery(teamRef, team => text(team?.conference))
}

/** A team's full name, from its public record. */
export function useTeamNameQuery(teamRef: string | undefined) {
  return useTeamQuery(teamRef, team => text(team?.name))
}
