import {forwardRef} from 'react'
import {type TextProps} from 'react-native'
import Svg, {
  Circle,
  Path,
  type PathProps,
  Rect,
  type SvgProps,
} from 'react-native-svg'

import {flatten} from '#/alf'

type Props = {
  /** Kept for callers: this app has one mark. */
  allowVariants?: boolean
  /** Kept for callers: the mark has its own colors. */
  fill?: PathProps['fill']
  style?: TextProps['style']
} & Omit<SvgProps, 'style'>

/** This app's mark, the live score tile. */
export const Logo = forwardRef(function LogoImpl(
  {allowVariants: _, fill: __, style, ...rest}: Props,
  ref,
) {
  // @ts-expect-error it's fiiiiine
  const size = parseInt(rest.width || 32, 10)

  return (
    <Svg
      fill="none"
      // @ts-expect-error it's fiiiiine
      ref={ref}
      viewBox="0 0 512 512"
      {...rest}
      style={[{width: size, height: size}, flatten(style)]}>
      <Rect width={512} height={512} rx={112} fill="#0b1222" />
      <Rect
        x={72}
        y={150}
        width={368}
        height={232}
        rx={32}
        fill="#111a2e"
        stroke="#ef4444"
        strokeWidth={7}
      />
      <Path d="M100 284h312" stroke="#1e293b" strokeWidth={4} />
      <Rect x={100} y={178} width={96} height={16} rx={8} fill="#fbbf24" />
      <Circle cx={404} cy={186} r={12} fill="#ef4444" />
      <Circle cx={138} cy={244} r={26} fill="#fbbf24" />
      <Rect x={186} y={229} width={104} height={30} rx={15} fill="#e2e8f0" />
      <Path
        fill="#ffffff"
        d="M335 258.6L356.8 258.6L356.8 268L320.8 268L320.8 258.6L338.8 242.6Q341.3 240.4 342.4 238.3Q343.6 236.3 343.6 234Q343.6 230.5 341.3 228.4Q338.9 226.3 335 226.3Q332 226.3 328.5 227.5Q324.9 228.8 320.9 231.3L320.9 220.5Q325.2 219 329.4 218.3Q333.6 217.5 337.7 217.5Q346.6 217.5 351.5 221.4Q356.4 225.4 356.4 232.4Q356.4 236.4 354.4 239.9Q352.3 243.4 345.6 249.3ZM387.7 229L373.7 249.7L387.7 249.7ZM385.6 218.4L399.8 218.4L399.8 249.7L406.9 249.7L406.9 259L399.8 259L399.8 268L387.7 268L387.7 259L365.7 259L365.7 248Z"
      />
      <Circle cx={138} cy={324} r={26} fill="#38bdf8" />
      <Rect x={186} y={309} width={104} height={30} rx={15} fill="#64748b" />
      <Path
        fill="#64748b"
        d="M323.3 339.2L334.6 339.2L334.6 307.1L323 309.5L323 300.8L334.6 298.4L346.7 298.4L346.7 339.2L358 339.2L358 348L323.3 348ZM367.2 298.4L404.6 298.4L404.6 305.6L385.3 348L372.8 348L391.1 307.8L367.2 307.8Z"
      />
    </Svg>
  )
})
