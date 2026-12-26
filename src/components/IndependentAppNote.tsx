import {Trans} from '@lingui/react/macro'

import {APP_NAME} from '#/lib/brand'
import {type TextStyleProp, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

/** Says who makes this app. Shown on the welcome, sign-in and about screens. */
export function IndependentAppNote({style}: TextStyleProp) {
  const t = useTheme()
  return (
    <Text style={[t.atoms.text_contrast_medium, style]}>
      <Trans>
        {APP_NAME} is an independent app that works with Bluesky accounts and is
        not made by Bluesky.
      </Trans>
    </Text>
  )
}
