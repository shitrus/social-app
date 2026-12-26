import {View} from 'react-native'
import {Trans} from '@lingui/react/macro'

import {useViewportZoomLock} from '#/lib/hooks/useViewportZoomLock'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {SportsPanel} from './SportsPanel'

/** The Sports panel as a full screen, for layouts without a right column. */
export function SportsScreen() {
  useViewportZoomLock()
  return (
    <Layout.Screen>
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Sports</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.p_lg]}>
          <SportsPanel />
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
