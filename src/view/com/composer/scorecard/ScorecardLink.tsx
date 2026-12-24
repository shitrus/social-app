import {useEffect} from 'react'
import {View} from 'react-native'
import {type UriString} from '@atproto/lex'

import {useNonReactiveCallback} from '#/lib/hooks/useNonReactiveCallback'
import {parseScorecardUrl, prepareScorecard} from '#/lib/scorecard'
import {logger} from '#/logger'
import {usePdsClient, useSession} from '#/state/session'
import {ExternalEmbedRemoveBtn} from '#/view/com/composer/ExternalEmbedRemoveBtn'
import {
  type EmbedDraft,
  type PostAction,
} from '#/view/com/composer/state/composer'
import {atoms as a, useTheme} from '#/alf'
import {Loader} from '#/components/Loader'
import {IS_WEB} from '#/env'

/** How long a scoreboard may take before the post gets the plain link card. */
const TIMEOUT = 8e3

/**
 * The post's link while its scoreboard is still to come: a card link that was
 * pasted, came with a compose link or was saved in a draft, on a post that can
 * take a scoreboard. The post waits for it.
 */
export function getPendingCardLink(embed: EmbedDraft, hasPoll: boolean) {
  const {link, media, quote, scorecard} = embed
  if (!IS_WEB || !link || link.plain) return
  if (media || quote || scorecard || hasPoll) return
  return parseScorecardUrl(link.uri) && link.uri
}

/**
 * Fetches the scoreboard of a card link, behind the placeholder that other
 * links have while they load.
 */
export function ScorecardLink({
  uri,
  dispatch,
}: {
  uri: UriString
  dispatch: (action: PostAction) => void
}) {
  const t = useTheme()
  const client = usePdsClient()
  const {currentAccount} = useSession()

  const prepare = useNonReactiveCallback((signal: AbortSignal) =>
    prepareScorecard(
      parseScorecardUrl(uri)!,
      {client, did: currentAccount!.did},
      signal,
    ),
  )

  useEffect(() => {
    const ac = new AbortController()
    const keepPlainLink = (reason: unknown) => {
      if (ac.signal.aborted) return
      ac.abort()
      logger.warn('composer: scorecard link', {safeMessage: String(reason)})
      dispatch({type: 'embed_keep_plain_link'})
    }
    const timer = setTimeout(() => keepPlainLink('timeout'), TIMEOUT)
    prepare(ac.signal).then(scorecard => {
      if (ac.signal.aborted) return
      dispatch({type: 'embed_add_scorecard', scorecard, fromLink: uri})
    }, keepPlainLink)
    return () => {
      clearTimeout(timer)
      ac.abort()
    }
  }, [uri, dispatch, prepare])

  return (
    <View style={[a.relative, a.mt_lg, a.mb_xl]}>
      <View
        testID="composerScorecardLoading"
        style={[
          a.rounded_sm,
          a.border,
          a.align_center,
          a.justify_center,
          a.py_5xl,
          t.atoms.bg_contrast_25,
          t.atoms.border_contrast_medium,
        ]}>
        <Loader size="xl" />
      </View>
      <ExternalEmbedRemoveBtn
        onRemove={() => dispatch({type: 'embed_remove_link'})}
      />
    </View>
  )
}
