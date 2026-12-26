/*
 * "Badges" row in the profile header: round art for each contest award the
 * person has won, newest first. Each opens its badge page in a new tab.
 * Renders nothing while loading, on error, or when there are no awards.
 */
import {Linking, Pressable, View} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {type ProfileBadge, useActorBadges} from './useActorBadges'

const ART = 40
const MAX_SHOWN = 6
const ITEM_WIDTH = 64

export function ProfileBadges({did}: {did: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {data} = useActorBadges(did)
  if (!data?.length) return null

  const shown = data.slice(0, MAX_SHOWN)
  const more = data.length - shown.length

  return (
    <View style={[a.gap_xs]}>
      <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
        {l`Badges`}
      </Text>
      <View style={[a.flex_row, a.flex_wrap, a.align_start, a.gap_sm]}>
        {shown.map(b => (
          <BadgeItem key={b.uri} badge={b} />
        ))}
        {more > 0 && (
          <View
            accessible
            accessibilityLabel={l`${more} more badges`}
            accessibilityHint=""
            style={[
              a.align_center,
              a.justify_center,
              a.rounded_full,
              t.atoms.bg_contrast_50,
              {width: ART, height: ART},
            ]}>
            <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
              +{more}
            </Text>
          </View>
        )}
      </View>
    </View>
  )
}

function BadgeItem({badge}: {badge: ProfileBadge}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={badge.alt}
      accessibilityHint={l`Opens the badge page in a new tab`}
      onPress={() => void Linking.openURL(badge.pageUrl)}
      // @ts-expect-error web-only, shown on hover (style.css)
      dataSet={{tooltip: badge.title}}
      style={[a.align_center, a.gap_2xs, {width: ITEM_WIDTH}]}>
      {({hovered, pressed}: {hovered?: boolean; pressed: boolean}) => (
        <>
          <Image
            source={{uri: badge.imageUrl}}
            alt={badge.alt}
            accessibilityLabel={badge.alt}
            accessibilityIgnoresInvertColors
            style={[
              a.rounded_full,
              t.atoms.bg_contrast_50,
              {
                width: ART,
                height: ART,
                borderWidth: 1,
                borderColor: t.atoms.border_contrast_low.borderColor,
                opacity: pressed ? 0.7 : hovered ? 0.85 : 1,
              },
            ]}
          />
          <Text
            numberOfLines={2}
            style={[
              a.text_2xs,
              a.text_center,
              a.w_full,
              t.atoms.text_contrast_medium,
            ]}>
            {badge.title}
          </Text>
        </>
      )}
    </Pressable>
  )
}
