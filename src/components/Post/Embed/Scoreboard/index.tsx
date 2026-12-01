import {useState} from 'react'
import {Pressable, type StyleProp, View, type ViewStyle} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {useHaptics} from '#/lib/haptics'
import {atoms as a, useTheme} from '#/alf'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as OpenIcon} from '#/components/icons/SquareArrowTopRight'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {isCollegeLeague, LeagueLogo} from '#/features/sports/leagueLogos'
import {useInSportsColumn, WatchersRow} from '#/features/sports/WatchersRow'
import {type app} from '#/lexicons'
import {
  applyLeaderboardSnapshot,
  getLeaderboardAltText,
  hasLeaderboardChanged,
} from './leaderboard'
import {LeaderboardBody} from './LeaderboardBody'
import {
  type Attachment,
  type Competitor,
  type Game,
  type GameView,
  type LeaderboardView,
} from './types'
import {
  useScoreRecordQuery,
  useTeamConferenceQuery,
} from './useScoreRecordQuery'
import {
  applySnapshot,
  formatGameDate,
  formatKickoff,
  getAltText,
  getLastPlay,
  getLogoUri,
  getPeriodLabel,
  getPossessionEmoji,
  getRoundLabel,
  getSituationLabel,
  getTeamColor,
  hasChangedSinceSnapshot,
  isInProgress,
  isRedZone,
  teamName,
} from './utils'

export {getScoreboardAttachment} from './utils'

const FOOTER_HEIGHT = 44
/** Matches the drawn card (body plus footer) so loading doesn't shift the feed. */
const CARD_HEIGHT = 153 + FOOTER_HEIGHT

/**
 * Live scoreboard for posts that carry a com.professorbutts.sports.scoreboard
 * field. Draws a two-sided game or a leaderboard (golf, motorsport). Shows the
 * state from when the post was made first, so readers see what the poster was
 * reacting to, and reveals the live state on tap. Renders `fallback` (the
 * normal link card) if the record can't be loaded.
 */
export function ScoreboardEmbed({
  attachment,
  link,
  fallback,
  onOpen,
  style,
}: {
  attachment: Attachment
  link: app.bsky.embed.external.ViewExternal
  fallback: React.ReactNode
  onOpen?: () => void
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [showLive, setShowLive] = useState(false)
  const {data: rec, isError, pds, did} = useScoreRecordQuery(attachment.game)
  // Who's watching, under game cards in the sports column only.
  const inColumn = useInSportsColumn()

  if (isError && !rec) return <>{fallback}</>
  if (!rec || !did || rec.kind !== attachment.kind) {
    return (
      <View
        style={[
          a.w_full,
          a.rounded_lg,
          a.border,
          t.atoms.border_contrast_low,
          t.atoms.bg_contrast_25,
          {height: CARD_HEIGHT},
          style,
        ]}
        accessibilityLabel={attachment.alt}
        accessibilityHint={l`Loading the live scoreboard`}
      />
    )
  }

  let changed: boolean
  let isSnapshot: boolean
  let isStandings = false
  let alt: string
  let detail: string | undefined
  let body: React.ReactNode
  if (rec.kind === 'game' && attachment.kind === 'game') {
    const game = rec.value
    changed = hasChangedSinceSnapshot(game, attachment.snapshot)
    const view: GameView =
      showLive || !changed
        ? {...game, isSnapshot: false}
        : applySnapshot(game, attachment.snapshot)
    const repo = {did, pds}
    isSnapshot = view.isSnapshot
    alt = getAltText(view)
    detail = getLastPlay(view)
    body = (
      <>
        <Header game={view} />
        <TeamRow game={view} side="away" repo={repo} />
        <TeamRow game={view} side="home" repo={repo} />
        <StatusLine game={view} />
      </>
    )
  } else if (rec.kind === 'leaderboard' && attachment.kind === 'leaderboard') {
    const board = rec.value
    changed = hasLeaderboardChanged(board, attachment.snapshot)
    const view: LeaderboardView =
      showLive || !changed
        ? {...board, isSnapshot: false}
        : applyLeaderboardSnapshot(board, attachment.snapshot)
    isSnapshot = view.isSnapshot
    isStandings = board.status === 'standings'
    alt = getLeaderboardAltText(view, attachment.highlight)
    body = <LeaderboardBody board={view} highlight={attachment.highlight} />
  } else {
    return <>{fallback}</>
  }

  const card = (
    <CardFrame
      link={link}
      alt={alt}
      changed={changed}
      isSnapshot={isSnapshot}
      isStandings={isStandings}
      detail={detail}
      onToggle={() => setShowLive(v => !v)}
      onOpen={onOpen}
      style={style}>
      {body}
    </CardFrame>
  )
  if (!inColumn || rec.kind !== 'game') return card
  const status = rec.value.status
  return (
    <View style={[a.w_full, a.gap_xs]}>
      {card}
      <View style={[a.px_xs]}>
        <WatchersRow
          uri={attachment.game}
          live={status === 'live' || status === 'halftime'}
          enabled={status !== 'scheduled'}
        />
      </View>
    </View>
  )
}

/**
 * Border, whole-card link and footer shared by every card type. The footer
 * is always drawn, with or without the toggle, so every card is the same
 * height whatever the sport or state.
 */
/** A game's card drawn from a record already in hand (the Sports panel). */
export function ScoreboardGameCard({game}: {game: Game}) {
  const t = useTheme()
  const view: GameView = {...game, isSnapshot: false}
  const repo = {did: ''}
  return (
    <View
      style={[a.w_full, a.rounded_lg, a.border, t.atoms.border_contrast_low]}>
      <Header game={view} />
      <TeamRow game={view} side="away" repo={repo} />
      <TeamRow game={view} side="home" repo={repo} />
      <StatusLine game={view} />
    </View>
  )
}

function CardFrame({
  link,
  alt,
  changed,
  isSnapshot,
  isStandings,
  detail,
  onToggle,
  onOpen,
  style,
  children,
}: {
  link: app.bsky.embed.external.ViewExternal
  alt: string
  changed: boolean
  isSnapshot: boolean
  isStandings: boolean
  /** One extra line of context (the last play), truncated to fit the footer. */
  detail?: string
  onToggle: () => void
  onOpen?: () => void
  style?: StyleProp<ViewStyle>
  children: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const haptics = useHaptics()
  // Sports fork (Cyrus 2026-12-01): tapping the card stays in the app. It flips between the score when posted
  // and the live score when they differ; the website opens only from the small open button in the footer.
  const toggle = () => {
    if (!changed) return
    haptics.tap()
    onToggle()
  }
  return (
    <View
      style={[
        a.w_full,
        a.rounded_lg,
        a.border,
        t.atoms.border_contrast_low,
        style,
      ]}>
      <Pressable
        testID="scoreboardEmbed"
        accessibilityRole={changed ? 'button' : 'summary'}
        accessibilityLabel={alt}
        accessibilityHint={
          changed
            ? isSnapshot
              ? l`Shows the live score`
              : l`Shows the score when this was posted`
            : ''
        }
        disabled={!changed}
        onPress={toggle}
        style={({pressed}) => [
          a.w_full,
          a.p_md,
          a.gap_sm,
          a.rounded_lg,
          pressed && changed ? t.atoms.bg_contrast_25 : t.atoms.bg,
        ]}>
        {children}
      </Pressable>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.justify_between,
          a.gap_sm,
          a.px_md,
          a.border_t,
          t.atoms.border_contrast_low,
          {height: FOOTER_HEIGHT},
        ]}>
        <Text
          numberOfLines={1}
          style={[a.flex_1, a.text_xs, t.atoms.text_contrast_medium]}>
          {isStandings
            ? isSnapshot
              ? l`Standings when posted`
              : l`Current standings`
            : isSnapshot
              ? l`Score when posted`
              : l`Live score`}
          {detail ? ` \u00b7 ${detail}` : ''}
        </Text>
        {changed && (
          <SegmentedControl.Root
            label={l`Score to show`}
            type="radio"
            size="small"
            value={isSnapshot ? 'posted' : 'live'}
            onChange={v => {
              if ((v === 'posted') !== isSnapshot) toggle()
            }}>
            <SegmentedControl.Item value="posted" label={l`When posted`}>
              <SegmentedControl.ItemText>{l`Posted`}</SegmentedControl.ItemText>
            </SegmentedControl.Item>
            <SegmentedControl.Item value="live" label={l`Live`}>
              <SegmentedControl.ItemText>{l`Live`}</SegmentedControl.ItemText>
            </SegmentedControl.Item>
          </SegmentedControl.Root>
        )}
        <Link
          to={link.uri}
          label={l`Open the game page on scores.professorbutts.com`}
          onPress={() => {
            haptics.tap()
            onOpen?.()
          }}
          style={[a.p_xs, a.rounded_full]}>
          <OpenIcon size="sm" style={[t.atoms.text_contrast_medium]} />
        </Link>
      </View>
    </View>
  )
}

function Header({game}: {game: GameView}) {
  const t = useTheme()
  const round = getRoundLabel(game)
  // college: the conference logo when both teams are in the same conference, no league logo otherwise
  const college = isCollegeLeague(game.league)
  const {data: homeConf} = useTeamConferenceQuery(
    college ? game.home.teamRef : undefined,
  )
  const {data: awayConf} = useTeamConferenceQuery(
    college ? game.away.teamRef : undefined,
  )
  const conference = homeConf && homeConf === awayConf ? homeConf : undefined
  return (
    <View
      style={[a.flex_row, a.align_center, a.justify_between, a.gap_sm]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <LeagueLogo
        name={college ? undefined : game.league}
        conference={conference}
        size={14}
      />
      <Text
        numberOfLines={1}
        style={[
          a.flex_1,
          a.text_xs,
          a.font_semi_bold,
          t.atoms.text_contrast_medium,
        ]}>
        {[game.league, round].filter(Boolean).join(' · ')}
      </Text>
      {isRedZone(game) && <RedZonePill />}
      <StatusPill game={game} />
    </View>
  )
}

function RedZonePill() {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View
      style={[
        a.rounded_full,
        a.px_sm,
        {paddingVertical: 2, backgroundColor: t.palette.negative_500},
      ]}>
      <Text style={[a.text_2xs, a.font_bold, {color: '#ffffff'}]}>
        {l`RED ZONE`}
      </Text>
    </View>
  )
}

function StatusPill({game}: {game: GameView}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const live = isInProgress(game.status)
  let label: string
  switch (game.status) {
    case 'live':
      label = l`LIVE`
      break
    case 'halftime':
      label = l`HALFTIME`
      break
    case 'final':
      label = /OT/i.test(game.period?.label || '') ? l`FINAL/OT` : l`FINAL`
      break
    case 'postponed':
      label = l`POSTPONED`
      break
    case 'canceled':
      label = l`CANCELED`
      break
    default:
      label = formatKickoff(game.startsAt) ?? l`SCHEDULED`
  }
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        a.px_sm,
        {paddingVertical: 2},
        live && !game.isSnapshot
          ? {backgroundColor: t.palette.negative_500}
          : t.atoms.bg_contrast_50,
      ]}>
      {live && !game.isSnapshot && (
        <View
          style={[
            a.rounded_full,
            {width: 6, height: 6, backgroundColor: '#ffffff'},
          ]}
        />
      )}
      <Text
        style={[
          a.text_2xs,
          a.font_bold,
          live && !game.isSnapshot ? {color: '#ffffff'} : t.atoms.text,
        ]}>
        {label}
      </Text>
    </View>
  )
}

function TeamRow({
  game,
  side,
  repo,
}: {
  game: GameView
  side: 'home' | 'away'
  repo: {did: string; pds?: string}
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const team: Competitor = game[side]
  const other: Competitor = game[side === 'home' ? 'away' : 'home']
  const logo = getLogoUri(team, repo)
  const color = getTeamColor(team) ?? t.palette.contrast_300
  const ball = getPossessionEmoji(game.sport)
  const hasBall =
    isInProgress(game.status) && game.situation?.possession === side
  const lost = game.status === 'final' && team.score < other.score
  const showScore = game.status !== 'scheduled'

  return (
    <View
      style={[a.flex_row, a.align_center, a.gap_sm, {height: 36}]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View
        style={[a.rounded_full, {width: 4, height: 32, backgroundColor: color}]}
      />
      {logo ? (
        <Image
          source={{uri: logo}}
          style={{width: 32, height: 32}}
          contentFit="contain"
          accessibilityIgnoresInvertColors
          alt={l`${teamName(team)} logo`}
        />
      ) : (
        <View style={{width: 32, height: 32}} />
      )}
      <View style={[a.flex_1, a.flex_row, a.align_baseline, a.gap_xs]}>
        {team.rank ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {team.rank}
          </Text>
        ) : null}
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.flex_shrink,
            a.text_md,
            a.font_semi_bold,
            lost && t.atoms.text_contrast_medium,
          ]}>
          {teamName(team)}
        </Text>
        {team.record ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {team.record}
          </Text>
        ) : null}
        {hasBall && ball && <Text style={[a.text_xs]}>{ball}</Text>}
      </View>
      {showScore && (
        <Text
          style={[
            a.text_2xl,
            a.font_bold,
            {fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'right'},
            lost && t.atoms.text_contrast_medium,
          ]}>
          {team.score}
        </Text>
      )}
    </View>
  )
}

function StatusLine({game}: {game: GameView}) {
  const t = useTheme()
  const {t: l} = useLingui()
  let parts: (string | undefined)[]
  if (game.status === 'live') {
    parts = [getPeriodLabel(game.period), game.clock, getSituationLabel(game)]
  } else if (game.status === 'halftime') {
    parts = [l`Halftime`]
  } else if (game.status === 'final') {
    parts = [formatGameDate(game.startsAt), game.venue]
  } else {
    parts = [game.venue]
  }
  /*
   * Always drawn, with a blank line when there's nothing to say, so the card
   * keeps one fixed height.
   */
  const text = parts.filter(Boolean).join(' \u00b7 ') || '\u00a0'
  return (
    <Text
      numberOfLines={1}
      style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {text}
    </Text>
  )
}
