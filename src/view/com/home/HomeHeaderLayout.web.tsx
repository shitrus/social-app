import {type JSX} from 'react'
import {View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'

import {HITSLOP_10} from '#/lib/constants'
import {useSession} from '#/state/session'
import {useShellHeaderLayout} from '#/state/shell/shell-layout'
import {HomeHeaderLayoutMobile} from '#/view/com/home/HomeHeaderLayoutMobile'
import {Logo} from '#/view/icons/Logo'
import {useLogoVariant} from '#/view/icons/useLogoVariant'
import {atoms as a, useBreakpoints, useGutters, useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {Hashtag_Stroke2_Corner0_Rounded as FeedsIcon} from '#/components/icons/Hashtag'
import {Trophy_Filled_Corner0_Rounded as TrophyIcon} from '#/components/icons/Trophy'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {useAnalytics} from '#/analytics'
import {useSportsColumnFits} from '#/features/sports/column/layout'
import {
  setSportsColumnOpen,
  useSportsColumnOpen,
} from '#/features/sports/column/state'

export function HomeHeaderLayout(props: {
  children: React.ReactNode
  tabBarAnchor: JSX.Element | null | undefined
}) {
  const {gtMobile} = useBreakpoints()
  if (!gtMobile) {
    return <HomeHeaderLayoutMobile {...props} />
  } else {
    return <HomeHeaderLayoutDesktopAndTablet {...props} />
  }
}

function HomeHeaderLayoutDesktopAndTablet({
  children,
  tabBarAnchor,
}: {
  children: React.ReactNode
  tabBarAnchor: JSX.Element | null | undefined
}) {
  const t = useTheme()
  const {onLayout} = useShellHeaderLayout()
  const {hasSession} = useSession()
  const {_} = useLingui()
  const ax = useAnalytics()
  const logoVariant = useLogoVariant()
  const gutters = useGutters([0, 'base'])
  // The Sports column's on/off switch, beside the feeds button, only where the column can show (Cyrus 2026-12-08)
  const sportsFits = useSportsColumnFits()
  const sportsOpen = useSportsColumnOpen()

  return (
    <>
      {hasSession && (
        <Layout.Center>
          <View
            style={[a.flex_row, a.align_center, gutters, a.pt_md, t.atoms.bg]}>
            <View style={{width: sportsFits ? 72 : 34}} />
            <View style={[a.flex_1, a.align_center, a.justify_center]}>
              <Logo width={logoVariant === 'kawaii' ? 60 : 28} />
            </View>
            {sportsFits ? (
              <Button
                label={
                  sportsOpen
                    ? _(msg`Hide the Sports column`)
                    : _(msg`Show the Sports column`)
                }
                hitSlop={HITSLOP_10}
                size="small"
                variant="ghost"
                color={sportsOpen ? 'primary' : 'secondary'}
                shape="square"
                onPress={() => setSportsColumnOpen(!sportsOpen)}
                style={[a.justify_center]}>
                <ButtonIcon icon={TrophyIcon} size="lg" />
              </Button>
            ) : null}
            <Link
              to="/feeds"
              hitSlop={HITSLOP_10}
              label={_(msg`View your feeds and explore more`)}
              size="small"
              variant="ghost"
              color="secondary"
              shape="square"
              onPress={() => {
                ax.metric('nav:click', {item: 'feeds', surface: 'topBar'})
              }}
              style={[a.justify_center]}>
              <ButtonIcon icon={FeedsIcon} size="lg" />
            </Link>
          </View>
        </Layout.Center>
      )}
      {tabBarAnchor}
      <Layout.Center
        style={[a.sticky, a.z_10, a.align_center, t.atoms.bg, {top: 0}]}
        onLayout={onLayout}>
        {children}
      </Layout.Center>
    </>
  )
}
