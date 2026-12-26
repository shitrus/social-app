import {useEffect, useRef, useState} from 'react'
import {Pressable, type TextInput, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {errorText, searchScorecards} from '#/lib/scorecard'
import {useSession} from '#/state/session'
import {useTickEveryMinute} from '#/state/shell'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {
  ChevronBottom_Stroke2_Corner0_Rounded as ChevronDownIcon,
  ChevronRight_Stroke2_Corner0_Rounded as ChevronRightIcon,
} from '#/components/icons/Chevron'
import {
  Eye_Stroke2_Corner0_Rounded as EyeIcon,
  EyeSlash_Stroke2_Corner0_Rounded as EyeSlashIcon,
} from '#/components/icons/Eye'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/TimesLarge'
import {ScoreboardGameCard} from '#/components/Post/Embed/Scoreboard'
import {
  getGameNumberLabel,
  getPlaceholder,
  getSides,
  getUnsetStart,
  getWinner,
  hasStarted,
  isNewStatus,
} from '#/components/Post/Embed/Scoreboard/gameState'
import {SetScores} from '#/components/Post/Embed/Scoreboard/SetScores'
import {showsScore} from '#/components/Post/Embed/Scoreboard/utils'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {IS_WEB_TOUCH_DEVICE} from '#/env'
import {
  type PanelBoard,
  type PanelGame,
  type PanelSide,
  type PanelStandingsRow,
  type PanelTeam,
  usePanelGame,
  usePanelLive,
  usePanelTeam,
  useScorecardAuth,
} from './api'
import {FanBlock, gameUri} from './FanBlock'
import {useFavoriteActions, useFavoritesSync} from './favorites'
import {labelWithoutEmoji, LeagueLogo} from './leagueLogos'
import {
  boardStatusText,
  coveredStatusText,
  dayText,
  gameFromList,
  isOver,
  noteText,
  scoreTime,
  shorten,
  sortLive,
  statusText,
  tablePoints,
} from './panelText'
import {RankingsSection, useFollowerCount} from './Rankings'
import {SignInForTeams} from './SignInForTeams'
import {type GameCover, useBoardCover, useGameCover} from './spoilers'
import {SpoilerRow} from './SpoilerToggle'
import {SportsInput} from './SportsInput'
import {
  type FavoriteTeam,
  isFavorite,
  savedName,
  toggleLeagueCollapsed,
  useCollapsedLeagues,
  useFavoriteTeams,
} from './state'
import {TeamLogo} from './TeamLogo'
import {useOnScreen} from './useOnScreen'
import {WatchersRow} from './WatchersRow'

const LOGO = 18
const LIST_LIMIT = 6
const BOARD_LIMIT = 5
const STANDINGS_AROUND = 3

function isLive(g: {status: string}) {
  return (
    g.status === 'live' || g.status === 'halftime' || g.status === 'interval'
  )
}

/** On now, or held up and expected back the same day: worth asking for often. */
function isOn(g: PanelGame) {
  return isLive(g) || (g.status === 'delayed' && hasStarted(g))
}

function SectionTitle({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.text_xs,
        a.font_semi_bold,
        {textTransform: 'uppercase', letterSpacing: 0.5},
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}

function Muted({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}

function TextToggle({label, onPress}: {label: string; onPress: () => void}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[a.justify_center, a.self_start, {minHeight: 24}]}>
      <Text style={[a.text_xs, a.font_medium, {color: t.palette.primary_500}]}>
        {label}
      </Text>
    </Pressable>
  )
}

function Logo({uri}: {uri?: string}) {
  return <TeamLogo uri={uri} size={LOGO} />
}

function SideRow({
  game,
  at,
  covered,
}: {
  game: PanelGame
  at: 'away' | 'home'
  covered: boolean
}) {
  const t = useTheme()
  const side: PanelSide = game[at]
  const showScore = !covered && showsScore(game)
  const winner = !covered && getWinner(game) === at
  const tennis = game.sport === 'tennis'
  // A side that isn't known yet says what will fill it.
  const waiting = getPlaceholder(side)
  if (waiting) {
    return (
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <Logo />
        <Text
          numberOfLines={2}
          style={[a.flex_1, a.text_sm, a.italic, t.atoms.text_contrast_medium]}>
          {waiting}
        </Text>
      </View>
    )
  }
  return (
    <View style={[a.flex_row, a.align_center, a.gap_xs]}>
      {tennis ? null : <Logo uri={side.logoUrl} />}
      <Text
        numberOfLines={tennis ? 2 : 1}
        style={[a.flex_1, a.text_sm, winner && a.font_semi_bold]}>
        {side.rank ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {side.rank}{' '}
          </Text>
        ) : null}
        {side.name}
      </Text>
      {tennis && showScore ? <SetScores game={game} side={at} small /> : null}
      {showScore && (
        <Text style={[a.text_sm, winner && a.font_semi_bold]}>
          {side.score}
        </Text>
      )}
    </View>
  )
}

function ExpandedGame({game}: {game: PanelGame}) {
  const live = isOn(game)
  const {currentAccount} = useSession()
  const {data, isError, isLoading} = usePanelGame(game.rkey, live)
  const record = currentAccount ? data?.record : gameFromList(game)
  return (
    <View style={[a.gap_sm]}>
      {record ? (
        <ScoreboardGameCard game={record} />
      ) : isLoading ? (
        <Muted>
          <Trans>Loading…</Trans>
        </Muted>
      ) : isError ? (
        <Muted>
          <Trans>Full scorecard isn't available for this game.</Trans>
        </Muted>
      ) : null}
      {game.status !== 'scheduled' || live ? (
        <FanBlock game={game} live={live} />
      ) : null}
    </View>
  )
}

/** Covers or shows one game's score, here and in posts, against what spoiler mode would do. */
function SpoilerEye({
  game,
  cover,
}: {
  game: Pick<PanelGame, 'title'>
  cover: GameCover
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {covered, eye} = cover
  if (!eye) return null
  const Icon = covered ? EyeSlashIcon : EyeIcon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        eye.failed
          ? l`Your spoiler setting couldn't be loaded`
          : covered
            ? l`Show the score of ${game.title}`
            : l`Cover the score of ${game.title}`
      }
      accessibilityHint={l`Changes spoiler mode for this game only`}
      disabled={!eye.toggle}
      hitSlop={8}
      onPress={eye.toggle}
      style={[a.p_xs]}>
      <Icon
        size="sm"
        style={[covered ? t.atoms.text : t.atoms.text_contrast_low]}
      />
    </Pressable>
  )
}

/** In a covered score's place. A tap shows this one game, like the eye. */
function CoveredScore({
  game,
  cover,
}: {
  game: Pick<PanelGame, 'title'>
  cover: GameCover
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={l`Show the score of ${game.title}`}
      accessibilityHint={l`Changes spoiler mode for this game only`}
      disabled={!cover.eye?.toggle}
      onPress={cover.eye?.toggle}
      style={[
        a.justify_center,
        a.rounded_xs,
        a.px_sm,
        {minHeight: 32},
        t.atoms.bg_contrast_50,
      ]}>
      <Text style={[a.text_xs, a.font_semi_bold, t.atoms.text_contrast_medium]}>
        <Trans>Show</Trans>
      </Text>
    </Pressable>
  )
}

function GameRow({
  game,
  tag,
  others = [],
}: {
  game: PanelGame
  tag?: string
  /** The list it is in: the first game of a doubleheader says so only next to the second. */
  others?: PanelGame[]
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [expanded, setExpanded] = useState(false)
  const live = isLive(game)
  const {ref, isOnScreen} = useOnScreen()
  const now = useTickEveryMinute(isOn(game))
  const cover = useGameCover(game)
  // Before a start there's nothing to cover
  const covered = cover.covered && hasStarted(game)
  const note = covered
    ? getGameNumberLabel(game, others)
    : noteText(game, others)
  const status = covered ? coveredStatusText(game) : statusText(game)
  const time = isOn(game) && !covered ? scoreTime(game, now) : undefined
  const [top, bottom] = getSides(game)
  return (
    <View ref={ref} style={[a.gap_xs]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          covered
            ? l`${game.title}, ${status}. The score is covered`
            : time
              ? l`${game.line}, as of ${time}. Show the full scorecard`
              : l`${game.line}. Show the full scorecard`
        }
        aria-expanded={expanded}
        onPress={() => setExpanded(v => !v)}
        style={[a.flex_row, a.align_center, a.gap_sm, {paddingVertical: 2}]}>
        <View style={[a.flex_1, a.gap_2xs]}>
          <SideRow game={game} at={top} covered={covered} />
          <SideRow game={game} at={bottom} covered={covered} />
        </View>
        {covered ? <CoveredScore game={game} cover={cover} /> : null}
        <SpoilerEye game={game} cover={cover} />
        <View
          style={[
            a.align_end,
            a.flex_shrink_0,
            // A start time fits on one line, and "Dec 29, time not set" on two
            {minWidth: 64, maxWidth: getUnsetStart(game) ? 76 : 100},
          ]}>
          {tag ? (
            <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>{tag}</Text>
          ) : null}
          <Text
            numberOfLines={2}
            style={[
              a.text_xs,
              a.text_right,
              live
                ? [a.font_semi_bold, {color: t.palette.negative_500}]
                : isNewStatus(game.status)
                  ? a.font_semi_bold
                  : t.atoms.text_contrast_medium,
            ]}>
            {status}
          </Text>
          {time ? (
            <Text style={[a.text_xs, t.atoms.text_contrast_low]}>
              <Trans>as of {time}</Trans>
            </Text>
          ) : null}
        </View>
      </Pressable>
      {note ? (
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>{note}</Text>
      ) : null}
      <WatchersRow
        uri={gameUri(game.rkey)}
        live={isOn(game)}
        enabled={isOnScreen && game.status !== 'scheduled'}
        over={isOver(game)}
      />
      {expanded &&
        (covered ? (
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans>The score is covered. Tap Show to see this game.</Trans>
          </Text>
        ) : (
          <ExpandedGame game={game} />
        ))}
    </View>
  )
}

function StandingsTable({table}: {table: NonNullable<PanelTeam['standings']>}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [all, setAll] = useState(false)
  const mineAt = table.rows.findIndex(r => r.mine)
  const fits = table.rows.length <= STANDINGS_AROUND * 2 + 2
  let rows: PanelStandingsRow[] = table.rows
  if (!all && !fits) {
    const from = Math.max(0, mineAt - STANDINGS_AROUND)
    rows = table.rows.slice(from, from + STANDINGS_AROUND * 2 + 1)
  }
  return (
    <View style={[a.gap_2xs]}>
      <Text style={[a.text_xs, a.font_medium, t.atoms.text_contrast_medium]}>
        {table.name}
        {table.season ? ` · ${table.season}` : ''}
      </Text>
      {rows.map(r => (
        <View
          key={r.name}
          style={[
            a.flex_row,
            a.align_center,
            a.gap_xs,
            a.rounded_xs,
            {paddingHorizontal: 4, paddingVertical: 1},
            r.mine && t.atoms.bg_contrast_50,
          ]}>
          <Text style={[a.text_xs, {width: 18}, t.atoms.text_contrast_medium]}>
            {r.position}
          </Text>
          <Text
            numberOfLines={1}
            style={[a.flex_1, a.text_xs, r.mine && a.font_semi_bold]}>
            {r.name}
          </Text>
          <Text style={[a.text_xs, r.mine && a.font_semi_bold]}>{r.score}</Text>
          {tablePoints(r) !== undefined ? (
            <Text style={[a.text_xs, a.font_semi_bold]}>
              <Trans>{tablePoints(r)} pts</Trans>
            </Text>
          ) : null}
        </View>
      ))}
      {!fits && (
        <TextToggle
          label={all ? l`Show less` : l`Show full table`}
          onPress={() => setAll(v => !v)}
        />
      )}
    </View>
  )
}

function TeamCard({fav}: {fav: FavoriteTeam}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {data, isError} = usePanelTeam(fav.league, fav.team)
  const {data: follows} = useFollowerCount(fav.league, fav.team)
  const actions = useFavoriteActions()
  const name = data?.team.name || savedName(fav) || fav.team
  const lastDay = data?.last ? dayText(data.last) : undefined
  const followers = follows?.followers
  const [standings, setStandings] = useState(false)
  return (
    <View style={[a.gap_xs, a.pb_sm, a.border_b, t.atoms.border_contrast_low]}>
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <Logo uri={data?.team.logoUrl} />
        <Text numberOfLines={2} style={[a.flex_1, a.text_sm, a.font_semi_bold]}>
          {name}
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {`  ${(data?.leagueLabel ?? fav.league.toUpperCase()).replace(/ /g, '\u00a0')}`}
          </Text>
        </Text>
        {followers !== undefined ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {followers === 1 ? (
              <Trans>1 follower</Trans>
            ) : (
              <Trans>{followers} followers</Trans>
            )}
          </Text>
        ) : null}
        <Button
          label={l`Remove ${name}`}
          size="tiny"
          variant="ghost"
          color="secondary"
          shape="round"
          onPress={() =>
            void actions
              .remove(fav)
              .catch(e => Toast.show(errorText(e), {type: 'error'}))
          }>
          <ButtonIcon icon={TimesIcon} size="xs" />
        </Button>
      </View>
      {isError && !data ? (
        <Muted>
          <Trans>Couldn't load this team.</Trans>
        </Muted>
      ) : data ? (
        <>
          {data.live ? <GameRow game={data.live} tag={l`Live`} /> : null}
          {!data.live && data.last ? (
            <GameRow
              game={data.last}
              tag={lastDay ? l`Last, ${lastDay}` : l`Last`}
            />
          ) : null}
          {data.next ? (
            <GameRow
              game={data.next}
              tag={l({message: 'Next', context: "a team's next game"})}
            />
          ) : null}
          {data.standings ? (
            <>
              <TextToggle
                label={standings ? l`Hide standings` : l`Standings`}
                onPress={() => setStandings(v => !v)}
              />
              {standings ? <StandingsTable table={data.standings} /> : null}
            </>
          ) : null}
        </>
      ) : (
        <Muted>
          <Trans>Loading…</Trans>
        </Muted>
      )}
    </View>
  )
}

type Candidate = FavoriteTeam & {leagueLabel?: string; logoUrl?: string}

export function AddTeam({
  favorites,
  focus = false,
}: {
  favorites: FavoriteTeam[]
  /** Puts the cursor in the field, when somebody asked for it. */
  focus?: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const auth = useScorecardAuth()
  const actions = useFavoriteActions()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Candidate[] | null>(null)
  const [error, setError] = useState<string>()
  const abort = useRef<AbortController | null>(null)
  const input = useRef<React.ComponentRef<typeof TextInput>>(null)
  useEffect(() => {
    if (focus) input.current?.focus()
  }, [focus])

  // Searches on Enter only: /search shares the composer's 10-a-minute limit.
  const onSubmit = async () => {
    const q = query.trim()
    if (!q) return
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setError(undefined)
    try {
      const {games} = await searchScorecards(q, ctl.signal, auth)
      const seen = new Map<string, Candidate>()
      const words = q.toLowerCase().split(/\s+/)
      const hits = (name: string) =>
        words.some(w => name.toLowerCase().includes(w))
      const first: Candidate[] = []
      for (const g of games) {
        // The bot finds cricket games, but has no page for a cricket team
        if (g.kind !== 'game' || g.leagueLabel?.startsWith('🏏')) continue
        for (const s of [g.away, g.home]) {
          if (!s?.abbreviation || !s.name || getPlaceholder(s)) continue
          const key = `${g.league}:${s.abbreviation}`
          if (seen.has(key)) continue
          const c = {
            league: g.league,
            team: s.abbreviation,
            name: s.name,
            leagueLabel: g.leagueLabel,
            logoUrl: s.logoUrl,
          }
          seen.set(key, c)
          if (hits(s.name)) first.push(c)
        }
      }
      setResults(first.length ? first : [...seen.values()])
    } catch (e) {
      if (!ctl.signal.aborted) setError(errorText(e))
    }
  }

  if (!auth) return <SignInForTeams />
  return (
    <View style={[a.gap_xs]}>
      <SportsInput
        ref={input}
        accessibilityLabel={l`Add a team`}
        placeholder={
          IS_WEB_TOUCH_DEVICE ? l`Add a team` : l`Add a team, then press Enter`
        }
        enterKeyHint="search"
        value={query}
        onChangeText={v => {
          setQuery(v)
          if (!v) setResults(null)
        }}
        onSubmitEditing={onSubmit}
      />
      {error ? <Muted>{error}</Muted> : null}
      {results?.length === 0 && (
        <Muted>
          <Trans>No teams found.</Trans>
        </Muted>
      )}
      {results?.map(c => {
        const added = isFavorite(favorites, c.league, c.team)
        return (
          <View
            key={`${c.league}:${c.team}`}
            style={[a.flex_row, a.align_center, a.gap_xs]}>
            <Logo uri={c.logoUrl} />
            <Text numberOfLines={1} style={[a.flex_1, a.text_sm]}>
              {c.name}
              <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                {c.leagueLabel ? `  ${c.leagueLabel}` : ''}
              </Text>
            </Text>
            {added ? (
              <Muted>
                <Trans>Added</Trans>
              </Muted>
            ) : (
              <Button
                label={l`Add ${c.name}`}
                size="tiny"
                variant="ghost"
                color="primary"
                shape="round"
                onPress={() =>
                  void actions
                    .add({league: c.league, team: c.team, name: c.name})
                    .catch(e => Toast.show(errorText(e), {type: 'error'}))
                }>
                <ButtonIcon icon={PlusIcon} size="xs" />
              </Button>
            )}
          </View>
        )
      })}
    </View>
  )
}

function groupByLeague(games: PanelGame[]) {
  const groups = new Map<string, PanelGame[]>()
  for (const g of games) {
    const list = groups.get(g.leagueLabel)
    if (list) list.push(g)
    else groups.set(g.leagueLabel, [g])
  }
  return [...groups.entries()]
}

/** Some of a list's games by league. What a folded league counts, and doubleheaders, go by the whole list. */
function GameGroups({shown, games}: {shown: PanelGame[]; games: PanelGame[]}) {
  const groups = groupByLeague(shown)
  const collapsed = useCollapsedLeagues()
  return (
    <>
      {groups.map(([label, list]) => {
        const league = list[0]?.league ?? label
        const folded = collapsed.includes(league)
        return (
          <View key={label} style={[a.gap_xs]}>
            <LeagueHeading
              league={league}
              label={label}
              folded={folded}
              count={games.filter(g => g.leagueLabel === label).length}
            />
            {!folded &&
              list.map(g => <GameRow key={g.rkey} game={g} others={games} />)}
          </View>
        )
      })}
    </>
  )
}

/** A league's heading; tap to fold its games away (remembered per league, across sections). */
function LeagueHeading({
  league,
  label,
  folded,
  count,
}: {
  league: string
  label: string
  folded: boolean
  count?: number
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const name = labelWithoutEmoji(label, league)
  const Chevron = folded ? ChevronRightIcon : ChevronDownIcon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={folded ? l`Show ${name}` : l`Hide ${name}`}
      accessibilityHint={l`Folds this league's games away or shows them again`}
      aria-expanded={!folded}
      onPress={() => toggleLeagueCollapsed(league)}
      style={[a.flex_row, a.align_center, a.gap_xs, {minHeight: 24}]}>
      <LeagueLogo league={league} />
      <Text
        style={[
          a.flex_1,
          a.text_xs,
          a.font_medium,
          t.atoms.text_contrast_medium,
        ]}>
        {name}
        {folded && count ? ` · ${count}` : ''}
      </Text>
      <Chevron size="xs" style={[t.atoms.text_contrast_medium]} />
    </Pressable>
  )
}

/** The first games of a list, and the rest on demand. */
function GameList({games}: {games: PanelGame[]}) {
  const {t: l} = useLingui()
  const [all, setAll] = useState(false)
  const first = shorten(games, useCollapsedLeagues(), LIST_LIMIT)
  return (
    <>
      <GameGroups shown={all ? games : first} games={games} />
      {first.length < games.length && (
        <TextToggle
          label={all ? l`Show less` : l`Show all ${games.length}`}
          onPress={() => setAll(v => !v)}
        />
      )}
    </>
  )
}

function Collapsible({title, games}: {title: string; games: PanelGame[]}) {
  if (!games.length) return null
  return (
    <View style={[a.gap_sm]}>
      <SectionTitle>{title}</SectionTitle>
      <GameList games={games} />
    </View>
  )
}

function BoardCard({board}: {board: PanelBoard}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [all, setAll] = useState(false)
  const cover = useBoardCover(board)
  const folded = useCollapsedLeagues().includes(board.league)
  const hidden = folded || cover.covered
  const rows = hidden ? [] : all ? board.rows : board.rows.slice(0, BOARD_LIMIT)
  return (
    <View style={[a.gap_2xs]}>
      <LeagueHeading
        league={board.league}
        label={board.leagueLabel}
        folded={folded}
      />
      {!folded && (
        <View style={[a.flex_row, a.align_center, a.gap_xs]}>
          <Text
            numberOfLines={1}
            style={[a.flex_1, a.text_sm, a.font_semi_bold]}>
            {board.name}
          </Text>
          <Text
            style={[
              a.text_xs,
              isLive(board)
                ? [a.font_semi_bold, {color: t.palette.negative_500}]
                : t.atoms.text_contrast_medium,
            ]}>
            {boardStatusText(board)}
          </Text>
          {cover.covered ? (
            <CoveredScore game={{title: board.name}} cover={cover} />
          ) : null}
          <SpoilerEye game={{title: board.name}} cover={cover} />
        </View>
      )}
      {rows.map((r, i) => (
        <View
          key={`${r.name}-${i}`}
          style={[a.flex_row, a.align_center, a.gap_xs]}>
          <Text style={[a.text_xs, {width: 24}, t.atoms.text_contrast_medium]}>
            {r.position}
          </Text>
          <Text numberOfLines={1} style={[a.flex_1, a.text_xs]}>
            {r.name}
          </Text>
          <Text style={[a.text_xs]}>{r.score}</Text>
        </View>
      ))}
      {!hidden && board.rows.length > BOARD_LIMIT && (
        <TextToggle
          label={all ? l`Show less` : l`Show more`}
          onPress={() => setAll(v => !v)}
        />
      )}
    </View>
  )
}

export function SportsPanel() {
  const {t: l} = useLingui()
  const [adding, setAdding] = useState(false)
  const {currentAccount} = useSession()
  const mine = useFavoriteTeams(currentAccount?.did)
  // What a visitor picked earlier can't be loaded without signing in
  const favorites = currentAccount ? mine : []
  useFavoritesSync()
  const {data, isError, error} = usePanelLive()
  return (
    <View style={[a.gap_lg]}>
      <SpoilerRow />
      <View style={[a.gap_sm]}>
        <View style={[a.flex_row, a.align_center, a.justify_between]}>
          <SectionTitle>
            <Trans>My teams</Trans>
          </SectionTitle>
          {currentAccount ? (
            <Button
              label={adding ? l`Done adding teams` : l`Add a team`}
              size="tiny"
              variant={adding ? 'solid' : 'outline'}
              color="primary"
              shape="rectangular"
              onPress={() => setAdding(v => !v)}>
              {adding ? null : <ButtonIcon icon={PlusIcon} size="xs" />}
              <ButtonText>{adding ? l`Done` : l`Add team`}</ButtonText>
            </Button>
          ) : null}
        </View>
        {adding || !favorites.length ? (
          <AddTeam favorites={favorites} focus={adding} />
        ) : null}
        {favorites.map(f => (
          <TeamCard key={`${f.league}:${f.team}`} fav={f} />
        ))}
      </View>

      <View style={[a.gap_sm]}>
        <SectionTitle>
          <Trans context="games being played at this moment">Live now</Trans>
        </SectionTitle>
        {isError && !data ? (
          <Muted>{errorText(error)}</Muted>
        ) : !data ? (
          <Muted>
            <Trans>Loading…</Trans>
          </Muted>
        ) : data.live.length ? (
          <GameList games={sortLive(data.live, favorites)} />
        ) : (
          <Muted>
            <Trans>No games are live right now.</Trans>
          </Muted>
        )}
      </View>

      <View style={[a.gap_sm]}>
        <SectionTitle>
          <Trans>Rankings</Trans>
        </SectionTitle>
        <RankingsSection />
      </View>

      {data?.leaderboards.length ? (
        <View style={[a.gap_sm]}>
          <SectionTitle>
            <Trans>Leaderboards</Trans>
          </SectionTitle>
          {data.leaderboards.map(b => (
            <BoardCard key={b.rkey} board={b} />
          ))}
        </View>
      ) : null}

      {data ? <Collapsible title={l`Coming up`} games={data.upcoming} /> : null}
      {data ? <Collapsible title={l`Final`} games={data.finals} /> : null}
    </View>
  )
}
