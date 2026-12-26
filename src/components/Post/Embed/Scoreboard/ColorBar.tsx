import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {getTeamColor, isColorLost} from './utils'

/**
 * A team's color beside its name. One that can't be told from the theme's
 * background (black on dark, white on light) gets a thin outline.
 */
export function ColorBar({
  team,
  fallback,
  width,
  height,
}: {
  team: {color?: string}
  /** For a team without a color. */
  fallback: string
  width: number
  height: number
}) {
  const t = useTheme()
  const color = getTeamColor(team)
  return (
    <View
      style={[
        a.rounded_full,
        {width, height, backgroundColor: color ?? fallback},
        color &&
          isColorLost(color, t.palette.contrast_0) && {
            outlineWidth: 1,
            outlineStyle: 'solid',
            outlineColor: t.palette.contrast_400,
          },
      ]}
    />
  )
}
