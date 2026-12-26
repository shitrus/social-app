import {type StyleProp, View, type ViewStyle} from 'react-native'
import {type PathProps} from 'react-native-svg'

import {Logo} from '#/view/icons/Logo'
import {Logotype} from '#/view/icons/Logotype'
import {atoms as a} from '#/alf'

export function LogomarkWithType({
  fill,
  width = 32,
  style,
}: {
  fill?: PathProps['fill']
  width?: number
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[a.flex_row, a.align_center, {width}, style]}>
      <Logo width={width * 0.22} />
      <Logotype width={width * 0.78} fill={fill} />
    </View>
  )
}
