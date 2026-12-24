import {type StyleProp, type ViewStyle} from 'react-native'
import {ModerationUI} from '@bsky/sdk/moderation'

import {toNiceDomain} from '#/lib/strings/url-helpers'
import {type ComposerOptsPostRef} from '#/state/shell/composer'
import {atoms as a, useTheme} from '#/alf'
import {ContentHider} from '#/components/moderation/ContentHider'
import {Text} from '#/components/Typography'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {SPOILER_LABELER_DID} from './spoilerLabels'

/**
 * The text and pictures of the post being replied to, in the composer. A post
 * that spoiler mode covers stays covered here, as it does when it's quoted. A
 * post that is only a link card or a scoreboard shows the card's title.
 */
export function ReplyToContent({
  replyTo,
  style,
  children,
}: {
  replyTo: ComposerOptsPostRef
  style?: StyleProp<ViewStyle>
  children: React.ReactNode
}) {
  const t = useTheme()
  const {embed, moderation, text} = replyTo

  // Only our labeler covers here, Bluesky's own labels don't
  const cover = new ModerationUI()
  cover.blurs =
    moderation
      ?.ui('contentList')
      .blurs.filter(
        cause =>
          cause.type === 'label' && cause.label.src === SPOILER_LABELER_DID,
      ) ?? []

  const card =
    !text.trim() && bsky.isType(app.bsky.embed.external.view, embed)
      ? embed.external
      : undefined

  return (
    <ContentHider
      modui={cover}
      style={!cover.blur && style}
      childContainerStyle={style}>
      {card ? (
        <Text
          numberOfLines={1}
          style={[
            a.flex_1,
            a.text_md,
            a.leading_snug,
            t.atoms.text_contrast_high,
          ]}>
          {card.title || toNiceDomain(card.uri)}
        </Text>
      ) : (
        children
      )}
    </ContentHider>
  )
}
