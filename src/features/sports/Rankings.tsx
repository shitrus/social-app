/*
 * Rankings: the viewer's own "my top 25" per league, and the fan poll that
 * sports-index merges from everyone's lists.
 *
 * A ranking is one com.professorbutts.sports.list (purpose #ranking) plus one
 * com.professorbutts.sports.listitem per team, all in the viewer's own repo,
 * written with validate: false until the lexicons are published. Record keys are
 * fixed per league and team (ranking-<league>, ranking-<league>-<abbr>), so a
 * re-save can update and delete items without knowing their uris. Teams are
 * at://<score bot>/com.professorbutts.sports.team/<league>-<abbr>.
 */

import {useEffect, useMemo, useRef, useState} from 'react'
import {Pressable, View} from 'react-native'
import {type $Typed} from '@atproto/lex'
import {t as translate} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {countGraphemes} from 'unicode-segmenter/grapheme'

import {
  errorText,
  SCORE_BOT_DID,
  scorecardCall,
  searchScorecards,
  ServiceError,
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
import {Text} from '#/components/Typography'
import {IS_WEB_TOUCH_DEVICE} from '#/env'
import {com} from '#/lexicons'
import {type PanelTeam, sportsIndexCall, useScorecardAuth} from './api'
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
/* Teams with a hyphen (cfb-m-oh) were saved as `x`. An existing record is found by its key, so that stays. */
export const itemRkey = (league: string, subject: string) => {
  const abbr = parseTeamUri(subject)?.abbr
  return `ranking-${league}-${!abbr || abbr.includes('-') ? 'x' : abbr}`
}

/* --- data --- */

type IndexedList = {
  uri: string
  did: string
  name: string | null
  purpose: string | null
  league: string | null
  created_at: string | null
  items: {subject: string; position: number | null; note: string | null}[]
}
type FanPoll = {
  league: string
  ballots: number
  ranking: {rank: number; subject: string; points: number; firstPlace: number}[]
}

export const listsKey = (did?: string) => ['sports-panel', 'lists', did]
const pollKey = (league: string) => ['sports-panel', 'fanpoll', league]

export function useMyLists(did?: string) {
  return useQuery({
    queryKey: listsKey(did),
    enabled: !!did,
    queryFn: ({signal}) =>
      sportsIndexCall<{lists: IndexedList[]}>(
        'com.professorbutts.sports.getLists',
        {actor: did!},
        signal,
      ),
    staleTime: 60e3,
    retry: 1,
  })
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

/* Name and logo for a team uri, from the score bot's /panel/team (cached long). */
function useTeamInfo(subject: string) {
  const auth = useScorecardAuth()
  const ref = parseTeamUri(subject)
  return useQuery({
    queryKey: ['sports-panel', 'teaminfo', subject],
    enabled: !!ref,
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
  const {data} = useTeamInfo(subject)
  const ref = parseTeamUri(subject)
  return (
    <>
      <TeamLogo uri={data?.logoUrl} size={LOGO} />
      <Text numberOfLines={1} style={[a.flex_1, a.text_sm]}>
        {data?.name || fallback || ref?.abbr.toUpperCase() || subject}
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
  const {data, isLoading, isError} = useMyLists(did)

  const saved = useMemo(() => {
    const lists = (data?.lists || []).filter(
      x => x.purpose === RANKING && x.league === league,
    )
    const list = lists[lists.length - 1] // newest; the poll counts only that one
    const entries: Entry[] = (list?.items || [])
      .filter(i => i.position !== null)
      .map(i => ({subject: i.subject, note: i.note || ''}))
    return {list, entries}
  }, [data, league])

  const draft = useRankingDraft(did, league)
  const setDraft = (next: Entry[] | null) => {
    if (did) setRankingDraft(did, league, next)
  }
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string>()
  useEffect(() => setStatus(undefined), [league])
  // Saved, and the index has it: from here on what's saved counts
  useEffect(() => {
    if (did && data && draft && sameEntries(draft, saved.entries))
      setRankingDraft(did, league, null)
  }, [did, league, data, draft, saved])

  const entries = draft ?? saved.entries
  const dirty = draft !== null && !sameEntries(draft, saved.entries)
  const taken = useMemo(() => new Set(entries.map(e => e.subject)), [entries])
  const tooLong = entries.some(e => countGraphemes(e.note) > NOTE_MAX)

  const edit = (fn: (list: Entry[]) => Entry[]) => {
    setStatus(undefined)
    setDraft(fn([...entries]))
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
    if (!did || !draft) return
    setSaving(true)
    setStatus(undefined)
    try {
      const list = draft.map(e => ({...e, note: e.note.trim()}))
      await saveRanking(client, did, league, saved, list)
      if (getRankingDraft(did, league) === draft) setDraft(list)
      setStatus(l`Saved.`)
      // The indexer sees the writes on Jetstream within a second or two.
      setTimeout(() => {
        // The draft stays: once the index catches up it equals what's saved.
        void queryClient.invalidateQueries({queryKey: listsKey(did)})
        void queryClient.invalidateQueries({queryKey: pollKey(league)})
      }, 2500)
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
  if (isLoading)
    return (
      <Muted>
        <Trans>Loading…</Trans>
      </Muted>
    )

  return (
    <View style={[a.gap_sm]}>
      {isError ? (
        <Muted>
          <Trans>Couldn't load your saved ranking.</Trans>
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
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <Button
          label={l`Save ranking`}
          size="small"
          variant="solid"
          color="primary"
          disabled={!dirty || saving || tooLong}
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
            onPress={() => setDraft(null)}>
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
type Write =
  | $Typed<com.atproto.repo.applyWrites.Create>
  | $Typed<com.atproto.repo.applyWrites.Update>
  | $Typed<com.atproto.repo.applyWrites.Delete>

async function saveRanking(
  client: Client,
  did: string,
  league: string,
  saved: {list?: IndexedList; entries: Entry[]},
  draft: Entry[],
) {
  const now = new Date().toISOString()
  const listUri = saved.list?.uri ?? `at://${did}/${LIST}/${listRkey(league)}`
  const listRk = listUri.split('/').pop()!
  const before = new Map(saved.entries.map((e, i) => [e.subject, {e, i}]))
  const ours = listRk === listRkey(league)

  const puts: {
    rkey: string
    value: {[k: string]: string | number}
    exists: boolean
  }[] = []
  if (!saved.list) {
    puts.push({
      rkey: listRk,
      exists: false,
      value: {
        $type: LIST,
        name: `my top 25 (${league})`,
        purpose: RANKING,
        league,
        createdAt: now,
      },
    })
  }
  draft.forEach((e, i) => {
    const prev = before.get(e.subject)
    if (prev && prev.i === i && prev.e.note === e.note) return
    const value: {[k: string]: string | number} = {
      $type: ITEM,
      list: listUri,
      subject: e.subject,
      position: i + 1,
      createdAt: now,
    }
    const note = e.note.trim()
    if (note) value.note = note
    puts.push({
      rkey: itemRkey(league, e.subject),
      value,
      exists: !!prev && ours,
    })
  })
  const keep = new Set(draft.map(e => e.subject))
  const dels = saved.entries
    .filter(e => !keep.has(e.subject))
    .map(e => itemRkey(league, e.subject))
  if (!ours && dels.length) {
    throw new ServiceError(
      translate`This ranking was made by another app, so removed teams cannot be deleted here.`,
    )
  }

  const writes: Write[] = [
    ...puts.map(p =>
      p.exists
        ? ({
            $type: 'com.atproto.repo.applyWrites#update',
            collection: p.rkey === listRk ? LIST : ITEM,
            rkey: p.rkey,
            value: p.value,
          } as $Typed<com.atproto.repo.applyWrites.Update>)
        : ({
            $type: 'com.atproto.repo.applyWrites#create',
            collection: p.rkey === listRk ? LIST : ITEM,
            rkey: p.rkey,
            value: p.value,
          } as $Typed<com.atproto.repo.applyWrites.Create>),
    ),
    ...dels.map(
      rkey =>
        ({
          $type: 'com.atproto.repo.applyWrites#delete',
          collection: ITEM,
          rkey,
        }) as $Typed<com.atproto.repo.applyWrites.Delete>,
    ),
  ]
  if (!writes.length) return
  try {
    await client.call(com.atproto.repo.applyWrites, {
      repo: did as `did:${string}:${string}`,
      writes,
      validate: false,
    })
  } catch {
    // The index can lag the repo (e.g. a record it hasn't seen yet), which makes a
    // create collide or an update miss. putRecord and deleteRecord don't care.
    for (const p of puts) {
      await client.call(com.atproto.repo.putRecord, {
        repo: did as `did:${string}:${string}`,
        collection: (p.rkey === listRk
          ? LIST
          : ITEM) as `${string}.${string}.${string}`,
        rkey: p.rkey,
        record: p.value,
        validate: false,
      })
    }
    for (const rkey of dels) {
      await client.call(com.atproto.repo.deleteRecord, {
        repo: did as `did:${string}:${string}`,
        collection: ITEM as `${string}.${string}.${string}`,
        rkey,
      })
    }
  }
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
