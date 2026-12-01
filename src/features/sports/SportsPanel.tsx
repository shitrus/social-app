import {useMemo, useRef, useState} from 'react'
import {Pressable, TextInput, View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'

import {errorText, searchScorecards} from '#/lib/scorecard'
import {usePreferencesQuery} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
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
import {Text} from '#/components/Typography'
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
import {RankingsSection, useFollowerCount} from './Rankings'
import {SPOILER_LABELER_DID} from './spoilerLabels'
import {favoriteKeys, isGameCovered, teamKey, toggledGame} from './spoilerRules'
import {useSaveSpoilerSettings} from './spoilers'
import {SpoilerRow} from './SpoilerToggle'
import {
  type FavoriteTeam,
  isFavorite,
  toggleLeagueCollapsed,
  useCollapsedLeagues,
  useFavoriteTeams,
  useSpoilerSettings,
} from './state'
import {WatchersRow} from './WatchersRow'

const LOGO = 18
const LIST_LIMIT = 6
const BOARD_LIMIT = 5
const STANDINGS_AROUND = 3

function isLive(g: {status: string}) {
  return g.status === 'live' || g.status === 'halftime'
}

function startText(iso: string) {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return d.toLocaleString(
    undefined,
    today
      ? {hour: 'numeric', minute: '2-digit'}
      : {weekday: 'short', hour: 'numeric', minute: '2-digit'},
  )
}

function statusText(g: PanelGame) {
  if (g.status === 'halftime') return 'Half'
  if (g.status === 'live') return [g.period, g.clock].filter(Boolean).join(' ')
  if (g.status === 'final') return g.period ? `Final/${g.period}` : 'Final'
  if (g.status === 'scheduled') return startText(g.startsAt)
  return g.status[0].toUpperCase() + g.status.slice(1)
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
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text style={[a.text_xs, a.font_medium, {color: t.palette.primary_500}]}>
        {label}
      </Text>
    </Pressable>
  )
}

function Logo({uri}: {uri?: string}) {
  if (!uri) return <View style={{width: LOGO, height: LOGO}} />
  return (
    <Image
      source={{uri}}
      style={{width: LOGO, height: LOGO}}
      contentFit="contain"
      accessibilityIgnoresInvertColors
    />
  )
}

function SideRow({
  side,
  showScore,
  winner,
}: {
  side: PanelSide
  showScore: boolean
  winner: boolean
}) {
  const t = useTheme()
  return (
    <View style={[a.flex_row, a.align_center, a.gap_xs]}>
      <Logo uri={side.logoUrl} />
      <Text
        numberOfLines={1}
        style={[a.flex_1, a.text_sm, winner && a.font_semi_bold]}>
        {side.rank ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {side.rank}{' '}
          </Text>
        ) : null}
        {side.name}
      </Text>
      {showScore && (
        <Text style={[a.text_sm, winner && a.font_semi_bold]}>
          {side.score}
        </Text>
      )}
    </View>
  )
}

function ExpandedGame({game}: {game: PanelGame}) {
  const live = isLive(game)
  const {data, isError, isLoading} = usePanelGame(game.rkey, live)
  return (
    <View style={[a.gap_sm]}>
      {data ? (
        <ScoreboardGameCard game={data.record} />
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

/** Covers or shows one game's score posts, against what spoiler mode would do (only while spoiler mode is on). */
function SpoilerEye({game}: {game: PanelGame}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const settings = useSpoilerSettings()
  const favorites = useFavoriteTeams()
  const save = useSaveSpoilerSettings()
  const {data: preferences} = usePreferencesQuery()
  const subscribed = !!preferences?.moderationPrefs.labelers.some(
    x => x.did === SPOILER_LABELER_DID,
  )
  if (!hasSession || !subscribed || settings.mode === 'off') return null
  const uri = gameUri(game.rkey)
  const teams = [game.away, game.home]
    .filter(s => s?.abbreviation)
    .map(s => teamKey(game.league, s.abbreviation as string))
  const favs = favoriteKeys(favorites)
  const covered = isGameCovered(uri, teams, settings, favs)
  const byMode = isGameCovered(uri, teams, {...settings, games: []}, favs)
  const Icon = covered ? EyeSlashIcon : EyeIcon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        covered
          ? l`Show spoilers for ${game.line}`
          : l`Cover spoilers for ${game.line}`
      }
      accessibilityHint={l`Changes spoiler mode for this game only`}
      hitSlop={8}
      onPress={() =>
        void save(toggledGame(settings, uri, covered, byMode)).catch(() => {})
      }
      style={[a.p_xs]}>
      <Icon
        size="sm"
        style={[covered ? t.atoms.text : t.atoms.text_contrast_low]}
      />
    </Pressable>
  )
}

function GameRow({game, tag}: {game: PanelGame; tag?: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [expanded, setExpanded] = useState(false)
  const live = isLive(game)
  const showScore = game.status !== 'scheduled'
  const final = game.status === 'final'
  return (
    <View style={[a.gap_xs]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={l`${game.line}. Show the full scorecard`}
        onPress={() => setExpanded(v => !v)}
        style={[a.flex_row, a.align_center, a.gap_sm, {paddingVertical: 2}]}>
        <View style={[a.flex_1, a.gap_2xs]}>
          <SideRow
            side={game.away}
            showScore={showScore}
            winner={final && game.away.score > game.home.score}
          />
          <SideRow
            side={game.home}
            showScore={showScore}
            winner={final && game.home.score > game.away.score}
          />
        </View>
        <SpoilerEye game={game} />
        <View style={[{width: 64}, a.align_end]}>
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
                : t.atoms.text_contrast_medium,
            ]}>
            {statusText(game)}
          </Text>
        </View>
      </Pressable>
      <WatchersRow
        uri={gameUri(game.rkey)}
        live={live}
        enabled={game.status !== 'scheduled'}
      />
      {expanded && <ExpandedGame game={game} />}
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
  const name = data?.team.name || fav.name
  const followers = follows?.followers
  const [standings, setStandings] = useState(false)
  return (
    <View style={[a.gap_xs, a.pb_sm, a.border_b, t.atoms.border_contrast_low]}>
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <Logo uri={data?.team.logoUrl} />
        <Text numberOfLines={1} style={[a.flex_1, a.text_sm, a.font_semi_bold]}>
          {name}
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
          onPress={() => void actions.remove(fav).catch(() => {})}>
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
            <GameRow game={data.last} tag={l`Last`} />
          ) : null}
          {data.next ? <GameRow game={data.next} tag={l`Next`} /> : null}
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

export function AddTeam({favorites}: {favorites: FavoriteTeam[]}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const auth = useScorecardAuth()
  const actions = useFavoriteActions()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Candidate[] | null>(null)
  const [error, setError] = useState<string>()
  const abort = useRef<AbortController | null>(null)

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
        if (g.kind !== 'game') continue
        for (const s of [g.away, g.home]) {
          if (!s?.abbreviation || !s.name) continue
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

  return (
    <View style={[a.gap_xs]}>
      <TextInput
        accessibilityLabel={l`Add a team`}
        placeholder={l`Add a team, then press Enter`}
        placeholderTextColor={t.atoms.text_contrast_low.color}
        value={query}
        onChangeText={v => {
          setQuery(v)
          if (!v) setResults(null)
        }}
        onSubmitEditing={onSubmit}
        style={[
          a.text_sm,
          a.rounded_sm,
          a.border,
          a.px_sm,
          a.py_xs,
          t.atoms.text,
          t.atoms.border_contrast_low,
        ]}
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
                    .catch(() => {})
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

function GameGroups({games}: {games: PanelGame[]}) {
  const groups = useMemo(() => groupByLeague(games), [games])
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
              count={list.length}
            />
            {!folded && list.map(g => <GameRow key={g.rkey} game={g} />)}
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
      accessibilityState={{expanded: !folded}}
      onPress={() => toggleLeagueCollapsed(league)}
      style={[a.flex_row, a.align_center, a.gap_xs, a.py_2xs]}>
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

function Collapsible({title, games}: {title: string; games: PanelGame[]}) {
  const {t: l} = useLingui()
  const [all, setAll] = useState(false)
  if (!games.length) return null
  return (
    <View style={[a.gap_sm]}>
      <SectionTitle>{title}</SectionTitle>
      <GameGroups games={all ? games : games.slice(0, LIST_LIMIT)} />
      {games.length > LIST_LIMIT && (
        <TextToggle
          label={all ? l`Show less` : l`Show all ${games.length}`}
          onPress={() => setAll(v => !v)}
        />
      )}
    </View>
  )
}

function BoardCard({board}: {board: PanelBoard}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [all, setAll] = useState(false)
  const folded = useCollapsedLeagues().includes(board.league)
  const rows = folded ? [] : all ? board.rows : board.rows.slice(0, BOARD_LIMIT)
  return (
    <View style={[a.gap_2xs]}>
      <LeagueHeading
        league={board.league}
        label={board.leagueLabel}
        folded={folded}
      />
      {!folded && (
        <Text numberOfLines={1} style={[a.text_sm, a.font_semi_bold]}>
          {board.name}
        </Text>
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
      {!folded && board.rows.length > BOARD_LIMIT && (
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
  const favorites = useFavoriteTeams()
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
        </View>
        {adding || !favorites.length ? <AddTeam favorites={favorites} /> : null}
        {favorites.map(f => (
          <TeamCard key={`${f.league}:${f.team}`} fav={f} />
        ))}
      </View>

      <View style={[a.gap_sm]}>
        <SectionTitle>
          <Trans>Live now</Trans>
        </SectionTitle>
        {isError && !data ? (
          <Muted>{errorText(error)}</Muted>
        ) : !data ? (
          <Muted>
            <Trans>Loading…</Trans>
          </Muted>
        ) : data.live.length ? (
          <GameGroups games={data.live} />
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
