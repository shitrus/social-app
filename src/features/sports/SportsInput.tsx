import {TextInput, type TextInputProps} from 'react-native'

import {
  applyFonts,
  atoms as a,
  flatten,
  type MutableTextStyle,
  type TextStyleProp,
  useAlf,
  useTheme,
} from '#/alf'

/** A small text field in the app's own font. On iPhones SportsScreen keeps the page from zooming in on it. */
export function SportsInput({
  style,
  ...rest
}: Omit<TextInputProps, 'style'> &
  TextStyleProp & {ref?: React.Ref<React.ComponentRef<typeof TextInput>>}) {
  const t = useTheme()
  const {fonts} = useAlf()
  const flat: MutableTextStyle = {
    ...flatten([
      a.text_sm,
      a.rounded_sm,
      a.border,
      a.px_sm,
      a.py_xs,
      t.atoms.text,
      t.atoms.border_contrast_low,
      style,
    ]),
  }
  applyFonts(flat, fonts.family)
  if (flat.fontSize)
    flat.fontSize = Math.round(flat.fontSize * fonts.scaleMultiplier)
  return (
    <TextInput
      accessibilityHint=""
      placeholderTextColor={t.atoms.text_contrast_low.color}
      {...rest}
      style={flat}
    />
  )
}
