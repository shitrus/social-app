/*
 * "Fans" block in the Sports panel's game view: who is watching and rooting for
 * whom, the fan rating, and the viewer's own check-in and rating.
 *
 * Reads come from sports-index (getGameSocial). Writes go to the viewer's own
 * repo as com.professorbutts.sports.checkin / .rating with putRecord, record
 * key = the game record's key, so there's one of each per fan per game and a
 * second save replaces the first. Older records with TID keys still count
 * (the indexer takes the newest per fan); a save removes this device's old one.
 *
 * Rooting picks use the game's team refs from the index, or, when the index
 * hasn't got them, the bot's team uri scheme (<league>-<abbreviation>).
 */

import {useState} from 'react'
import {Pressable, View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {errorText, SCORE_BOT_DID} from '#/lib/scorecard'
import {usePdsClient, useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {getPlaceholder} from '#/components/Post/Embed/Scoreboard/gameState'
import {Text} from '#/components/Typography'
import {com} from '#/lexicons'
import {
  type FanReview,
  type GameSocial,
  gameSocialKey,
  type PanelGame,
  useGameSocial,
} from './api'
import {isOver} from './panelText'
import {teamUri} from './Rankings'
import {readRepo} from './spoilerRules'
import {SportsInput} from './SportsInput'

const CHECKIN = 'com.professorbutts.sports.checkin'
const RATING = 'com.professorbutts.sports.rating'
const GAME = 'com.professorbutts.sports.game'
const REVIEW_MAX = 300

type Where = 'home' | 'venue' | 'bar' | 'online'
type Side = 'away' | 'home' | 'neutral'
type Watched = 'live' | 'replay' | 'highlights' | 'venue'

export function gameUri(rkey: string) {
  return `at://${SCORE_BOT_DID}/${GAME}/${rkey}`
}

/* --- the viewer's own records, per account and game, as saved on this device --- */

type FanRecord = {[k: string]: string | number | boolean}
/** What this device saved. Entries from before Dec 2026 are only the uri. */
type Mine = {uri: string; record?: FanRecord}

const MINE_KEY = 'sportsPanel.fanRecords'
let mineCache: Record<string, string | Mine> | undefined

function mineAll() {
  if (mineCache) return mineCache
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(MINE_KEY)
        : null
    mineCache = raw ? (JSON.parse(raw) as typeof mineCache) : {}
  } catch {
    mineCache = {}
  }
  return mineCache!
}
function mineGet(
  did: string | undefined,
  collection: string,
  subject: string,
): Mine | undefined {
  const mine = mineAll()[`${did} ${collection} ${subject}`]
  return typeof mine === 'string' ? {uri: mine} : mine
}
function mineSet(did: string, collection: string, subject: string, mine: Mine) {
  const all = mineAll()
  all[`${did} ${collection} ${subject}`] = mine
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(all))
  } catch {}
}

const fanRecordKey = (
  did: string | undefined,
  collection: string,
  subject: string,
) => ['sports-panel', 'fan-record', did, collection, subject]

/**
 * The viewer's check-in or rating of a game, null when there's none: from this device, else from their own repo.
 * Saving replaces it, so nothing can be saved before it's here.
 */
export function useMyFanRecord(collection: string, subject: string) {
  const {currentAccount} = useSession()
  const {agent} = usePdsClient()
  const did = currentAccount?.did
  return useQuery({
    queryKey: fanRecordKey(did, collection, subject),
    enabled: !!did,
    initialData: () => mineGet(did, collection, subject)?.record,
    queryFn: async () => {
      const read = readRepo(did!, path =>
        agent.fetchHandler(path, {method: 'GET'}),
      )
      const uris = [mineGet(did, collection, subject)?.uri, subject]
      for (const uri of uris) {
        if (!uri) continue
        const {rkey} = new AtUri(uri)
        const {value} = await read('getRecord', {collection, rkey})
        if (value) return value as FanRecord
      }
      return null
    },
    staleTime: Infinity,
    retry: 1,
  })
}

function useSaveFanRecord() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const queryClient = useQueryClient()
  return async (
    collection: `${string}.${string}.${string}`,
    subject: string,
    record: FanRecord,
  ) => {
    const did = currentAccount?.did
    if (!did) throw new Error('Sign in first')
    const body = {$type: collection, ...record}
    // One per fan per game: the record key is the game record's key, so a
    // second save replaces the first (the lexicons use key "any").
    const rkey = new AtUri(subject).rkey
    const res = await client.call(com.atproto.repo.putRecord, {
      repo: did,
      collection,
      rkey,
      record: body,
      validate: false,
    })
    const uri = res.uri
    // An older save from this device used a TID key: remove it so the fan
    // doesn't keep two. The indexer counts the newest one either way.
    const previous = mineGet(did, collection, subject)?.uri
    if (previous && previous !== uri) {
      try {
        const old = new AtUri(previous)
        if (old.host === did && old.collection === collection) {
          await client.call(com.atproto.repo.deleteRecord, {
            repo: did,
            collection,
            rkey: old.rkey,
          })
        }
      } catch {}
    }
    mineSet(did, collection, subject, {uri, record: body})
    queryClient.setQueryData(fanRecordKey(did, collection, subject), body)
    // The indexer picks the record up from Jetstream within a second or two.
    setTimeout(() => {
      void queryClient.invalidateQueries({queryKey: gameSocialKey(subject)})
    }, 2500)
    return uri
  }
}

/* --- small pieces --- */

function MutedText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}

function Chip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string
  selected: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={selected}
      accessibilityLabel={label}
      accessibilityHint=""
      disabled={disabled}
      onPress={onPress}
      style={[
        a.justify_center,
        a.rounded_full,
        a.border,
        {paddingHorizontal: 8, minHeight: 24, opacity: disabled ? 0.4 : 1},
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
          selected ? {color: t.palette.white} : t.atoms.text,
        ]}>
        {label}
      </Text>
    </Pressable>
  )
}

function ChipRow({children}: {children: React.ReactNode}) {
  return <View style={[a.flex_row, a.flex_wrap, a.gap_xs]}>{children}</View>
}

function starText(stars10: number) {
  const v = stars10 / 2
  return `★ ${Number.isInteger(v) ? v : v.toFixed(1)}`
}

/** Five stars; tap a star for a whole star, tap it again for a half. */
function StarPicker({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View style={[a.flex_row, a.align_center, a.gap_2xs]}>
      {[1, 2, 3, 4, 5].map(n => {
        const full = n * 2
        // A half star shows as a coloured outline; the number beside says 3.5.
        const fill = value >= full ? '★' : '☆'
        return (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={l`${n} stars`}
            accessibilityHint={l`Tap again for a half star`}
            onPress={() => onChange(value === full ? full - 1 : full)}
            hitSlop={4}>
            <Text
              style={[
                {fontSize: 20, lineHeight: 24},
                value >= full - 1
                  ? {color: t.palette.yellow}
                  : t.atoms.text_contrast_low,
              ]}>
              {fill}
            </Text>
          </Pressable>
        )
      })}
      {value ? (
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {' '}
          {value / 2}
        </Text>
      ) : null}
    </View>
  )
}

/* --- summary --- */

/** A side's team uri: the index's ref, else the bot's <league>-<abbr> uri. */
function sideRef(game: PanelGame, social: GameSocial, side: 'home' | 'away') {
  // Nobody roots for a side that isn't known yet.
  if (getPlaceholder(game[side])) return
  const fromIndex = social.event?.[`${side}_team`]
  if (fromIndex) return fromIndex
  const abbr = game[side].abbreviation
  return abbr && /^[a-z0-9]+$/i.test(abbr) && game.league
    ? teamUri(game.league, abbr)
    : undefined
}

function teamLabel(team: string, game: PanelGame, social: GameSocial) {
  if (sideRef(game, social, 'away') === team)
    return game.away.abbreviation || game.away.name
  if (sideRef(game, social, 'home') === team)
    return game.home.abbreviation || game.home.name
  const slug = team.split('/').pop() || team
  return slug.split('-').pop()!.toUpperCase()
}

function Summary({game, social}: {game: PanelGame; social: GameSocial}) {
  const {t: l} = useLingui()
  const c = social.checkins
  const parts: string[] = []
  // Newer sports-index counts each fan once across check-ins and Sideline.
  const watching =
    social.watchers?.total ??
    (c?.watching ?? 0) + (social.sidelineWatching || 0)
  if (watching)
    parts.push(isOver(game) ? l`${watching} watched` : l`${watching} watching`)
  for (const r of c?.rootingFor ?? []) {
    const team = teamLabel(r.team, game, social)
    parts.push(l`${r.count} for ${team}`)
  }
  if (c?.atVenue) parts.push(l`${c.atVenue} at the game`)
  const r = social.ratings
  return (
    <View style={[a.gap_2xs]}>
      <Text style={[a.text_sm]}>
        {parts.length ? parts.join(' · ') : l`No fans checked in yet.`}
      </Text>
      {r && r.count && r.average != null ? (
        <Text style={[a.text_sm, a.font_medium]}>
          {starText(r.average)}{' '}
          <Text style={[a.text_xs]}>
            {r.count === 1 ? l`(1 rating)` : l`(${r.count} ratings)`}
          </Text>
        </Text>
      ) : null}
    </View>
  )
}

/* --- check-in --- */

/** In a form's place while what was saved before isn't here. */
function EarlierRecord({
  isError,
  refetch,
}: {
  isError: boolean
  refetch: () => Promise<unknown>
}) {
  const {t: l} = useLingui()
  if (!isError)
    return (
      <MutedText>
        <Trans>Loading…</Trans>
      </MutedText>
    )
  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <MutedText>
        <Trans>What you saved before couldn't be loaded.</Trans>
      </MutedText>
      <Button
        label={l`Try again`}
        size="tiny"
        variant="solid"
        color="secondary"
        onPress={() => void refetch()}>
        <ButtonText>
          <Trans>Try again</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}

const WHERE: Where[] = ['home', 'venue', 'bar', 'online']
const WATCHED: Watched[] = ['live', 'replay', 'highlights', 'venue']

function CheckinForm({
  game,
  social,
  subject,
}: {
  game: PanelGame
  social: GameSocial
  subject: string
}) {
  const {t: l} = useLingui()
  const save = useSaveFanRecord()
  const {currentAccount} = useSession()
  const mine = useMyFanRecord(CHECKIN, subject)
  const done = !!mine.data
  const [open, setOpen] = useState(false)
  const [side, setSide] = useState<Side>('neutral')
  const [where, setWhere] = useState<Where>('home')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const awayRef = sideRef(game, social, 'away')
  const homeRef = sideRef(game, social, 'home')
  const away = game.away.abbreviation || game.away.name
  const home = game.home.abbreviation || game.home.name

  const onOpen = () => {
    const {rootingFor, where: place} = mine.data ?? {}
    const isFor = (at: 'away' | 'home', ref?: string) =>
      !!rootingFor &&
      (rootingFor === ref ||
        rootingFor === teamUri(game.league, game[at].abbreviation ?? ''))
    setSide(
      isFor('away', awayRef)
        ? 'away'
        : isFor('home', homeRef)
          ? 'home'
          : 'neutral',
    )
    setWhere(WHERE.find(x => x === place) ?? 'home')
    setError(undefined)
    setOpen(true)
  }
  const onSave = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const rootingFor =
        side === 'away' ? awayRef : side === 'home' ? homeRef : undefined
      const record: FanRecord = {
        subject,
        where,
        createdAt: new Date().toISOString(),
      }
      if (rootingFor) record.rootingFor = rootingFor
      await save(CHECKIN, subject, record)
      setOpen(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (!currentAccount) return null
  if (mine.data === undefined) return <EarlierRecord {...mine} />
  if (!open) {
    return (
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <Button
          label={done ? l`Update check-in` : l`I'm watching`}
          size="tiny"
          variant="solid"
          color={done ? 'secondary' : 'primary'}
          onPress={onOpen}>
          <ButtonText>
            {done ? (
              <Trans>Update check-in</Trans>
            ) : (
              <Trans>I'm watching</Trans>
            )}
          </ButtonText>
        </Button>
        {done ? (
          <MutedText>
            <Trans>You're checked in.</Trans>
          </MutedText>
        ) : null}
      </View>
    )
  }
  return (
    <View style={[a.gap_xs]}>
      <MutedText>
        <Trans>Rooting for</Trans>
      </MutedText>
      <ChipRow>
        <Chip
          label={away}
          selected={side === 'away'}
          disabled={!awayRef}
          onPress={() => setSide('away')}
        />
        <Chip
          label={home}
          selected={side === 'home'}
          disabled={!homeRef}
          onPress={() => setSide('home')}
        />
        <Chip
          label={l`Neutral`}
          selected={side === 'neutral'}
          onPress={() => setSide('neutral')}
        />
      </ChipRow>
      <MutedText>
        <Trans>Where</Trans>
      </MutedText>
      <ChipRow>
        <Chip
          label={l({message: 'Home', context: 'watching a game at home'})}
          selected={where === 'home'}
          onPress={() => setWhere('home')}
        />
        <Chip
          label={l`At the game`}
          selected={where === 'venue'}
          onPress={() => setWhere('venue')}
        />
        <Chip
          label={l`Bar`}
          selected={where === 'bar'}
          onPress={() => setWhere('bar')}
        />
        <Chip
          label={l`Online`}
          selected={where === 'online'}
          onPress={() => setWhere('online')}
        />
      </ChipRow>
      {error ? <MutedText>{error}</MutedText> : null}
      <View style={[a.flex_row, a.gap_xs]}>
        <Button
          label={l`Save check-in`}
          size="tiny"
          variant="solid"
          color="primary"
          disabled={busy}
          onPress={onSave}>
          <ButtonText>
            <Trans>Save</Trans>
          </ButtonText>
        </Button>
        <Button
          label={l`Cancel`}
          size="tiny"
          variant="ghost"
          color="secondary"
          onPress={() => setOpen(false)}>
          <ButtonText>
            <Trans>Cancel</Trans>
          </ButtonText>
        </Button>
      </View>
    </View>
  )
}

/* --- rating (final games only) --- */

function RatingForm({subject}: {subject: string}) {
  const {t: l} = useLingui()
  const save = useSaveFanRecord()
  const {currentAccount} = useSession()
  const mine = useMyFanRecord(RATING, subject)
  const done = !!mine.data
  const [open, setOpen] = useState(false)
  const [stars, setStars] = useState(0)
  const [review, setReview] = useState('')
  const [spoilers, setSpoilers] = useState(false)
  const [watched, setWatched] = useState<Watched>('live')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const onOpen = () => {
    const {data} = mine
    setStars(typeof data?.stars === 'number' ? data.stars : 0)
    setReview(typeof data?.review === 'string' ? data.review : '')
    setSpoilers(data?.spoilers === true)
    setWatched(WATCHED.find(x => x === data?.watched) ?? 'live')
    setError(undefined)
    setOpen(true)
  }
  const onSave = async () => {
    if (!stars) return
    setBusy(true)
    setError(undefined)
    try {
      const record: FanRecord = {
        subject,
        stars,
        watched,
        createdAt: new Date().toISOString(),
      }
      const text = review.trim().slice(0, REVIEW_MAX)
      if (text) record.review = text
      if (spoilers) record.spoilers = true
      await save(RATING, subject, record)
      setOpen(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (!currentAccount) return null
  if (mine.data === undefined) return <EarlierRecord {...mine} />
  if (!open) {
    return (
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <Button
          label={done ? l`Update your rating` : l`Rate this game`}
          size="tiny"
          variant="solid"
          color={done ? 'secondary' : 'primary'}
          onPress={onOpen}>
          <ButtonText>
            {done ? (
              <Trans>Update your rating</Trans>
            ) : (
              <Trans>Rate this game</Trans>
            )}
          </ButtonText>
        </Button>
        {done ? (
          <MutedText>
            <Trans>Rated.</Trans>
          </MutedText>
        ) : null}
      </View>
    )
  }
  return (
    <View style={[a.gap_xs]}>
      <StarPicker value={stars} onChange={setStars} />
      <SportsInput
        accessibilityLabel={l`Short review`}
        accessibilityHint={l`Up to 300 characters`}
        placeholder={l`Short review (optional)`}
        value={review}
        onChangeText={setReview}
        maxLength={REVIEW_MAX}
        multiline
        style={{minHeight: 48}}
      />
      <MutedText>
        {review.length}/{REVIEW_MAX}
      </MutedText>
      <MutedText>
        <Trans>Watched</Trans>
      </MutedText>
      <ChipRow>
        <Chip
          label={l`Live`}
          selected={watched === 'live'}
          onPress={() => setWatched('live')}
        />
        <Chip
          label={l`Replay`}
          selected={watched === 'replay'}
          onPress={() => setWatched('replay')}
        />
        <Chip
          label={l`Highlights`}
          selected={watched === 'highlights'}
          onPress={() => setWatched('highlights')}
        />
        <Chip
          label={l`At the game`}
          selected={watched === 'venue'}
          onPress={() => setWatched('venue')}
        />
      </ChipRow>
      <ChipRow>
        <Chip
          label={spoilers ? l`☑ Contains spoilers` : l`☐ Contains spoilers`}
          selected={spoilers}
          onPress={() => setSpoilers(v => !v)}
        />
      </ChipRow>
      {error ? <MutedText>{error}</MutedText> : null}
      <View style={[a.flex_row, a.gap_xs]}>
        <Button
          label={l`Save rating`}
          size="tiny"
          variant="solid"
          color="primary"
          disabled={busy || !stars}
          onPress={onSave}>
          <ButtonText>
            <Trans>Save</Trans>
          </ButtonText>
        </Button>
        <Button
          label={l`Cancel`}
          size="tiny"
          variant="ghost"
          color="secondary"
          onPress={() => setOpen(false)}>
          <ButtonText>
            <Trans>Cancel</Trans>
          </ButtonText>
        </Button>
      </View>
    </View>
  )
}

function Review({r}: {r: FanReview}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [show, setShow] = useState(!r.spoilers)
  return (
    <View style={[a.gap_2xs]}>
      <Text style={[a.text_xs, a.font_medium]}>
        {starText(r.stars)}
        {r.watched ? (
          <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
            {`  ${r.watched}`}
          </Text>
        ) : null}
      </Text>
      {show ? (
        <Text style={[a.text_xs]}>{r.review}</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l`Show review with spoilers`}
          accessibilityHint=""
          onPress={() => setShow(true)}
          style={[a.justify_center, {minHeight: 24}]}>
          <Text style={[a.text_xs, {color: t.palette.primary_500}]}>
            <Trans>Contains spoilers. Tap to show.</Trans>
          </Text>
        </Pressable>
      )}
    </View>
  )
}

/* --- the block --- */

export function FanBlock({game, live}: {game: PanelGame; live: boolean}) {
  const t = useTheme()
  const subject = gameUri(game.rkey)
  const {data, isError} = useGameSocial(subject, live)
  const final = game.status === 'final'
  const reviews = data?.ratings?.reviews ?? []
  return (
    <View
      style={[
        a.gap_sm,
        a.p_sm,
        a.rounded_sm,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <Text
        style={[
          a.text_xs,
          a.font_semi_bold,
          {textTransform: 'uppercase', letterSpacing: 0.5},
          t.atoms.text_contrast_medium,
        ]}>
        <Trans>Fans</Trans>
      </Text>
      {data ? (
        <Summary game={game} social={data} />
      ) : isError ? (
        <MutedText>
          <Trans>Fan activity isn't available right now.</Trans>
        </MutedText>
      ) : (
        <MutedText>
          <Trans>Loading…</Trans>
        </MutedText>
      )}
      {data && !isOver(game) ? (
        <CheckinForm game={game} social={data} subject={subject} />
      ) : null}
      {final ? <RatingForm subject={subject} /> : null}
      {final && reviews.length ? (
        <View style={[a.gap_xs]}>
          {reviews.map(r => (
            <Review key={r.uri} r={r} />
          ))}
        </View>
      ) : null}
    </View>
  )
}
