/*
 * Contest awards a person has won, from sports-index getActorBadges: badges
 * they added to their own repo (verified against the award) plus awards they
 * have not claimed yet. Web only, since sports-index is served same-origin.
 */
import {useQuery} from '@tanstack/react-query'

import {IS_WEB} from '#/env'
import {sportsIndexCall} from '../api'

export const BADGE_SITE = 'https://scores.professorbutts.com/badge'

export type AwardView = {
  uri: string
  kind: string
  title: string
  contestName: string | null
  imageAlt: string | null
  description: string | null
  season: string | null
  league: string | null
  status: string
  issuedAt: string | null
}
type ActorBadges = {
  actor: string
  badges: {
    uri: string
    verified: boolean
    state: string
    award: AwardView | null
  }[]
  unclaimed: AwardView[]
}

export type ProfileBadge = {
  uri: string
  rkey: string
  title: string
  alt: string
  issuedAt: string
  pageUrl: string
  imageUrl: string
}

/** imageAlt when the award has one, otherwise built from its fields. */
export function badgeAlt(award: AwardView): string {
  if (award.imageAlt?.trim()) return award.imageAlt.trim()
  const sentence = (v: string | null | undefined) => {
    const x = v?.trim()
    return x ? (/[.!?]$/.test(x) ? x : `${x}.`) : ''
  }
  const when = [award.league, award.season].filter(Boolean).join(' ')
  return [
    sentence(`Badge: ${award.title}`),
    sentence(award.description),
    sentence(when),
  ]
    .filter(Boolean)
    .join(' ')
}

export function toProfileBadges(data: ActorBadges): ProfileBadge[] {
  const seen = new Set<string>()
  const out: ProfileBadge[] = []
  const awards = [
    ...data.badges.filter(b => b.verified).map(b => b.award),
    ...data.unclaimed,
  ]
  for (const award of awards) {
    if (!award || award.status !== 'active' || seen.has(award.uri)) continue
    seen.add(award.uri)
    const rkey = award.uri.split('/').pop() || ''
    if (!rkey) continue
    const base = `${BADGE_SITE}/${encodeURIComponent(rkey)}`
    out.push({
      uri: award.uri,
      rkey,
      title: award.title,
      alt: badgeAlt(award),
      issuedAt: award.issuedAt || '',
      pageUrl: base,
      imageUrl: `${base}/square.png`,
    })
  }
  return out.sort((x, y) => y.issuedAt.localeCompare(x.issuedAt))
}

export function useActorBadges(did: string | undefined) {
  return useQuery({
    queryKey: ['sports-badges', did],
    enabled: IS_WEB && !!did,
    staleTime: 5 * 60e3,
    retry: false,
    queryFn: async ({signal}) =>
      toProfileBadges(
        await sportsIndexCall<ActorBadges>(
          'com.professorbutts.sports.getActorBadges',
          {actor: did!},
          signal,
        ),
      ),
  })
}
