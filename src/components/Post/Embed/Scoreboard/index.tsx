import {useEffect, useState} from 'react'
import {Pressable, type StyleProp, View, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useHaptics} from '#/lib/haptics'
import {atoms as a, useTheme} from '#/alf'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as OpenIcon} from '#/components/icons/SquareArrowTopRight'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {isCollegeLeague, LeagueLogo} from '#/features/sports/leagueLogos'
import {TeamLogo} from '#/features/sports/TeamLogo'
import {useInSportsColumn, WatchersRow} from '#/features/sports/WatchersRow'
import {type app} from '#/lexicons'
import {ColorBar} from './ColorBar'
import {
  getDayPlayed,
  getDecision,
  getEarlyEnd,
  getNoResult,
  getPlaceholder,
  getResumeText,
  getSides,
  getStatusReason,
  getStatusWord,
  getUnsetStart,
  getUnsetStartText,
  getWinner,
  hasMissedStart,
  hasStarted,
  isNewStatus,
} from './gameState'
import {
  applyLeaderboardSnapshot,
  formatTableDate,
  getBoardPhase,
  getLeaderboardAltText,
  getTableDate,
  hasLeaderboardChanged,
  matchHighlight,
} from './leaderboard'
import {LeaderboardBody} from './LeaderboardBody'
import {isPostNewer, mergePost} from './live'
import {SetScores} from './SetScores'
import {
  type Attachment,
  type Competitor,
  type Game,
  type GameView,
  type Leaderboard,
  type LeaderboardView,
  type Phase,
} from './types'
import {
  useScoreRecordQuery,
  useTeamConferenceQuery,
} from './useScoreRecordQuery'
import {
  applySnapshot,
  formatDay,
  formatKickoff,
  getAltText,
  getExtraTime,
  getHeading,
  getLastPlay,
  getLogoUri,
  getPeriodLabel,
  getPhase,
  getPossessionEmoji,
  getSituationLabel,
  getStoppedPeriod,
  hasChangedSinceSnapshot,
  isInProgress,
  isRedZone,
  showsScore,
  teamName,
} from './utils'

export {getScoreboardAttachment} from './utils'

const FOOTER_HEIGHT = 44
/** Matches the drawn card (body plus footer) so loading doesn't shift the feed. */
const CARD_HEIGHT = 153 + FOOTER_HEIGHT
const HEADING_HEIGHT = 16
/** How long the box stays empty before the normal link card takes its place. */
const ANSWER_TIME = 6_000

/**
 * Live scoreboard for posts that carry a com.professorbutts.sports.scoreboard
 * field. Draws a two-sided game or a leaderboard (golf, motorsport). When the
 * event has moved on since the post, the card starts with the state from then,
 * so readers see what the poster was reacting to, and reveals the newest one on
 * tap. Otherwise it follows the event. Renders `fallback` (the normal link
 * card) if the record can't be loaded, or not in time.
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
  // How the card started, then what the reader chose. No update changes it.
  const [view, setView] = useState<'posted' | 'now'>()
  // For good: the scoreboard is lower, so a late one would make the feed jump.
  const [gaveUp, setGaveUp] = useState(false)
  const {
    data: rec,
    isError,
    isNewestPending,
    pds,
    did,
  } = useScoreRecordQuery(gaveUp ? undefined : attachment.game)
  // Who's watching, under game cards in the sports column only.
  const inColumn = useInSportsColumn()
  const isLoaded = !!rec
  useEffect(() => {
    if (isLoaded) return
    const timer = setTimeout(() => setGaveUp(true), ANSWER_TIME)
    return () => clearTimeout(timer)
  }, [isLoaded])

  if (isError && !rec && !gaveUp) setGaveUp(true)
  if (gaveUp) return <>{fallback}</>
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
        accessibilityHint={l`Loading the scoreboard`}
      />
    )
  }

  let changed: boolean
  let phase: Phase
  let alt: string
  let label: React.ReactNode
  let detail: string | undefined
  let body: React.ReactNode
  let isSnapshot = view !== 'now'
  if (rec.kind === 'game' && attachment.kind === 'game') {
    const game = mergePost(rec.value, attachment.snapshot)
    // The post is ahead of the record: its state, until there is a newer one.
    if (game !== rec.value) isSnapshot = true
    changed = hasChangedSinceSnapshot(game, attachment.snapshot)
    const shown: GameView =
      changed && isSnapshot
        ? applySnapshot(game, attachment.snapshot, attachment.alt)
        : {...game, isSnapshot}
    const repo = {did, pds}
    phase = getPhase(game)
    alt = getAltText(shown)
    label = <StateLabel phase={getPhase(shown)} isSnapshot={isSnapshot} />
    detail = getLastPlay(shown)
    body = (
      <>
        <Header game={shown} />
        <TeamRows game={shown} repo={repo} />
        <StatusLine game={shown} />
      </>
    )
  } else if (rec.kind === 'leaderboard' && attachment.kind === 'leaderboard') {
    const board = rec.value
    const differs = hasLeaderboardChanged(board, attachment.snapshot)
    const isBehind = differs && isPostNewer(board, attachment.snapshot)
    if (isBehind) isSnapshot = true
    changed = differs && !isBehind
    const shown: LeaderboardView =
      differs && isSnapshot
        ? applyLeaderboardSnapshot(board, attachment.snapshot, attachment.alt)
        : {...board, isSnapshot}
    const highlight = matchHighlight(
      shown,
      attachment.highlight,
      attachment.snapshot.standings,
    )
    phase = getBoardPhase(board)
    alt = getLeaderboardAltText(shown, highlight)
    label = (
      <StateLabel
        phase={getBoardPhase(shown)}
        isSnapshot={isSnapshot}
        isBoard
        table={board.status === 'standings' ? board : undefined}
      />
    )
    body = <LeaderboardBody board={shown} highlight={highlight} />
  } else {
    return <>{fallback}</>
  }
  // Not before the newest state is in, which can be a final. Until then the
  // card says how it stood when posted.
  if (!view && (changed || !isNewestPending))
    setView(changed ? 'posted' : 'now')

  const card = (
    <CardFrame
      link={link}
      alt={alt}
      changed={changed}
      isSnapshot={isSnapshot}
      phase={phase}
      label={label}
      detail={detail}
      onToggle={() => setView(isSnapshot ? 'now' : 'posted')}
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
          live={isInProgress(status)}
          enabled={status !== 'scheduled'}
          over={status === 'final'}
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
      style={[
        a.w_full,
        a.p_md,
        a.gap_sm,
        a.rounded_lg,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <Header game={view} />
      <TeamRows game={view} repo={repo} />
      <StatusLine game={view} />
    </View>
  )
}

function CardFrame({
  link,
  alt,
  changed,
  isSnapshot,
  phase,
  label,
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
  /** Where the event stands now, whatever the card shows. */
  phase: Phase
  label: React.ReactNode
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
  // and the newest one when they differ; the website opens only from the small open button in the footer.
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
              ? l`Shows how it stands now`
              : l`Shows how it stood when this was posted`
            : ''
        }
        disabled={!changed}
        onPress={toggle}
        style={({pressed}) => [
          a.w_full,
          a.p_md,
          a.gap_sm,
          a.rounded_lg,
          pressed && changed && t.atoms.bg_contrast_25,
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
          numberOfLines={2}
          style={[a.flex_1, a.text_xs, t.atoms.text_contrast_medium]}>
          {/* The switch says it too, so the last play gets the room. */}
          {changed && detail ? detail : label}
          {!changed && detail ? ` \u00b7 ${detail}` : ''}
        </Text>
        {changed && (
          <ViewSwitch isSnapshot={isSnapshot} phase={phase} onToggle={toggle} />
        )}
        <Link
          to={link.uri}
          label={l`Open the game page on scores.professorbutts.com`}
          onPress={() => {
            haptics.tap()
            onOpen?.()
          }}
          style={[
            a.align_center,
            a.rounded_full,
            /*
             * 44 x 44 to tap around a 16px icon: up to the card's edge on the
             * right and up to the switch on the left. The margins take back
             * what that adds to the 24px it has in the line.
             */
            {width: 44, height: FOOTER_HEIGHT, paddingLeft: 12},
            {marginLeft: -8, marginRight: -12},
          ]}>
          <OpenIcon size="sm" style={[t.atoms.text_contrast_medium]} />
        </Link>
      </View>
    </View>
  )
}

/** What the state on the card is: "Final score", "Score when posted". */
function StateLabel({
  phase,
  isSnapshot,
  isBoard = false,
  table,
}: {
  phase: Phase
  isSnapshot: boolean
  isBoard?: boolean
  /** A season table: current, or of its own date. */
  table?: Leaderboard
}) {
  const {t: l} = useLingui()
  const tableDate = table && getTableDate(table)
  if (isSnapshot) {
    if (phase === 'waiting') return l`Not started when posted`
    if (!isBoard && (phase === 'postponed' || phase === 'canceled'))
      return l`When posted`
    return isBoard ? l`Standings when posted` : l`Score when posted`
  }
  if (tableDate) return l`Standings on ${formatTableDate(tableDate)}`
  if (table) return l`Current standings`
  switch (phase) {
    case 'live':
      return isBoard ? l`Live standings` : l`Live score`
    case 'held':
      return isBoard ? l`Standings so far` : l`Score so far`
    case 'final':
      return isBoard ? l`Final results` : l`Final score`
    case 'stopped':
      return isBoard ? l`Standings when it stopped` : l`Score when it stopped`
    case 'waiting':
      return l`Not started`
    case 'postponed':
      return l`Postponed`
    case 'canceled':
      return l`Canceled`
    case 'off':
      return l`No score`
  }
}

/** Posted or now. Bluesky's SegmentedControl is higher, and as wide as it can be. */
function ViewSwitch({
  isSnapshot,
  phase,
  onToggle,
}: {
  isSnapshot: boolean
  phase: Phase
  onToggle: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const isOver = phase === 'final' || phase === 'off'
  const now = phase === 'live' ? l`Live` : isOver ? l`Final` : l`Now`
  const items = [
    {word: l`Posted`, label: l`When posted`, isOn: isSnapshot},
    {word: now, label: now, isOn: !isSnapshot},
  ]
  return (
    <View
      role="radiogroup"
      accessibilityLabel={l`Score to show`}
      accessibilityHint=""
      style={[
        a.flex_row,
        a.rounded_full,
        t.atoms.bg_contrast_50,
        {padding: 2},
      ]}>
      {items.map(({word, label, isOn}) => (
        <Pressable
          key={label}
          role="radio"
          aria-checked={isOn}
          accessibilityLabel={label}
          accessibilityHint=""
          onPress={isOn ? undefined : onToggle}
          // As high to tap as the line it is in.
          style={{paddingVertical: 8, marginVertical: -8}}>
          <View
            style={[
              a.rounded_full,
              a.px_sm,
              {paddingVertical: 4},
              isOn && t.atoms.bg,
            ]}>
            <Text
              style={[
                a.text_xs,
                a.font_medium,
                !isOn && t.atoms.text_contrast_medium,
              ]}>
              {word}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  )
}

function Header({game}: {game: GameView}) {
  const t = useTheme()
  // college: the conference logo when both teams are in the same conference, no league logo otherwise
  const college = isCollegeLeague(game.league)
  const {data: homeConf} = useTeamConferenceQuery(
    college ? game.home.teamRef : undefined,
  )
  const {data: awayConf} = useTeamConferenceQuery(
    college ? game.away.teamRef : undefined,
  )
  const conference = homeConf && homeConf === awayConf ? homeConf : undefined
  const heading = getHeading(game)
  const league = `${game.league} \u00b7`
  const hasName = heading.startsWith(league)
  const headingStyle = [
    a.text_xs,
    a.font_semi_bold,
    t.atoms.text_contrast_medium,
    {lineHeight: HEADING_HEIGHT},
  ]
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
      {/* From the right: a league with no room before the name wraps out of sight. */}
      <View
        style={[
          a.flex_1,
          a.flex_row_reverse,
          a.flex_wrap,
          a.justify_end,
          a.overflow_hidden,
          {columnGap: 4, height: HEADING_HEIGHT},
        ]}>
        <Text numberOfLines={1} style={headingStyle}>
          {hasName ? heading.slice(league.length).trim() : heading}
        </Text>
        {hasName && <Text style={headingStyle}>{league}</Text>}
      </View>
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
  // A break ("STUMPS") can last until tomorrow, so it isn't in the live colors.
  const live = game.status === 'live' || game.status === 'halftime'
  // Held up and expected back the same day: the colors of a caution flag.
  const held = game.status === 'delayed' && !game.isSnapshot
  let label: string
  switch (game.status) {
    case 'live':
      // What a post kept isn't live any more: where the game stood then.
      label = game.isSnapshot
        ? [getPeriodLabel(game.period), game.clock]
            .filter(Boolean)
            .join(' \u00b7 ')
            .toUpperCase() || l`WHEN POSTED`
        : l`LIVE`
      break
    case 'halftime':
      label = l`HALFTIME`
      break
    case 'final': {
      const extra = getExtraTime(game)
      label =
        getEarlyEnd(game) === 'walkover'
          ? l`WALKOVER`
          : (getNoResult(game)?.toUpperCase() ??
            (extra
              ? `${l`FINAL`} \u00b7 ${extra.toUpperCase()}`
              : /OT/i.test(game.period?.label || '')
                ? l`FINAL/OT`
                : l`FINAL`))
      break
    }
    case 'postponed':
      label = l`POSTPONED`
      break
    case 'canceled':
      label = l`CANCELED`
      break
    case 'delayed':
      label = l`DELAYED`
      break
    case 'suspended':
      label = l`SUSPENDED`
      break
    default:
      // interval and words we don't know: by their own name
      label = isNewStatus(game.status)
        ? getStatusWord(game).toUpperCase()
        : (getUnsetStartText(game) ??
          formatKickoff(game.startsAt) ??
          l`SCHEDULED`)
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
          : held
            ? {backgroundColor: '#facc15'}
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
          live && !game.isSnapshot
            ? {color: '#ffffff'}
            : held
              ? {color: '#111827'}
              : t.atoms.text,
        ]}>
        {label}
      </Text>
    </View>
  )
}

function TeamRows({
  game,
  repo,
}: {
  game: GameView
  repo: {did: string; pds?: string}
}) {
  const [top, bottom] = getSides(game)
  return (
    <>
      <TeamRow game={game} side={top} repo={repo} />
      <TeamRow game={game} side={bottom} repo={repo} />
    </>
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
  const logo = getLogoUri(team, repo)
  const ball = getPossessionEmoji(game.sport)
  const hasBall =
    isInProgress(game.status) && game.situation?.possession === side
  const winner = getWinner(game)
  const lost = !!winner && winner !== side
  const showScore = showsScore(game)
  // A side that isn't known yet says what will fill it.
  const waiting = getPlaceholder(team)
  // Players: no logo, and the name (two for a pair) gets the room.
  const tennis = game.sport === 'tennis'

  return (
    <View
      style={[a.flex_row, a.align_center, a.gap_sm, {height: 36}]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <ColorBar
        team={team}
        fallback={t.palette.contrast_300}
        width={4}
        height={32}
      />
      {tennis ? null : (
        <TeamLogo
          uri={waiting ? undefined : logo}
          size={32}
          alt={l`${teamName(team)} logo`}
        />
      )}
      <View style={[a.flex_1, a.flex_row, a.align_baseline, a.gap_xs]}>
        {team.rank ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {team.rank}
          </Text>
        ) : null}
        <Text
          emoji
          numberOfLines={tennis || waiting ? 2 : 1}
          style={[
            a.flex_shrink,
            tennis || waiting ? [a.text_sm, a.leading_tight] : a.text_md,
            waiting ? a.italic : a.font_semi_bold,
            (lost || waiting) && t.atoms.text_contrast_medium,
          ]}>
          {teamName(team)}
        </Text>
        {team.record ? (
          <Text
            numberOfLines={1}
            style={[a.flex_shrink_0, a.text_xs, t.atoms.text_contrast_medium]}>
            {team.record}
          </Text>
        ) : null}
        {hasBall && ball && <Text style={[a.text_xs]}>{ball}</Text>}
      </View>
      {tennis && showScore && <SetScores game={game} side={side} />}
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
  const reason = getStatusReason(game)
  if (game.status === 'live') {
    // In a post's own view the pill has the period and the clock.
    parts = game.isSnapshot
      ? [reason, getSituationLabel(game) ?? game.venue]
      : [
          reason,
          getPeriodLabel(game.period),
          game.clock,
          getSituationLabel(game),
        ]
  } else if (game.status === 'halftime') {
    parts = [l`Halftime`]
  } else if (game.status === 'final') {
    const loser = getWinner(game) === 'home' ? game.away : game.home
    const early = getEarlyEnd(game)
    // First what the score doesn't say: who won a shootout, why it ended.
    parts = [
      early === 'retired'
        ? l`${teamName(loser)} retired`
        : early === 'default'
          ? l`${teamName(loser)} defaulted`
          : getDecision(game),
      getNoResult(game) && reason,
      formatDay(getDayPlayed(game)),
      game.venue,
    ]
  } else if (isNewStatus(game.status)) {
    const start = hasMissedStart(game) && formatKickoff(game.startsAt)
    const resume = getResumeText(game)
    // Why it stands still and where it stopped, or when it was to start.
    parts = hasStarted(game)
      ? [
          reason,
          getPeriodLabel(getStoppedPeriod(game)),
          game.clock,
          resume ??
            (game.status === 'suspended'
              ? l`To be finished another day`
              : undefined),
        ]
      : [
          reason,
          resume ?? (start ? l`Was set for ${start}` : getUnsetStartText(game)),
          game.venue,
        ]
  } else {
    parts = [
      game.status === 'postponed' && getUnsetStart(game)
        ? getUnsetStartText(game)
        : undefined,
      reason,
      game.venue,
    ]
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
