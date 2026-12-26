import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {LeagueLogo} from '#/features/sports/leagueLogos'
import {ColorBar} from './ColorBar'
import {getStatusWord} from './gameState'
import {
  formatNext,
  getEntrantDetail,
  getEntrantNote,
  getEntrantScore,
  getFlagPill,
  getNext,
  getPlaceWidth,
  getProgressLabel,
  getSession,
  isHighlighted,
  isLeaderboardLive,
  isStartingGrid,
  isUnknownWord,
  pickRows,
  type Row,
} from './leaderboard'
import {type LeaderboardView} from './types'
import {formatGameDate, formatKickoff} from './utils'

/*
 * Three 24px rows with 4px gaps fill the same 80px that two 36px team rows
 * and their gap take on a game card, so both card types are one height.
 */
const ROW_HEIGHT = 24
const ROW_GAP = 4
const ROWS_HEIGHT = ROW_HEIGHT * 3 + ROW_GAP * 2

/** Leaderboard card contents: header, top three rows, status line. */
export function LeaderboardBody({
  board,
  highlight,
}: {
  board: LeaderboardView
  highlight: string[]
}) {
  const t = useTheme()
  const rows = pickRows(board.standings, highlight)
  const status = getStatusLine(board)
  return (
    <>
      <View
        style={[a.flex_row, a.align_center, a.justify_between, a.gap_sm]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <LeagueLogo name={board.league} size={14} />
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.flex_1,
            a.text_xs,
            a.font_semi_bold,
            t.atoms.text_contrast_medium,
          ]}>
          {[board.league, board.name].filter(Boolean).join(' · ')}
        </Text>
        <FlagPill board={board} />
        <LeaderboardPill board={board} />
      </View>
      <Rows rows={rows} highlight={highlight} />
      <Text
        numberOfLines={1}
        style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {status || '\u00a0'}
      </Text>
    </>
  )
}

/**
 * In a post's own view the pill has the first part of where the event stood
 * ("Race", "Round 2"), because it isn't live any more. The line has the rest.
 */
function splitProgress(board: LeaderboardView) {
  const progress = getProgressLabel(board.progress, board.rkey)
  if (!board.isSnapshot || board.status !== 'live') return {line: progress}
  const [pill, ...rest] = progress?.split(' · ') ?? []
  return {pill, line: rest.join(' · ') || undefined}
}

function getStatusLine(board: LeaderboardView) {
  const session = getSession(board.progress, board.rkey)
  if (board.status === 'standings') {
    const next = getNext(board)
    if (next) return `Next: ${formatNext(next)}`
    return board.afterEvent ? `After ${board.afterEvent}` : undefined
  }
  if (board.status === 'final') {
    return [
      session,
      formatGameDate(board.endsAt ?? board.startsAt),
      board.venue,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  if (isStartingGrid(board)) {
    return [session, 'Starting grid', board.venue].filter(Boolean).join(' · ')
  }
  return splitProgress(board).line ?? board.venue
}

function LeaderboardPill({board}: {board: LeaderboardView}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const live = board.status === 'live' && !board.isSnapshot
  let label: string
  switch (board.status) {
    case 'standings':
      label = l`STANDINGS`
      break
    case 'live':
      label = live
        ? l`LIVE`
        : (splitProgress(board).pill?.toUpperCase() ?? l`WHEN POSTED`)
      break
    case 'suspended':
      label = l`SUSPENDED`
      break
    case 'final':
      label = l`FINAL`
      break
    case 'postponed':
      label = l`POSTPONED`
      break
    case 'canceled':
      label = l`CANCELED`
      break
    default:
      label = isUnknownWord(board.status)
        ? getStatusWord(board).toUpperCase()
        : (formatKickoff(board.startsAt) ?? l`SCHEDULED`)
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
        live
          ? {backgroundColor: t.palette.negative_500}
          : t.atoms.bg_contrast_50,
      ]}>
      {live && (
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
          live ? {color: '#ffffff'} : t.atoms.text,
          isLeaderboardLive(board.status) &&
            board.isSnapshot &&
            t.atoms.text_contrast_medium,
        ]}>
        {label}
      </Text>
    </View>
  )
}

function FlagPill({board}: {board: LeaderboardView}) {
  const pill = getFlagPill(board)
  if (!pill) return null
  return (
    <View
      style={[
        a.rounded_full,
        a.px_sm,
        {paddingVertical: 2, backgroundColor: pill.bg},
      ]}>
      <Text style={[a.text_2xs, a.font_bold, {color: pill.fg}]}>
        {pill.label}
      </Text>
    </View>
  )
}

/**
 * The rows, as three columns so that details and scores are only as wide as
 * what is in them and the names get the rest. Where names and details don't
 * fit side by side, the details wrap to a second line, which is out of sight:
 * all of them or none, never half a figure.
 */
function Rows({rows, highlight}: {rows: Row[]; highlight: string[]}) {
  const t = useTheme()
  const details = rows.map(r => getEntrantDetail(r.entrant))
  const scores = rows.map(r => getEntrantScore(r.entrant))
  const placeWidth = getPlaceWidth(rows)
  return (
    <View
      style={[a.flex_row, a.gap_sm, {height: ROWS_HEIGHT}]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {rows.map((r, i) =>
        !r.member && isHighlighted(r.entrant, highlight) ? (
          <View
            key={i}
            style={[
              a.absolute,
              a.rounded_sm,
              {
                left: -4,
                right: -4,
                top: i * (ROW_HEIGHT + ROW_GAP),
                height: ROW_HEIGHT,
                backgroundColor: t.palette.primary_50,
              },
            ]}
          />
        ) : null,
      )}
      <View
        style={[
          a.flex_1,
          a.flex_row,
          a.flex_wrap,
          a.overflow_hidden,
          {columnGap: 8},
        ]}>
        <View
          style={[
            a.flex_grow,
            {maxWidth: '100%', height: ROWS_HEIGHT, gap: ROW_GAP},
          ]}>
          {rows.map((r, i) => (
            <EntrantName
              key={`${r.entrant.name}-${i}`}
              row={r}
              placeWidth={placeWidth}
            />
          ))}
        </View>
        {details.some(Boolean) && (
          <View style={[{height: ROWS_HEIGHT, gap: ROW_GAP}]}>
            {details.map((detail, i) => (
              <Text
                key={i}
                numberOfLines={1}
                style={[
                  a.text_xs,
                  t.atoms.text_contrast_medium,
                  {height: ROW_HEIGHT, lineHeight: ROW_HEIGHT},
                ]}>
                {detail}
              </Text>
            ))}
          </View>
        )}
      </View>
      {scores.some(Boolean) && (
        <View style={[a.align_end, {gap: ROW_GAP}]}>
          {scores.map((score, i) => (
            <Text
              key={i}
              numberOfLines={1}
              style={[
                a.text_md,
                a.font_bold,
                {
                  height: ROW_HEIGHT,
                  lineHeight: ROW_HEIGHT,
                  fontVariant: ['tabular-nums'],
                },
              ]}>
              {score}
            </Text>
          ))}
        </View>
      )}
    </View>
  )
}

/** Place, color and name. A team that doesn't fit behind the name goes out of sight too. */
function EntrantName({row, placeWidth}: {row: Row; placeWidth: number}) {
  const t = useTheme()
  const {entrant, position, member} = row
  const note = getEntrantNote(entrant)
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_sm,
        {height: ROW_HEIGHT},
        member && {paddingLeft: 24},
      ]}>
      <Text
        numberOfLines={1}
        style={[
          a.flex_shrink_0,
          a.text_sm,
          member ? [a.font_normal, t.atoms.text_contrast_medium] : a.font_bold,
          {width: placeWidth, fontVariant: ['tabular-nums']},
        ]}>
        {member && position ? `P${position}` : position}
      </Text>
      <ColorBar
        team={entrant}
        fallback={t.palette.contrast_200}
        width={3}
        height={16}
      />
      <View
        style={[
          a.flex_grow,
          a.flex_shrink,
          a.flex_row,
          a.flex_wrap,
          a.align_baseline,
          a.overflow_hidden,
          {columnGap: 4, height: ROW_HEIGHT},
        ]}>
        <Text
          emoji
          numberOfLines={1}
          style={[a.text_sm, a.font_semi_bold, {lineHeight: ROW_HEIGHT}]}>
          {entrant.number ? (
            <Text
              style={[a.text_xs, a.font_normal, t.atoms.text_contrast_medium]}>
              {`#${entrant.number} `}
            </Text>
          ) : null}
          {entrant.name}
        </Text>
        {entrant.team ? (
          <Text
            numberOfLines={1}
            style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {entrant.team}
          </Text>
        ) : null}
        {note ? (
          <Text
            numberOfLines={1}
            style={[
              a.flex_grow,
              a.flex_shrink,
              a.text_xs,
              // Any part of a note helps, so it only needs room for a word.
              {flexBasis: 48, color: '#d97706'},
            ]}>
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  )
}
