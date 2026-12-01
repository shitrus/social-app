import {View} from 'react-native'
import {Image} from 'expo-image'

import {type ScorecardAttachment} from '#/lib/scorecard'
import {ExternalEmbedRemoveBtn} from '#/view/com/composer/ExternalEmbedRemoveBtn'
import {atoms as a, useTheme} from '#/alf'
import {ScoreboardEmbed} from '#/components/Post/Embed/Scoreboard'
import {SCOREBOARD_FIELD} from '#/components/Post/Embed/Scoreboard/types'
import {getScoreboardAttachment} from '#/components/Post/Embed/Scoreboard/utils'
import {Text} from '#/components/Typography'

/**
 * The scorecard attached to a draft post, with a button to remove it. Drawn as the same live card readers see
 * (Cyrus 2026-12-01); the card picture is only the fallback while the game record can't be read.
 */
export function ScorecardPreview({
  scorecard,
  onRemove,
}: {
  scorecard: ScorecardAttachment
  onRemove: () => void
}) {
  const attachment = getScoreboardAttachment({
    [SCOREBOARD_FIELD]: scorecard.scoreboard,
  })
  const picture = <ScorecardPicture scorecard={scorecard} onRemove={onRemove} />
  if (!attachment) return picture
  return (
    <View testID="composerScorecard" style={[a.relative, a.mt_lg]}>
      <ScoreboardEmbed
        attachment={attachment}
        link={{
          $type: 'app.bsky.embed.external#viewExternal',
          uri: scorecard.external.uri as `${string}:${string}`,
          title: scorecard.external.title,
          description: scorecard.external.description,
        }}
        fallback={picture}
      />
      <ExternalEmbedRemoveBtn onRemove={onRemove} />
    </View>
  )
}

function ScorecardPicture({
  scorecard,
  onRemove,
}: {
  scorecard: ScorecardAttachment
  onRemove: () => void
}) {
  const t = useTheme()
  return (
    <View
      testID="composerScorecard"
      style={[
        a.relative,
        a.mt_lg,
        a.rounded_md,
        a.overflow_hidden,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <Image
        source={{uri: scorecard.imageUrl}}
        accessibilityIgnoresInvertColors
        accessibilityLabel={scorecard.scoreboard.alt}
        accessibilityHint=""
        alt={scorecard.scoreboard.alt}
        style={[a.w_full, {aspectRatio: 1200 / 630}]}
        contentFit="cover"
      />
      <View style={[a.px_md, a.py_sm, a.gap_2xs]}>
        <Text style={[a.text_sm, a.font_semi_bold]} numberOfLines={1}>
          {scorecard.external.title}
        </Text>
        <Text
          style={[a.text_xs, t.atoms.text_contrast_medium]}
          numberOfLines={2}>
          {scorecard.scoreboard.alt}
        </Text>
      </View>
      <ExternalEmbedRemoveBtn onRemove={onRemove} />
    </View>
  )
}
