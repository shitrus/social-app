import {type PathProps} from 'react-native-svg'

import {LogomarkWithType} from '#/view/icons/LogomarkWithType'

export function Full({
  width,
  textFill,
}: {
  width?: number
  markFill?: PathProps['fill']
  textFill?: PathProps['fill']
}) {
  return <LogomarkWithType width={width} fill={textFill} />
}
