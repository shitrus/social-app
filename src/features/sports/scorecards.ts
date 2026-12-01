import {useQuery} from '@tanstack/react-query'

/** Whether someone has any scorecard posts (decides the Scorecards profile tab). From the sports indexer on this site. */
export function useHasScorecards(did: string | undefined) {
  const {data} = useQuery({
    queryKey: ['sports-has-scorecards', did],
    enabled: !!did && typeof location !== 'undefined' && !!location.origin,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const q = new URLSearchParams({actor: did!, limit: '1'})
      const res = await fetch(
        `${location.origin}/sports-index/xrpc/com.professorbutts.sports.getActorScorecards?${q}`,
      )
      if (!res.ok) return false
      const body = (await res.json()) as {posts?: unknown[]}
      return (body.posts?.length ?? 0) > 0
    },
  })
  return !!data
}
