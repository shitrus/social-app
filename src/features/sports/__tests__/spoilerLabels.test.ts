import {type Agent} from '@atproto/lex'

import {
  collectPostViews,
  effectiveLabels,
  mergeLabels,
  noteSpoilerLabelChoice,
  SPOILER_LABELER_DID as L,
  withSpoilerLabels,
} from '../spoilerLabels'

const post = (
  uri: string,
  extra: object = {},
): {uri: string; cid: string; labels?: unknown[]} => ({
  uri,
  cid: 'c-' + uri.slice(-1),
  author: {did: 'did:plc:x'},
  record: {text: 't'},
  ...extra,
})
const A = 'at://did:plc:a/app.bsky.feed.post/1'
const B = 'at://did:plc:b/app.bsky.feed.post/2'

describe('spoiler labels', () => {
  it('finds feed posts and quoted posts', () => {
    const quoted = {
      $type: 'app.bsky.embed.record#viewRecord',
      uri: B,
      cid: 'c-2',
      author: {},
      value: {},
    }
    const json = {feed: [{post: post(A, {embed: {record: quoted}})}]}
    expect(collectPostViews(json).map(v => v.uri)).toEqual([A, B])
  })

  it('keeps only labels in force from our labeler', () => {
    const got = effectiveLabels([
      {id: 1, src: L, uri: A, val: 'score-spoiler', cts: '1'},
      {id: 2, src: L, uri: B, val: 'score-spoiler', cts: '2'},
      {id: 3, src: L, uri: B, val: 'score-spoiler', neg: true, cts: '3'},
      {id: 4, src: 'did:plc:other', uri: A, val: 'x', cts: '4'},
    ])
    expect(got.map(l => l.uri)).toEqual([A])
  })

  it('adds labels once, and not to another version of the post', () => {
    const views = [post(A), post(B)]
    const labels = effectiveLabels([
      {id: 1, src: L, uri: A, cid: 'c-1', val: 'score-spoiler', cts: '1'},
      {id: 2, src: L, uri: B, cid: 'old', val: 'score-spoiler', cts: '2'},
    ])
    expect(mergeLabels(views, labels)).toBe(1)
    expect(mergeLabels(views, labels)).toBe(0)
    expect(views[0].labels).toHaveLength(1)
    expect(views[1].labels).toBeUndefined()
  })
})

describe('spoiler labels on a page of posts', () => {
  /** What the labeler and the account say. No game is known for a post. */
  let vals: string[]
  let settings: object | undefined
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {'content-type': 'application/json'},
    })

  beforeAll(() => {
    const storage: Record<string, string> = {}
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storage[k] ?? null,
        setItem: (k: string, v: string) => {
          storage[k] = v
        },
      },
    })
  })
  beforeEach(() => {
    vals = ['score-spoiler']
    settings = {mode: 'myTeams', games: []}
    jest.spyOn(globalThis, 'fetch').mockImplementation(input => {
      const url = new URL(input as string)
      const uris = url.searchParams.getAll('uriPatterns')
      return Promise.resolve(
        reply({
          labels: uris.flatMap(uri =>
            vals.map(val => ({src: L, uri, val, cts: '1'})),
          ),
        }),
      )
    })
  })
  afterEach(() => jest.restoreAllMocks())

  let n = 0
  /** Each load is by an account and of a post that nothing is known about yet. */
  async function load(
    method: string,
    wrap: (post: object) => object,
    setup?: (did: string) => void,
  ) {
    const did = `did:plc:reader${++n}`
    setup?.(did)
    const agent = {
      did,
      fetchHandler: (path: string) => {
        if (path.includes('app.bsky.'))
          return Promise.resolve(
            reply(wrap(post(`at://did:plc:a/app.bsky.feed.post/${n}`))),
          )
        if (path.includes('listRecords')) return Promise.resolve(reply({}))
        return Promise.resolve(
          settings && path.includes('sports.spoilers')
            ? reply({value: settings, cid: 'c'})
            : reply({}, 400),
        )
      },
    } as unknown as Agent
    const res = await withSpoilerLabels(agent).fetchHandler(`/xrpc/${method}`, {
      method: 'GET',
      headers: {'atproto-accept-labelers': L},
    })
    const [view] = collectPostViews(await res.json())
    return ((view.labels ?? []) as {val: string}[]).map(x => x.val)
  }
  const feed = (p: object) => ({feed: [{post: p}]})
  const timeline = (setup?: (did: string) => void) =>
    load('app.bsky.feed.getTimeline', feed, setup)

  it.each([
    ['app.bsky.feed.searchPostsV2', (p: object) => ({posts: [p]})],
    [
      'app.bsky.bookmark.getBookmarks',
      (p: object) => ({bookmarks: [{item: p}]}),
    ],
    [
      'app.bsky.notification.getGroupedNotifications?limit=30',
      (p: object) => ({groups: [], relatedViews: {posts: [p]}}),
    ],
  ])('are asked for and go by the mode: %s', async (method, wrap) => {
    settings = {mode: 'all', games: []}
    expect(await load(method, wrap)).toEqual(['score-spoiler'])
    settings = {mode: 'myTeams', games: []}
    expect(await load(method, wrap)).toEqual([])
  })

  it('stay for one league, which only the person switches on', async () => {
    vals = ['score-spoiler', 'spoiler-cfb']
    expect(await timeline()).toEqual(['spoiler-cfb'])
  })

  it('stay for any league when nothing was chosen in the app', async () => {
    settings = undefined
    expect(await timeline()).toEqual(['score-spoiler'])
    // Switched off here, and on again on the labeler's page
    settings = {mode: 'off', games: []}
    expect(await timeline()).toEqual(['score-spoiler'])
  })

  it('stay for any league when somebody has them hidden', async () => {
    const choose = (visibility: string) => (did: string) =>
      noteSpoilerLabelChoice(did, [
        {did: L, labels: {'score-spoiler': visibility}},
      ])
    expect(await timeline(choose('hide'))).toEqual(['score-spoiler'])
    expect(await timeline(choose('warn'))).toEqual([])
  })
})
