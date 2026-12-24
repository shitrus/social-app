import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {type GameState, getSets} from './gameState'

/**
 * One side's games in each set of a tennis match, in columns that line up with
 * the other side's row: "6 7 6", a tiebreak's points small beside the set.
 */
export function SetScores({
  game,
  side,
  small = false,
}: {
  game: GameState
  side: 'home' | 'away'
  /** For the panel's one-line rows. */
  small?: boolean
}) {
  const t = useTheme()
  const other = side === 'home' ? 'away' : 'home'
  const sets = getSets(game)
  if (!sets.length) return null
  return (
    <View style={[a.flex_row, a.align_center]}>
      {sets.map((s, i) => {
        const tiebreak = side === 'home' ? s.homeTiebreak : s.awayTiebreak
        const won = s[side] > s[other]
        return (
          <Text
            key={i}
            style={[
              small ? a.text_xs : a.text_sm,
              won ? a.font_semi_bold : t.atoms.text_contrast_medium,
              {
                width: (small ? 13 : 17) + (hasTiebreak(s) ? 9 : 0),
                fontVariant: ['tabular-nums'],
              },
            ]}>
            {s[side]}
            {tiebreak != null ? (
              <Text
                style={[
                  {fontSize: 9, lineHeight: 10, verticalAlign: 'top'},
                  t.atoms.text_contrast_medium,
                ]}>
                {tiebreak}
              </Text>
            ) : null}
          </Text>
        )
      })}
    </View>
  )
}

function hasTiebreak(s: ReturnType<typeof getSets>[number]) {
  return s.decider || s.homeTiebreak != null
}
