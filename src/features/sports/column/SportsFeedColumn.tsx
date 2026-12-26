/*
 * The Sports feed column: a second feed column on wide desktop web, between
 * the center column and the right sidebar, on every screen but Messages.
 * Shows the "Live sports" or "My teams" feed with the app's own PostFeed, so
 * posts and scoreboard embeds look the same as in the main feed.
 */

import {useCallback, useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {errorText} from '#/lib/scorecard'
import {type FeedDescriptor} from '#/state/queries/post-feed'
import {useSession} from '#/state/session'
import {PostFeed} from '#/view/com/posts/PostFeed'
import {ErrorBoundary} from '#/view/com/util/ErrorBoundary'
import {type ListMethods} from '#/view/com/util/List'
import {SplitViewProvider} from '#/screens/Messages/components/splitView/context'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/TimesLarge'
import {Trophy_Filled_Corner0_Rounded as TrophyIcon} from '#/components/icons/Trophy'
import {NewPostsPill} from '#/components/NewPostsPill'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {FeedFeedbackProvider, useFeedFeedback} from '#/features/feedFeedback'
import {usePanelLive} from '../api'
import {useFavoriteActions, useFavoritesSync, useTeamName} from '../favorites'
import {SignInForTeams} from '../SignInForTeams'
import {SpoilerModeMenu} from '../SpoilerToggle'
import {AddTeam} from '../SportsPanel'
import {type FavoriteTeam, useFavoriteTeams} from '../state'
import {InSportsColumnContext} from '../WatchersRow'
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
import {useNewPosts} from './useNewPosts'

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
  const [adding, setAdding] = useState(false)
  const {hasSession} = useSession()
  // pull the account's #favorites list into the shared cache (once per
  // account; the Sports panel does the same when it's open)
  useFavoritesSync()

  const openAddTeam = useCallback(() => {
    setSportsColumnFeed('myteams')
    setAdding(true)
  }, [])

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
          <FeedTab feedKey="live" active={feedKey === 'live'} label={l`Live`} />
          <FeedTab
            feedKey="myteams"
            active={feedKey === 'myteams'}
            label={l`My teams`}
          />
        </View>
        <SpoilerModeMenu />
        {hasSession ? (
          <Button
            label={l`Add a team to My teams`}
            size="small"
            variant="ghost"
            color="secondary"
            shape="round"
            onPress={openAddTeam}>
            <ButtonIcon icon={PlusIcon} />
          </Button>
        ) : null}
        {/* An X to close the column (Cyrus 2026-12-16: "third column needs to have an x on it so i can close it");
            the left nav's Sports, or the trophy by the feeds button, opens it again */}
        <Button
          label={l`Close the Sports column`}
          size="small"
          variant="ghost"
          color="secondary"
          shape="round"
          onPress={() => setSportsColumnOpen(false)}>
          <ButtonIcon icon={TimesIcon} />
        </Button>
      </View>
      {feedKey === 'myteams' && hasSession ? (
        <MyTeamsBar adding={adding} setAdding={setAdding} />
      ) : null}
      <View style={[a.flex_1, a.overflow_hidden, {minHeight: 0}]}>
        <ErrorBoundary renderError={() => <ColumnError />}>
          {feedKey === 'myteams' && !hasSession ? (
            <View style={[a.p_xl]}>
              <SignInForTeams />
            </View>
          ) : (
            <SportsFeed
              key={feedKey}
              feedKey={feedKey}
              scrollElRef={scrollElRef}
              onAddTeam={hasSession ? openAddTeam : undefined}
            />
          )}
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

/**
 * The My teams strip: your teams as chips (x removes one) and an Add team
 * search. Uses the Sports panel's own favorites cache and add/remove, so the
 * panel, this strip and the account's #favorites list stay in step.
 */
function MyTeamsBar({
  adding,
  setAdding,
}: {
  adding: boolean
  setAdding: (v: boolean) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const favorites = useFavoriteTeams(currentAccount?.did)
  const actions = useFavoriteActions()
  return (
    <View
      style={[
        a.px_md,
        a.py_sm,
        a.gap_sm,
        a.border_b,
        t.atoms.border_contrast_low,
      ]}>
      <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_xs]}>
        {favorites.map(f => (
          <TeamChip
            key={`${f.league}:${f.team}`}
            fav={f}
            onRemove={() =>
              void actions
                .remove(f)
                .catch(e => Toast.show(errorText(e), {type: 'error'}))
            }
          />
        ))}
        <Button
          label={adding ? l`Done adding teams` : l`Add a team`}
          size="tiny"
          variant={adding ? 'solid' : 'outline'}
          color="primary"
          shape="rectangular"
          onPress={() => setAdding(!adding)}>
          {adding ? null : <ButtonIcon icon={PlusIcon} size="xs" />}
          <ButtonText>{adding ? l`Done` : l`Add team`}</ButtonText>
        </Button>
      </View>
      {adding ? <AddTeam favorites={favorites} focus /> : null}
    </View>
  )
}

function TeamChip({fav, onRemove}: {fav: FavoriteTeam; onRemove: () => void}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const name = useTeamName(fav)
  const league = fav.league.toUpperCase()
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.rounded_full,
        a.border,
        a.pl_sm,
        t.atoms.border_contrast_medium,
      ]}>
      <Text style={[a.text_xs, a.font_semi_bold]} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[a.text_xs, a.pl_xs, t.atoms.text_contrast_medium]}>
        {league}
      </Text>
      <Button
        label={l`Remove ${name} (${league}) from my teams`}
        size="tiny"
        variant="ghost"
        color="secondary"
        shape="round"
        onPress={onRemove}>
        <ButtonIcon icon={TimesIcon} size="xs" />
      </Button>
    </View>
  )
}

function SportsFeed({
  feedKey,
  scrollElRef,
  onAddTeam,
}: {
  feedKey: SportsFeedKey
  scrollElRef: React.RefObject<ListMethods | null>
  onAddTeam?: () => void
}) {
  const {hasSession} = useSession()
  const feedFeedback = useFeedFeedback(undefined, hasSession, 'feed')
  const feed: FeedDescriptor = `feedgen|${SPORTS_FEEDS[feedKey]}`
  const {hasNew, loadNew, feedProps} = useNewPosts(feed, scrollElRef)

  const renderEmptyState = useCallback(
    () => <EmptyState feedKey={feedKey} onAddTeam={onAddTeam} />,
    [feedKey, onAddTeam],
  )

  return (
    // Inside a split-view context the list scrolls on its own, not the window
    <SplitViewProvider side="right">
      <FeedFeedbackProvider value={feedFeedback}>
        <InSportsColumnContext.Provider value={true}>
          <PostFeed
            testID={`sportsColumnFeed-${feedKey}`}
            style={[a.flex_1, {minHeight: 0}]}
            enabled
            feed={feed}
            pollInterval={POLL_INTERVAL}
            {...feedProps}
            scrollElRef={scrollElRef}
            renderEmptyState={renderEmptyState}
            headerOffset={0}
          />
          <NewPostsPill
            visible={hasNew}
            onPress={loadNew}
            style={[a.absolute, a.z_10, {top: 12, left: 0, right: 0}]}
          />
        </InSportsColumnContext.Provider>
      </FeedFeedbackProvider>
    </SplitViewProvider>
  )
}

function EmptyState({
  feedKey,
  onAddTeam,
}: {
  feedKey: SportsFeedKey
  onAddTeam?: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const hasTeams = useFavoriteTeams(currentAccount?.did).length > 0
  return (
    <View style={[a.p_xl, a.gap_md, a.align_center]}>
      {feedKey === 'live' ? (
        <>
          <NoLivePosts />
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
      ) : hasTeams ? (
        <>
          <Text style={[a.text_md, a.font_bold, a.text_center]}>
            <Trans>No posts about your teams yet</Trans>
          </Text>
          <Text
            style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
            <Trans>
              Posts about your teams and their games show up here as people post
              them.
            </Trans>
          </Text>
        </>
      ) : (
        <>
          <Text style={[a.text_md, a.font_bold, a.text_center]}>
            <Trans>Pick your teams</Trans>
          </Text>
          <Text
            style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
            <Trans>Add a team and posts about it show up here.</Trans>
          </Text>
          {onAddTeam ? (
            <Button
              label={l`Add a team`}
              size="small"
              variant="solid"
              color="primary"
              onPress={onAddTeam}>
              <ButtonIcon icon={PlusIcon} />
              <ButtonText>
                <Trans>Add team</Trans>
              </ButtonText>
            </Button>
          ) : null}
        </>
      )}
    </View>
  )
}

function NoLivePosts() {
  const t = useTheme()
  const {data} = usePanelLive()
  return (
    <>
      <Text style={[a.text_md, a.font_bold, a.text_center]}>
        {data && !data.live.length ? (
          <Trans>No games live right now</Trans>
        ) : (
          <Trans>No posts about live games yet</Trans>
        )}
      </Text>
      <Text style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
        <Trans>Posts about games in progress show up here.</Trans>
      </Text>
    </>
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
