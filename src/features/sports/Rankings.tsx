/*
 * Rankings: the viewer's own "my top 25" per league, and the fan poll that
 * sports-index merges from everyone's lists.
 *
 * A ranking is one com.professorbutts.sports.list (purpose #ranking) plus one
 * com.professorbutts.sports.listitem per team, all in the viewer's own repo,
 * written with validate: false until the lexicons are published. They are read
 * from that repo too, right before a save as well: the index can be behind, and
 * what isn't known to be saved can't be told from what was removed. New records
 * get ranking-<league> and ranking-<league>-<abbr> as keys. Teams are
 * at://<score bot>/com.professorbutts.sports.team/<league>-<abbr>.
 */

import {useEffect, useMemo, useRef, useState} from 'react'
import {Pressable, View} from 'react-native'
import {type $Typed} from '@atproto/lex'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {countGraphemes} from 'unicode-segmenter/grapheme'

import {accumulate} from '#/lib/async/accumulate'
import {
  errorText,
  SCORE_BOT_DID,
  scorecardCall,
  searchScorecards,
} from '#/lib/scorecard'
import {usePdsClient, useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {
  ChevronBottom_Stroke2_Corner0_Rounded as DownIcon,
  ChevronTop_Stroke2_Corner0_Rounded as UpIcon,
} from '#/components/icons/Chevron'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/TimesLarge'
import {getPlaceholder} from '#/components/Post/Embed/Scoreboard/gameState'
import {useTeamNameQuery} from '#/components/Post/Embed/Scoreboard/useScoreRecordQuery'
import {Text} from '#/components/Typography'
import {IS_WEB_TOUCH_DEVICE} from '#/env'
import {com} from '#/lexicons'
import {type PanelTeam, sportsIndexCall, useScorecardAuth} from './api'
import {mergeRanking} from './rankingMerge'
import {readRepo} from './spoilerRules'
import {SportsInput} from './SportsInput'
import {
  getRankingDraft,
  type RankedTeam as Entry,
  setRankingDraft,
  useRankingDraft,
} from './state'
import {TeamLogo} from './TeamLogo'

const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
const TEAM = 'com.professorbutts.sports.team'
const RANKING = 'com.professorbutts.sports.list#ranking'
const MAX = 25
const NOTE_MAX = 100
const LOGO = 18

/* League keys are the score bot's (team uris use them); labels are for people. */
export const RANK_LEAGUES: {key: string; label: string}[] = [
  {key: 'cfb', label: 'CFB'},
  {key: 'ncaam', label: 'MBB'},
  {key: 'ncaaw', label: 'WBB'},
  {key: 'nfl', label: 'NFL'},
  {key: 'nba', label: 'NBA'},
  {key: 'nhl', label: 'NHL'},
  {key: 'mlb', label: 'MLB'},
]

export function teamUri(league: string, abbr: string) {
  return `at://${SCORE_BOT_DID}/${TEAM}/${league}-${abbr.toLowerCase()}`
}
export function parseTeamUri(
  uri: string,
): {league: string; abbr: string} | null {
  const m =
    /\/com\.professorbutts\.sports\.team\/([a-z0-9]+)-([a-z0-9-]+)$/i.exec(uri)
  return m ? {league: m[1], abbr: m[2]} : null
}
const listRkey = (league: string) => `ranking-${league}`
/** The key for a new record. One that is there already keeps its own: teams with a hyphen used to get `x`. */
const itemRkey = (league: string, subject: string) => {
  const team = subject.split('/').pop()!.toLowerCase()
  const abbr = team.slice(team.indexOf('-') + 1)
  return `ranking-${league}-${abbr.replace(/[^a-z0-9]+/g, '-')}`
}

/* --- data --- */

type SavedRecord = {rkey: string; uri: string; value: Record<string, unknown>}
type SavedLists = {lists: SavedRecord[]; items: SavedRecord[]}
type FanPoll = {
  league: string
  ballots: number
  ranking: {rank: number; subject: string; points: number; firstPlace: number}[]
}

const listsKey = (did?: string) => ['sports-panel', 'lists', did]
const pollKey = (league: string) => ['sports-panel', 'fanpoll', league]

/** All lists and their teams, as the account's own server has them. */
function useMyLists(did?: string) {
  const {agent} = usePdsClient()
  return useQuery({
    queryKey: listsKey(did),
    enabled: !!did,
    queryFn: async ({signal}): Promise<SavedLists> => {
      const read = readRepo(did!, path =>
        agent.fetchHandler(path, {method: 'GET', signal}),
      )
      const readAll = (collection: string) =>
        accumulate(async after => {
          const {records = [], cursor} = await read('listRecords', {
            collection,
            limit: '100',
            ...(after ? {cursor: after} : {}),
          })
          return {
            items: records.map(({uri, value}) => ({
              rkey: uri.split('/').pop()!,
              uri,
              value,
            })),
            // The last page has a cursor too
            cursor: records.length < 100 ? undefined : cursor,
          }
        })
      const [lists, items] = await Promise.all([readAll(LIST), readAll(ITEM)])
      return {lists, items}
    },
    staleTime: 60e3,
    retry: 1,
  })
}

type Ranking = {
  uri: string
  hasList: boolean
  /** The records of its teams, best first. */
  items: SavedRecord[]
  entries: Entry[]
}

/** The account's ranking for a league: the newest list, the poll counts only that one. */
function getRanking(
  {lists, items}: SavedLists,
  did: string,
  league: string,
): Ranking {
  const list = lists
    .filter(x => x.value.purpose === RANKING && x.value.league === league)
    .sort((x, y) =>
      String(x.value.createdAt).localeCompare(String(y.value.createdAt)),
    )
    .pop()
  const uri = list?.uri ?? `at://${did}/${LIST}/${listRkey(league)}`
  const ranked = items
    .filter(
      x => x.value.list === uri && Number.isInteger(x.value.position ?? null),
    )
    .sort((x, y) => Number(x.value.position) - Number(y.value.position))
  const entries = new Map<string, Entry>()
  for (const {value} of ranked) {
    const subject = String(value.subject)
    if (!entries.has(subject))
      entries.set(subject, {
        subject,
        note: typeof value.note === 'string' ? value.note : '',
      })
  }
  return {uri, hasList: !!list, items: ranked, entries: [...entries.values()]}
}

function useFanPoll(league: string) {
  return useQuery({
    queryKey: pollKey(league),
    queryFn: ({signal}) =>
      sportsIndexCall<FanPoll>(
        'com.professorbutts.sports.getFanPoll',
        {league},
        signal,
      ),
    staleTime: 60e3,
    retry: 1,
  })
}

/* Name and logo for a team uri, from the score bot's /panel/team (cached long). It refuses visitors. */
function useTeamInfo(subject: string) {
  const auth = useScorecardAuth()
  const ref = parseTeamUri(subject)
  return useQuery({
    queryKey: ['sports-panel', 'teaminfo', subject],
    enabled: !!ref && !!auth,
    queryFn: async ({signal}) => {
      const d = await scorecardCall<PanelTeam>(
        `/panel/team?${new URLSearchParams({league: ref!.league, team: ref!.abbr})}`,
        {signal},
        auth,
      )
      return d.team
    },
    staleTime: 6 * 3600e3,
    gcTime: 6 * 3600e3,
    retry: 1,
  })
}

/* --- small pieces --- */

function Muted({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}

function TeamName({subject, fallback}: {subject: string; fallback?: string}) {
  const auth = useScorecardAuth()
  const {data} = useTeamInfo(subject)
  const ref = parseTeamUri(subject)
  const {data: recordName} = useTeamNameQuery(
    ref && !auth ? teamUri(ref.league, ref.abbr) : undefined,
  )
  return (
    <>
      <TeamLogo uri={data?.logoUrl} size={LOGO} />
      <Text numberOfLines={1} style={[a.flex_1, a.text_sm]}>
        {data?.name ||
          recordName ||
          fallback ||
          ref?.abbr.toUpperCase() ||
          subject}
      </Text>
    </>
  )
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string
  selected: boolean
  onPress: () => void
}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={selected}
      onPress={onPress}
      style={[
        a.justify_center,
        a.rounded_full,
        a.border,
        {paddingHorizontal: 8, minHeight: 24},
        selected
          ? {
              backgroundColor: t.palette.primary_500,
              borderColor: t.palette.primary_500,
            }
          : t.atoms.border_contrast_low,
      ]}>
      <Text
        style={[
          a.text_xs,
          a.font_medium,
          selected ? {color: t.palette.white} : t.atoms.text_contrast_medium,
        ]}>
        {label}
      </Text>
    </Pressable>
  )
}

/* --- my top 25 --- */

function sameEntries(x: Entry[], y: Entry[]) {
  return (
    x.length === y.length &&
    x.every((e, i) => e.subject === y[i].subject && e.note === y[i].note)
  )
}

function TeamSearch({
  league,
  taken,
  full,
  onAdd,
}: {
  league: string
  taken: Set<string>
  full: boolean
  onAdd: (e: Entry) => void
}) {
  const {t: l} = useLingui()
  const auth = useScorecardAuth()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Entry[] | null>(null)
  const [error, setError] = useState<string>()
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    setResults(null)
    setQuery('')
  }, [league])

  // Enter only: /search shares the composer's 10-a-minute limit.
  const onSubmit = async () => {
    const q = query.trim()
    if (!q) return
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setError(undefined)
    try {
      const {games} = await searchScorecards(q, ctl.signal, auth)
      const seen = new Map<string, Entry>()
      const words = q.toLowerCase().split(/\s+/)
      const hits = (name: string) =>
        words.some(w => name.toLowerCase().includes(w))
      const first: Entry[] = []
      for (const g of games) {
        if (g.kind !== 'game' || g.league !== league) continue
        for (const s of [g.away, g.home]) {
          if (!s?.abbreviation || !s.name || getPlaceholder(s)) continue
          const subject = teamUri(league, s.abbreviation)
          if (seen.has(subject)) continue
          const e = {subject, name: s.name, note: ''}
          seen.set(subject, e)
          if (hits(s.name)) first.push(e)
        }
      }
      setResults(first.length ? first : [...seen.values()])
    } catch (e) {
      if (!ctl.signal.aborted) setError(errorText(e))
    }
  }

  return (
    <View style={[a.gap_xs]}>
      <SportsInput
        accessibilityLabel={l`Add a team to your ranking`}
        placeholder={
          full
            ? l`Your top 25 is full`
            : IS_WEB_TOUCH_DEVICE
              ? l`Add a team`
              : l`Add a team, then press Enter`
        }
        enterKeyHint="search"
        editable={!full}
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
          <Trans>
            No teams in this league found. Search finds teams with a game this
            week.
          </Trans>
        </Muted>
      )}
      {results?.map(e => (
        <View key={e.subject} style={[a.flex_row, a.align_center, a.gap_xs]}>
          <Text numberOfLines={1} style={[a.flex_1, a.text_sm]}>
            {e.name}
          </Text>
          {taken.has(e.subject) ? (
            <Muted>
              <Trans>Ranked</Trans>
            </Muted>
          ) : (
            <Button
              label={l`Rank ${e.name}`}
              size="tiny"
              variant="ghost"
              color="primary"
              shape="round"
              disabled={full}
              onPress={() => onAdd(e)}>
              <ButtonIcon icon={PlusIcon} size="xs" />
            </Button>
          )}
        </View>
      ))}
    </View>
  )
}

function EntryRow({
  entry,
  index,
  count,
  onMove,
  onRemove,
  onNote,
}: {
  entry: Entry
  index: number
  count: number
  onMove: (from: number, to: number) => void
  onRemove: (i: number) => void
  onNote: (i: number, note: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [noteOpen, setNoteOpen] = useState(!!entry.note)
  const length = countGraphemes(entry.note)
  const over = length > NOTE_MAX
  return (
    <View style={[a.gap_2xs]}>
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <Text
          style={[
            a.text_xs,
            a.font_semi_bold,
            {width: 20},
            t.atoms.text_contrast_medium,
          ]}>
          {index + 1}
        </Text>
        <TeamName subject={entry.subject} fallback={entry.name} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l`Add a note`}
          aria-expanded={noteOpen}
          onPress={() => setNoteOpen(v => !v)}
          style={[a.justify_center, {minHeight: 24}]}>
          <Text style={[a.text_xs, {color: t.palette.primary_500}]}>
            {noteOpen ? l`Hide note` : l`Note`}
          </Text>
        </Pressable>
        <Button
          label={l`Move up`}
          size="tiny"
          variant="ghost"
          color="secondary"
          shape="round"
          disabled={index === 0}
          onPress={() => onMove(index, index - 1)}>
          <ButtonIcon icon={UpIcon} size="xs" />
        </Button>
        <Button
          label={l`Move down`}
          size="tiny"
          variant="ghost"
          color="secondary"
          shape="round"
          disabled={index === count - 1}
          onPress={() => onMove(index, index + 1)}>
          <ButtonIcon icon={DownIcon} size="xs" />
        </Button>
        <Button
          label={l`Remove from ranking`}
          size="tiny"
          variant="ghost"
          color="secondary"
          shape="round"
          onPress={() => onRemove(index)}>
          <ButtonIcon icon={TimesIcon} size="xs" />
        </Button>
      </View>
      {noteOpen ? (
        <SportsInput
          accessibilityLabel={l`Note`}
          placeholder={l`Why here? (optional, ${NOTE_MAX} characters)`}
          value={entry.note}
          onChangeText={v => onNote(index, v)}
          style={[
            a.text_xs,
            a.py_2xs,
            {marginLeft: 20},
            over && {borderColor: t.palette.negative_500},
          ]}
        />
      ) : null}
      {over ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[a.text_xs, {marginLeft: 20, color: t.palette.negative_500}]}>
          <Trans>
            This note has {length} characters. Shorten it to {NOTE_MAX} to save
            your ranking.
          </Trans>
        </Text>
      ) : null}
    </View>
  )
}

function MyRanking({league}: {league: string}) {
  const {t: l} = useLingui()
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const queryClient = useQueryClient()
  const {data, isError, refetch} = useMyLists(did)
  const saved = useMemo(
    () => (did && data ? getRanking(data, did, league) : undefined),
    [data, did, league],
  )

  const draft = useRankingDraft(did, league)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string>()
  useEffect(() => setStatus(undefined), [league])

  // The saved list isn't the one the draft was made from. During a save it's about to be.
  const isOutdated =
    !!draft && !!saved && !saving && !sameEntries(draft.base, saved.entries)
  const entries = useMemo(() => {
    if (!draft || !saved) return saved?.entries ?? []
    return isOutdated
      ? mergeRanking(draft.base, draft.entries, saved.entries)
      : draft.entries
  }, [draft, saved, isOutdated])
  const dirty = !!draft && !!saved && !sameEntries(entries, saved.entries)
  // All of it is saved: from here on what's saved counts
  useEffect(() => {
    if (did && draft && saved && !dirty && !saving)
      setRankingDraft(did, league, null)
  }, [did, league, draft, saved, dirty, saving])

  const taken = useMemo(() => new Set(entries.map(e => e.subject)), [entries])
  const tooLong = entries.some(e => countGraphemes(e.note) > NOTE_MAX)

  const edit = (fn: (list: Entry[]) => Entry[]) => {
    if (!did || !saved) return
    setStatus(undefined)
    setRankingDraft(did, league, {
      entries: fn([...entries]),
      base: draft && !isOutdated ? draft.base : saved.entries,
    })
  }
  const onMove = (from: number, to: number) =>
    edit(list => {
      const [e] = list.splice(from, 1)
      list.splice(to, 0, e)
      return list
    })
  const onRemove = (i: number) =>
    edit(list => {
      list.splice(i, 1)
      return list
    })
  const onNote = (i: number, note: string) =>
    edit(list => {
      list[i] = {...list[i], note}
      return list
    })
  const onAdd = (e: Entry) =>
    edit(list => (list.length >= MAX ? list : [...list, e]))

  const onSave = async () => {
    if (!did || !saved || !dirty) return
    const mine = {entries, base: saved.entries}
    setRankingDraft(did, league, mine)
    setSaving(true)
    setStatus(undefined)
    try {
      const {data: now} = await refetch({throwOnError: true})
      const current = getRanking(now!, did, league)
      // Changed on another device: this shows both together, to be saved with another tap
      if (!sameEntries(current.entries, saved.entries)) return
      const list = entries.map(e => ({...e, note: e.note.trim()}))
      const keys = new Set(now!.items.map(x => x.rkey))
      await saveRanking(client, did, league, current, list, keys)
      const next = getRankingDraft(did, league)
      if (next)
        setRankingDraft(did, league, {
          entries: next === mine ? list : next.entries,
          base: list,
        })
      setStatus(l`Saved.`)
      await refetch()
      // The indexer sees the writes on Jetstream within a second or two.
      setTimeout(
        () => void queryClient.invalidateQueries({queryKey: pollKey(league)}),
        2500,
      )
    } catch (e) {
      setStatus(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  if (!did)
    return (
      <Muted>
        <Trans>Sign in to make a ranking.</Trans>
      </Muted>
    )
  if (!saved)
    return isError ? (
      <View style={[a.gap_xs, a.align_start]}>
        <Muted>
          <Trans>Couldn't load your saved ranking.</Trans>
        </Muted>
        <Button
          label={l`Try again`}
          size="tiny"
          color="secondary"
          onPress={() => void refetch()}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    ) : (
      <Muted>
        <Trans>Loading…</Trans>
      </Muted>
    )

  return (
    <View style={[a.gap_sm]}>
      {isOutdated && dirty ? (
        <Muted>
          <Trans>
            Your saved ranking has changed since you began. This is that one
            with your changes. Look it over, then save it.
          </Trans>
        </Muted>
      ) : null}
      {entries.length === 0 ? (
        <Muted>
          <Trans>No teams yet. Add up to 25, best first.</Trans>
        </Muted>
      ) : (
        entries.map((e, i) => (
          <EntryRow
            key={e.subject}
            entry={e}
            index={i}
            count={entries.length}
            onMove={onMove}
            onRemove={onRemove}
            onNote={onNote}
          />
        ))
      )}
      <TeamSearch
        league={league}
        taken={taken}
        full={entries.length >= MAX}
        onAdd={onAdd}
      />
      {entries.length > MAX ? (
        <Muted>
          <Trans>
            A ranking has up to {MAX} teams. Remove some to save it.
          </Trans>
        </Muted>
      ) : null}
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <Button
          label={l`Save ranking`}
          size="small"
          variant="solid"
          color="primary"
          disabled={!dirty || saving || tooLong || entries.length > MAX}
          onPress={onSave}>
          <ButtonText>{saving ? l`Saving…` : l`Save ranking`}</ButtonText>
        </Button>
        {dirty ? (
          <Button
            label={l`Discard changes`}
            size="small"
            variant="ghost"
            color="secondary"
            disabled={saving}
            onPress={() => setRankingDraft(did, league, null)}>
            <ButtonText>
              <Trans>Discard</Trans>
            </ButtonText>
          </Button>
        ) : null}
        <Muted>{status ?? `${entries.length}/${MAX}`}</Muted>
      </View>
    </View>
  )
}

type Client = ReturnType<typeof usePdsClient>
type Nsid = `${string}.${string}.${string}`
type Write =
  | $Typed<com.atproto.repo.applyWrites.Create>
  | $Typed<com.atproto.repo.applyWrites.Update>
  | $Typed<com.atproto.repo.applyWrites.Delete>

/** Writes what differs from `saved`, all of it or nothing. `keys` are all that the account's teams have. */
async function saveRanking(
  client: Client,
  did: string,
  league: string,
  saved: Ranking,
  draft: Entry[],
  keys: Set<string>,
) {
  const createdAt = new Date().toISOString()
  const collection = ITEM as Nsid
  const writes: Write[] = []
  if (!saved.hasList) {
    writes.push({
      $type: 'com.atproto.repo.applyWrites#create',
      collection: LIST as Nsid,
      rkey: listRkey(league),
      value: {
        $type: LIST as Nsid,
        name: `my top 25 (${league})`,
        purpose: RANKING,
        league,
        createdAt,
      },
    })
  }
  draft.forEach(({subject, note}, i) => {
    const prev = saved.items.find(x => x.value.subject === subject)
    if (prev?.value.position === i + 1 && (prev.value.note ?? '') === note)
      return
    const value = {
      $type: ITEM as Nsid,
      list: saved.uri,
      subject,
      position: i + 1,
      createdAt,
      ...(note ? {note} : {}),
    }
    if (prev) {
      writes.push({
        $type: 'com.atproto.repo.applyWrites#update',
        collection,
        rkey: prev.rkey,
        value,
      })
      return
    }
    const rkey = itemRkey(league, subject)
    writes.push({
      $type: 'com.atproto.repo.applyWrites#create',
      collection,
      // Another list's team can have it. Then the server picks one.
      ...(keys.has(rkey) ? {} : {rkey}),
      value,
    })
  })
  for (const {rkey, value} of saved.items) {
    if (!draft.some(e => e.subject === value.subject))
      writes.push({
        $type: 'com.atproto.repo.applyWrites#delete',
        collection,
        rkey,
      })
  }
  if (!writes.length) return
  await client.call(com.atproto.repo.applyWrites, {
    repo: did as `did:${string}:${string}`,
    writes,
    validate: false,
  })
}

/* --- fan poll --- */

function FanPollView({league}: {league: string}) {
  const t = useTheme()
  const {data, isLoading, isError} = useFanPoll(league)
  if (isLoading)
    return (
      <Muted>
        <Trans>Loading…</Trans>
      </Muted>
    )
  if (isError || !data)
    return (
      <Muted>
        <Trans>Couldn't load the fan poll.</Trans>
      </Muted>
    )
  const ballots = data.ballots
  if (!data.ranking.length)
    return (
      <Muted>
        <Trans>No ballots yet. Save your top 25 to start the poll.</Trans>
      </Muted>
    )
  return (
    <View style={[a.gap_2xs]}>
      <Muted>
        {ballots === 1 ? (
          <Trans>1 ballot</Trans>
        ) : (
          <Trans>{ballots} ballots</Trans>
        )}
      </Muted>
      {data.ranking.map(r => (
        <View
          key={r.subject}
          style={[a.flex_row, a.align_center, a.gap_xs, {paddingVertical: 1}]}>
          <Text
            style={[
              a.text_xs,
              a.font_semi_bold,
              {width: 20},
              t.atoms.text_contrast_medium,
            ]}>
            {r.rank}
          </Text>
          <TeamName subject={r.subject} />
          {r.firstPlace ? (
            <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
              ({r.firstPlace})
            </Text>
          ) : null}
          <Text
            style={[a.text_xs, a.font_medium, {minWidth: 32}, a.text_right]}>
            {r.points}
          </Text>
        </View>
      ))}
      <Text style={[a.text_2xs, t.atoms.text_contrast_low]}>
        <Trans>
          Points: a ballot of N teams gives N to #1 down to 1. First-place votes
          in parentheses.
        </Trans>
      </Text>
    </View>
  )
}

/* --- the section --- */

export function RankingsSection() {
  const {t: l} = useLingui()
  const [league, setLeague] = useState('cfb')
  const [view, setView] = useState<'mine' | 'poll'>('poll')
  return (
    <View style={[a.gap_sm]}>
      <View style={[a.flex_row, a.flex_wrap, a.gap_xs]}>
        {RANK_LEAGUES.map(x => (
          <Chip
            key={x.key}
            label={x.label}
            selected={league === x.key}
            onPress={() => setLeague(x.key)}
          />
        ))}
      </View>
      <View style={[a.flex_row, a.gap_xs]}>
        <Chip
          label={l`Fan poll`}
          selected={view === 'poll'}
          onPress={() => setView('poll')}
        />
        <Chip
          label={l`My top 25`}
          selected={view === 'mine'}
          onPress={() => setView('mine')}
        />
      </View>
      {view === 'poll' ? (
        <FanPollView league={league} />
      ) : (
        <MyRanking league={league} />
      )}
    </View>
  )
}

/* --- follower count for "My teams" --- */

export function useFollowerCount(league: string, abbr: string) {
  const subject = teamUri(league, abbr)
  return useQuery({
    queryKey: ['sports-panel', 'followers', subject],
    queryFn: ({signal}) =>
      sportsIndexCall<{followers: number}>(
        'com.professorbutts.sports.getFollowerCount',
        {subject},
        signal,
      ),
    staleTime: 5 * 60e3,
    retry: 1,
  })
}
