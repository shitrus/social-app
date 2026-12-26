import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import {useCloseAllActiveElements} from '#/state/util'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'

/** Where a visitor's teams would be. */
export function SignInForTeams() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {requestSwitchToAccount} = useLoggedOutViewControls()
  const closeAllActiveElements = useCloseAllActiveElements()
  return (
    <View style={[a.gap_sm, a.align_start]}>
      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
        <Trans>Sign in to follow teams.</Trans>
      </Text>
      <Button
        label={l`Sign in`}
        size="small"
        variant="solid"
        color="primary"
        onPress={() => {
          closeAllActiveElements()
          requestSwitchToAccount({requestedAccount: 'none'})
        }}>
        <ButtonText>
          <Trans>Sign in</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
