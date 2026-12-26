import {type StyleProp, type TextStyle} from 'react-native'
import {type PathProps} from 'react-native-svg'

import {APP_NAME} from '#/lib/brand'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

/** How wide the name is for each unit of font size. */
const EMS = 8.2

/** The app's name as large as fits in `width`. */
export function Logotype({
  fill,
  width = 32,
  style,
}: {
  fill?: PathProps['fill']
  width?: number
  style?: StyleProp<TextStyle>
}) {
  const t = useTheme()
  const fontSize = width / EMS
  return (
    <Text
      numberOfLines={1}
      allowFontScaling={false}
      style={[
        a.font_bold,
        a.text_center,
        {
          width,
          fontSize,
          lineHeight: fontSize * 1.25,
          letterSpacing: 0, // small text is set wider, and the name was cut
          color: typeof fill === 'string' ? fill : t.atoms.text.color,
        },
        style,
      ]}>
      {APP_NAME}
    </Text>
  )
}
