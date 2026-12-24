import {type Agent} from '@atproto/lex'

import {
  activeMode,
  favoriteKeys,
  isGameCovered,
  loadSpoilerRules,
} from './spoilerRules'
import {
  getFavoriteTeams,
  getSpoilerSettings,
  getSpoilersHidden,
  setSpoilersHidden,
} from './state'

/**
 * Score spoiler labels straight from our labeler (@nospoilers.professorbutts.com since 2026-12-16; it replaced
 * @spoilers.professorbutts.com, whose labels Bluesky's AppView stopped taking).
 *
 * Normally the app only sees a labeler's labels once Bluesky's appview has
 * ingested them. This asks the labeler directly for the posts in each feed /
 * thread response and adds its labels to the post views before moderation
 * runs, so subscribers get the warnings right away. It only runs when the
 * request already lists the labeler in `atproto-accept-labelers`, i.e. when the
 * account subscribes to it, so the user's moderation settings still decide
 * what happens to a labeled post. Any failure leaves the response untouched.
 */
export const SPOILER_LABELER_DID = 'did:plc:fmnlag6dlehqu4734z3npiuv'
/** The label for any league, which the app's mode goes by. There is one for each league too. */
export const ANY_LEAGUE = 'score-spoiler'
const SPOILER_LABELER_URL = 'https://spoilers.professorbutts.com'
const READS =
  /\/xrpc\/app\.bsky\.((feed|unspecced)\.[A-Za-z0-9]+|bookmark\.getBookmarks|notification\.getGroupedNotifications)(\?|$)/
const MAX_URIS = 150
const CHUNK = 25
const TIMEOUT_MS = 1500
const CACHE_MS = 120_000

export type SpoilerLabel = {
  src: string
  uri: string
  cid?: string
  val: string
  cts: string
  ver: 1
}
type RawLabel = {
  id?: number
  src: string
  uri: string
  cid?: string
  val: string
  neg?: boolean
  cts: string
}
type PostLike = {uri: string; cid?: string; labels?: unknown[]}

type Obj = Record<string, unknown>
const isObj = (o: unknown): o is Obj => !!o && typeof o === 'object'
const isPostView = (o: unknown): o is PostLike => {
  if (!isObj(o)) return false
  const {uri, cid, author, record, value} = o
  return (
    typeof uri === 'string' &&
    uri.startsWith('at://') &&
    uri.includes('/app.bsky.feed.post/') &&
    typeof cid === 'string' &&
    !!author &&
    (record !== undefined || value !== undefined)
  )
}

/** Every post view (feed items, thread nodes, quoted posts) in a response. */
export function collectPostViews(json: unknown): PostLike[] {
  const out: PostLike[] = []
  const seen = new Set<unknown>()
  const walk = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 40 || seen.has(o)) return
    seen.add(o)
    if (isPostView(o)) out.push(o)
    for (const v of Array.isArray(o) ? o : Object.values(o)) walk(v, depth + 1)
  }
  walk(json, 0)
  return out
}

/** The labels currently in force: the latest event per uri + value, unless it is a negation. */
export function effectiveLabels(raw: RawLabel[]): SpoilerLabel[] {
  const latest = new Map<string, RawLabel>()
  for (const l of raw) {
    if (l.src !== SPOILER_LABELER_DID) continue
    const k = `${l.uri} ${l.val}`
    const prev = latest.get(k)
    const newer = prev
      ? l.id != null && prev.id != null
        ? l.id > prev.id
        : l.cts >= prev.cts
      : true
    if (newer) latest.set(k, l)
  }
  return [...latest.values()]
    .filter(l => !l.neg)
    .map(l => ({
      src: l.src,
      uri: l.uri,
      ...(l.cid ? {cid: l.cid} : {}),
      val: l.val,
      cts: l.cts,
      ver: 1 as const,
    }))
}

/** Adds labels to the matching post views (skipping ones already present). Returns how many were added. */
export function mergeLabels(views: PostLike[], labels: SpoilerLabel[]): number {
  const byUri = new Map<string, SpoilerLabel[]>()
  for (const l of labels) byUri.set(l.uri, [...(byUri.get(l.uri) ?? []), l])
  let added = 0
  for (const v of views) {
    for (const l of byUri.get(v.uri) ?? []) {
      if (l.cid && v.cid && l.cid !== v.cid) continue // label is for another version of the post
      const have = Array.isArray(v.labels) ? v.labels : []
      if (have.some(x => isObj(x) && x.src === l.src && x.val === l.val))
        continue
      v.labels = [...have, l]
      added++
    }
  }
  return added
}

const cache = new Map<string, {at: number; labels: SpoilerLabel[]}>()

async function fetchLabels(uris: string[]): Promise<SpoilerLabel[]> {
  const now = Date.now()
  const out: SpoilerLabel[] = []
  const missing: string[] = []
  for (const u of uris) {
    const c = cache.get(u)
    if (c && now - c.at < CACHE_MS) out.push(...c.labels)
    else missing.push(u)
  }
  for (let i = 0; i < missing.length; i += CHUNK) {
    const part = missing.slice(i, i + CHUNK)
    const q = new URLSearchParams()
    for (const u of part) q.append('uriPatterns', u)
    q.set('sources', SPOILER_LABELER_DID)
    q.set('limit', '250')
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(
        `${SPOILER_LABELER_URL}/xrpc/com.atproto.label.queryLabels?${q}`,
        {signal: ctl.signal},
      )
      if (!res.ok) continue
      const body = (await res.json()) as {labels?: RawLabel[]}
      const labels = effectiveLabels(body.labels ?? [])
      for (const u of part)
        cache.set(u, {at: now, labels: labels.filter(l => l.uri === u)})
      out.push(...labels)
    } catch {
      // labeler slow or down: show the posts without our labels
    } finally {
      clearTimeout(timer)
    }
  }
  if (cache.size > 5000) cache.clear()
  return out
}

/** The label the mode may take away. Those for one league are off unless somebody chose them, so they stay. */
const byMode = (x: unknown) =>
  isObj(x) && x.src === SPOILER_LABELER_DID && x.val === ANY_LEAGUE

const postGames = new Map<
  string,
  {at: number; games: {game: string; teams: string[]}[]}
>()
/** Which games (and team keys) posts are about, from the sports indexer on this site. */
async function fetchPostGames(uris: string[]) {
  const now = Date.now()
  const missing = uris.filter(u => {
    const c = postGames.get(u)
    return !c || now - c.at > CACHE_MS
  })
  if (missing.length && typeof location !== 'undefined' && location.origin) {
    for (let i = 0; i < missing.length; i += CHUNK) {
      const part = missing.slice(i, i + CHUNK)
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
      try {
        const res = await fetch(
          `${location.origin}/sports-index/xrpc/com.professorbutts.sports.getPostGames?uris=${encodeURIComponent(part.join(','))}`,
          {signal: ctl.signal},
        )
        if (!res.ok) continue
        const body = (await res.json()) as {
          posts?: {uri: string; games: {game: string; teams: string[]}[]}[]
        }
        for (const u of part) postGames.set(u, {at: now, games: []})
        for (const p of body.posts ?? [])
          postGames.set(p.uri, {at: now, games: p.games})
      } catch {
        // indexer slow or down: fall back to the mode alone
      } finally {
        clearTimeout(timer)
      }
    }
    if (postGames.size > 5000) postGames.clear()
  }
  return (u: string) => postGames.get(u)?.games
}

/**
 * Applies spoiler mode: takes the label for any league back off posts whose games aren't covered (not one of
 * your teams in "my teams" mode, or a game you chose to show). Returns whether anything changed.
 */
async function scopeLabels(views: PostLike[], did: string | undefined) {
  const labeled = views.filter(
    v => Array.isArray(v.labels) && v.labels.some(byMode),
  )
  if (!labeled.length || getSpoilersHidden(did)) return false
  const saved = getSpoilerSettings(did)
  const settings = {...saved, mode: activeMode(saved.mode)}
  if (settings.mode === 'all' && !settings.games.length) return false
  const strip = (v: PostLike) => {
    v.labels = (v.labels ?? []).filter(x => !byMode(x))
  }
  const gamesOf = await fetchPostGames([...new Set(labeled.map(v => v.uri))])
  const favs = favoriteKeys(getFavoriteTeams(did))
  let changed = false
  for (const v of labeled) {
    const games = gamesOf(v.uri)
    const covered = games?.length
      ? games.some(g => isGameCovered(g.game, g.teams, settings, favs))
      : settings.mode === 'all' // no game known: only "all games" covers it
    if (!covered) {
      strip(v)
      changed = true
    }
  }
  return changed
}

/** Remembers whether somebody chose to hide everything with the label for any league. The mode never sets that. */
export function noteSpoilerLabelChoice(
  did: string,
  labelers: {did: string; labels: Record<string, string>}[],
) {
  const labeler = labelers.find(x => x.did === SPOILER_LABELER_DID)
  setSpoilersHidden(did, labeler?.labels[ANY_LEAGUE] === 'hide')
}

/** Wraps an appview agent so feed and thread responses carry our spoiler labels. */
export function withSpoilerLabels(agent: Agent): Agent {
  return {
    get did() {
      return agent.did
    },
    async fetchHandler(path, init) {
      const res = await agent.fetchHandler(path, init)
      try {
        const method = (init?.method ?? 'GET').toUpperCase()
        const accept = new Headers(init?.headers).get('atproto-accept-labelers')
        if (
          method !== 'GET' ||
          !res.ok ||
          !READS.test(String(path)) ||
          !accept?.includes(SPOILER_LABELER_DID) ||
          !res.headers.get('content-type')?.includes('json')
        )
          return res
        const json = await res.clone().json()
        const views = collectPostViews(json)
        if (!views.length) return res
        const did = agent.did
        await loadSpoilerRules(did, p => agent.fetchHandler(p, {method: 'GET'}))
        const uris = [...new Set(views.map(v => v.uri))].slice(0, MAX_URIS)
        const labels = await fetchLabels(uris)
        let dirty = labels.length ? mergeLabels(views, labels) > 0 : false
        dirty = (await scopeLabels(views, did)) || dirty
        if (!dirty) return res
        const headers = new Headers(res.headers)
        headers.delete('content-length')
        headers.delete('content-encoding')
        return new Response(JSON.stringify(json), {
          status: res.status,
          statusText: res.statusText,
          headers,
        })
      } catch {
        return res
      }
    },
  }
}
