/*
 * Saving spoiler mode settings to the account (com.professorbutts.sports.spoilers, rkey self). The rules
 * live in spoilerRules.ts.
 */

import {useCallback} from 'react'
import {useQueryClient} from '@tanstack/react-query'

import {RQKEY_ROOT as POST_FEED_KEY} from '#/state/queries/post-feed'
import {postThreadQueryKeyRoot} from '#/state/queries/usePostThread/types'
import {usePdsClient, useSession} from '#/state/session'
import {com} from '#/lexicons'
import {SPOILERS} from './spoilerRules'
import {setSpoilerSettings, type SpoilerSettings} from './state'

/** Saves settings to this device and the account, then reloads feeds and threads so covers follow. */
export function useSaveSpoilerSettings() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const queryClient = useQueryClient()
  return useCallback(
    async (next: SpoilerSettings) => {
      setSpoilerSettings(next)
      void queryClient.invalidateQueries({queryKey: [POST_FEED_KEY]})
      void queryClient.invalidateQueries({queryKey: [postThreadQueryKeyRoot]})
      const did = currentAccount?.did
      if (!did) return
      await client.call(com.atproto.repo.putRecord, {
        repo: did,
        collection: SPOILERS,
        rkey: 'self',
        record: {
          $type: SPOILERS,
          mode: next.mode,
          games: next.games.slice(-200),
          updatedAt: new Date().toISOString(),
        },
        validate: false,
      })
    },
    [client, currentAccount?.did, queryClient],
  )
}
