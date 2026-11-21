/*
 * The Sports feed column: a second feed column on wide desktop web, between
 * the center column and the right sidebar, on every screen but Messages.
 * Shows the "Live sports" or "My teams" feed with the app's own PostFeed, so
 * posts and scoreboard embeds look the same as in the main feed.
 */

import {useCallback, useEffect, useRef} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {FeedFeedbackProvider, useFeedFeedback} from '#/state/feed-feedback'
import {type FeedDescriptor} from '#/state/queries/post-feed'
import {useSession} from '#/state/session'
import {PostFeed} from '#/view/com/posts/PostFeed'
import {ErrorBoundary} from '#/view/com/util/ErrorBoundary'
import {type ListMethods} from '#/view/com/util/List'
import {SplitViewProvider} from '#/screens/Messages/components/splitView/context'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/TimesLarge'
import {Trophy_Filled_Corner0_Rounded as TrophyIcon} from '#/components/icons/Trophy'
import {Text} from '#/components/Typography'
import {
  applySportsColumnLayout,
  SHIFTED_CENTER,
  SPORTS_COLUMN_WIDTH,
} from './const'
import {useSportsColumnVisible} from './layout'
import {
  setSportsColumnFeed,
  setSportsColumnOpen,
  SPORTS_FEEDS,
  type SportsFeedKey,
  useSportsColumnFeed,
} from './state'

const POLL_INTERVAL = 60e3

export function SportsFeedColumn({routeName}: {routeName: string}) {
  const visible = useSportsColumnVisible(routeName)

  useEffect(() => {
    applySportsColumnLayout(visible)
    return () => applySportsColumnLayout(false)
  }, [visible])

  if (!visible) return null
  return <SportsFeedColumnInner />
}

function SportsFeedColumnInner() {
  const t = useTheme()
  const {t: l} = useLingui()
  const feedKey = useSportsColumnFeed()
  const scrollElRef = useRef<ListMethods>(null)

  const scrollToTop = useCallback(() => {
    scrollElRef.current?.scrollToOffset({animated: true, offset: 0})
  }, [])

  return (
    <View
      role="complementary"
      aria-label={l`Sports feed`}
      style={[
        a.fixed,
        a.top_0,
        a.border_r,
        t.atoms.bg,
        t.atoms.border_contrast_low,
        web({
          // just right of the center column's right border
          left: `calc(${SHIFTED_CENTER} + 301px)`,
          width: SPORTS_COLUMN_WIDTH,
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          ...a.scrollbar_offset,
        }),
      ]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_sm,
          a.px_md,
          a.py_sm,
          a.border_b,
          t.atoms.border_contrast_low,
        ]}>
        <Button
          label={l`Scroll the sports feed to the top`}
          size="small"
          variant="ghost"
          color="secondary"
          style={[a.px_xs]}
          onPress={scrollToTop}>
          <ButtonIcon icon={TrophyIcon} />
          <ButtonText style={[a.text_md, a.font_bold, t.atoms.text]}>
            <Trans>Sports</Trans>
          </ButtonText>
        </Button>
        <View style={[a.flex_1, a.flex_row, a.gap_xs, a.justify_end]}>
          <FeedTab
            feedKey="live"
            active={feedKey === 'live'}
            label={l`Live`}
          />
          <FeedTab
            feedKey="myteams"
            active={feedKey === 'myteams'}
            label={l`My teams`}
          />
        </View>
        <Button
          label={l`Close the sports feed column`}
          size="small"
          variant="ghost"
          color="secondary"
          shape="round"
          onPress={() => setSportsColumnOpen(false)}>
          <ButtonIcon icon={TimesIcon} />
        </Button>
      </View>
      <View style={[a.flex_1, {minHeight: 0}]}>
        <ErrorBoundary renderError={() => <ColumnError />}>
          <SportsFeed
            key={feedKey}
            feedKey={feedKey}
            scrollElRef={scrollElRef}
          />
        </ErrorBoundary>
      </View>
    </View>
  )
}

function FeedTab({
  feedKey,
  active,
  label,
}: {
  feedKey: SportsFeedKey
  active: boolean
  label: string
}) {
  return (
    <Button
      label={label}
      size="tiny"
      variant={active ? 'solid' : 'ghost'}
      color={active ? 'primary' : 'secondary'}
      shape="rectangular"
      aria-pressed={active}
      onPress={() => setSportsColumnFeed(feedKey)}>
      <ButtonText>{label}</ButtonText>
    </Button>
  )
}

function SportsFeed({
  feedKey,
  scrollElRef,
}: {
  feedKey: SportsFeedKey
  scrollElRef: React.RefObject<ListMethods | null>
}) {
  const {hasSession} = useSession()
  const feedFeedback = useFeedFeedback(undefined, hasSession)
  const feed: FeedDescriptor = `feedgen|${SPORTS_FEEDS[feedKey]}`

  const renderEmptyState = useCallback(
    () => <EmptyState feedKey={feedKey} />,
    [feedKey],
  )

  return (
    // Inside a split-view context the list scrolls on its own, not the window
    <SplitViewProvider side="right">
      <FeedFeedbackProvider value={feedFeedback}>
        <PostFeed
          testID={`sportsColumnFeed-${feedKey}`}
          style={[a.flex_1, {minHeight: 0}]}
          enabled
          feed={feed}
          pollInterval={POLL_INTERVAL}
          scrollElRef={scrollElRef}
          renderEmptyState={renderEmptyState}
          headerOffset={0}
        />
      </FeedFeedbackProvider>
    </SplitViewProvider>
  )
}

function EmptyState({feedKey}: {feedKey: SportsFeedKey}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View style={[a.p_xl, a.gap_md, a.align_center]}>
      {feedKey === 'live' ? (
        <>
          <Text style={[a.text_md, a.font_bold, a.text_center]}>
            <Trans>No games live right now</Trans>
          </Text>
          <Text
            style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
            <Trans>Posts about games in progress show up here.</Trans>
          </Text>
          <Button
            label={l`Show My teams`}
            size="small"
            variant="solid"
            color="secondary"
            onPress={() => setSportsColumnFeed('myteams')}>
            <ButtonText>
              <Trans>Show My teams</Trans>
            </ButtonText>
          </Button>
        </>
      ) : (
        <>
          <Text style={[a.text_md, a.font_bold, a.text_center]}>
            <Trans>Nothing from your teams yet</Trans>
          </Text>
          <Text
            style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
            <Trans>
              Add teams in the Sports panel and their posts show up here.
            </Trans>
          </Text>
        </>
      )}
    </View>
  )
}

function ColumnError() {
  const t = useTheme()
  return (
    <View style={[a.p_xl, a.align_center]}>
      <Text style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
        <Trans>The sports feed couldn't load. Try reloading the page.</Trans>
      </Text>
    </View>
  )
}
