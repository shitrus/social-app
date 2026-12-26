import {type FavoriteTeam} from '../state'

// Not part of the page, so these outlive it (see openPage)
const react = jest.requireActual<typeof import('react')>('react')
const reactQuery = jest.requireActual<typeof import('@tanstack/react-query')>(
  '@tanstack/react-query',
)
const {act, renderHook} = jest.requireActual<
  typeof import('@testing-library/react-native')
>('@testing-library/react-native')

// The panel's look isn't under test
jest.mock('expo-image', () => ({}))
jest.mock('#/alf', () => ({}))
jest.mock('#/components/Button', () => ({}))
jest.mock('#/components/icons/Chevron', () => ({}))
jest.mock('#/components/icons/Plus', () => ({}))
jest.mock('#/components/icons/TimesLarge', () => ({}))
jest.mock('#/components/Typography', () => ({}))
jest.mock('#/lexicons', () => ({
  com: {atproto: {repo: {putRecord: 'put', deleteRecord: 'delete'}}},
}))

let mockTeamNames: Record<string, string> = {}
jest.mock('#/components/Post/Embed/Scoreboard/useScoreRecordQuery', () => ({
  useTeamNameQuery: (uri?: string) => ({
    data: uri && mockTeamNames[uri.split('/').pop()!],
  }),
}))

jest.mock('#/state/queries/post-feed', () => ({
  RQKEY: (feed: string) => ['post-feed', feed, {}],
}))

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

const ANN = 'did:plc:ann'
const BOB = 'did:plc:bob'
const BOT = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const LABELER = 'did:plc:fmnlag6dlehqu4734z3npiuv'
const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
const SPOILERS = 'com.professorbutts.sports.spoilers'
const OLD_KEY = 'sportsPanel.favorites'

const team = (league: string, abbr: string, name?: string): FavoriteTeam => ({
  league,
  team: abbr,
  name,
})
const BENGALS = team('nfl', 'CIN', 'Cincinnati Bengals')
const EAGLES = team('nfl', 'PHI', 'Philadelphia Eagles')
const LAKERS = team('nba', 'LAL', 'Los Angeles Lakers')
const MIAMI = team('cfb', 'M-OH', 'Miami (OH) RedHawks')

/** What this browser holds. */
let storage: Record<string, unknown> = {}
/** What each account holds: records by <collection>/<rkey>. */
let repos: Record<string, Record<string, Record<string, unknown>>> = {}
/** The writes the accounts got. A test takes out those it asked for, and none may be left. */
let writes: string[] = []
/** The collections read from the accounts' own servers, and what those do before they answer. */
let reads: string[] = []
let beforeAnswer: (collection: string) => Promise<Response | void>
let beforeWrite: (key: string) => Promise<void>
let mockDid: string | undefined

const storedTeams = () =>
  Object.fromEntries(
    Object.entries(storage).filter(([k]) => k.includes(OLD_KEY)),
  )
const takeWrites = () => writes.splice(0)
const teamReads = () => reads.filter(collection => collection === ITEM).length

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

/** Puts a list into an account, with the teams in the order they were added. */
function saveTeams(did: string, teams: FavoriteTeam[]) {
  const repo = (repos[did] ??= {})
  const list = `at://${did}/${LIST}/favorites`
  repo[`${LIST}/favorites`] = {purpose: `${LIST}#favorites`}
  teams.forEach((f, i) => {
    const key = `${f.league}-${f.team.toLowerCase()}`
    repo[`${ITEM}/favorites-${key}`] = {
      list,
      subject: `at://${BOT}/com.professorbutts.sports.team/${key}`,
      createdAt: new Date(Date.UTC(2026, 10, 21, 12, i)).toISOString(),
    }
  })
}

function records(did: string, collection: string) {
  return Object.entries(repos[did] ?? {})
    .filter(([key]) => key.startsWith(`${collection}/`))
    .map(([key, value]) => ({uri: `at://${did}/${key}`, value}))
}

/** The write side of an account's server, as the client that usePdsClient gives. */
const mockClient = (did: string | undefined) => ({
  agent: did ? agent(did) : undefined,
  call: async (
    action: 'put' | 'delete',
    input: {
      repo: string
      collection: string
      rkey: string
      record?: Record<string, unknown>
    },
  ) => {
    if (!did || input.repo !== did) throw new Error('Not your account')
    const key = `${input.collection}/${input.rkey}`
    await beforeWrite(key)
    writes.push(`${action} ${did}/${key}`)
    const repo = (repos[did] ??= {})
    if (action === 'put') repo[key] = input.record!
    else delete repo[key]
    return {uri: `at://${did}/${key}`}
  },
})

jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: mockDid ? {did: mockDid} : undefined}),
  usePdsClient: () => mockClient(mockDid),
}))

const postUri = (game: FavoriteTeam) =>
  `at://did:plc:fan/app.bsky.feed.post/${game.league}-${game.team}`

/** The session agent: a timeline from Bluesky, and what the account's own server answers. */
const agent = (did: string) => ({
  did: did as `did:plc:${string}`,
  async fetchHandler(path: string, init: RequestInit) {
    const {pathname, searchParams: q} = new URL(path, 'https://pds.test')
    const method = pathname.slice('/xrpc/'.length)
    if (init.method !== 'GET') writes.push(`${init.method} ${method}`)
    if (method === 'app.bsky.feed.getTimeline') {
      const feed = [BENGALS, EAGLES, LAKERS, MIAMI].map(f => ({
        post: {uri: postUri(f), cid: 'c', author: {}, record: {}},
      }))
      return json({feed})
    }
    const collection = q.get('collection')!
    reads.push(collection)
    const instead = await beforeAnswer(collection)
    if (instead) return instead
    if (method === 'com.atproto.repo.getRecord') {
      const value = repos[did]?.[`${collection}/${q.get('rkey')}`]
      return value ? json({value}) : json({error: 'RecordNotFound'}, 400)
    }
    if (method === 'com.atproto.repo.listRecords') {
      // Highest key first, and a cursor with every page that isn't empty, like the real one
      const limit = Number(q.get('limit') ?? 50)
      const page = records(did, collection)
        .sort((x, y) => (x.uri < y.uri ? 1 : -1))
        .filter(r => !q.has('cursor') || r.uri < q.get('cursor')!)
        .slice(0, limit)
      return json({records: page, cursor: page.at(-1)?.uri})
    }
    throw new Error(`Unexpected request: ${path}`)
  },
})

/** What the index and the labeler answer. All posts are labeled, each about one team's game. */
function answer(input: RequestInfo | URL) {
  const url = new URL(input as string, 'https://app.test')
  const q = url.searchParams
  switch (url.pathname.split('/').pop()) {
    case 'com.atproto.label.queryLabels':
      return json({
        labels: q
          .getAll('uriPatterns')
          .map(uri => ({src: LABELER, uri, val: 'score-spoiler', cts: '1'})),
      })
    case 'com.professorbutts.sports.getPostGames':
      return json({
        posts: q
          .get('uris')!
          .split(',')
          .map(uri => ({
            uri,
            games: [{game: 'g', teams: [uri.split('/').pop()!.toLowerCase()]}],
          })),
      })
  }
  throw new Error(`Unexpected request: ${url.href}`)
}

/** Loads the page anew: the app's modules start over, the browser's storage and the accounts stay. */
function openPage(did?: string) {
  mockDid = did
  jest.resetModules()
  jest.doMock('react', () => react)
  jest.doMock('@tanstack/react-query', () => reactQuery)
  const state = require('../state') as typeof import('../state')
  const favorites = require('../favorites') as typeof import('../favorites')
  const {withSpoilerLabels} =
    require('../spoilerLabels') as typeof import('../spoilerLabels')

  /** Loads a timeline and gives the teams whose posts are covered in it. */
  async function covered(as = did!) {
    const res = await withSpoilerLabels(agent(as)).fetchHandler(
      '/xrpc/app.bsky.feed.getTimeline',
      {method: 'GET', headers: {'atproto-accept-labelers': LABELER}},
    )
    const {feed} = (await res.json()) as {
      feed: {post: {uri: string; labels?: unknown[]}}[]
    }
    return feed
      .filter(({post}) => post.labels?.length)
      .map(({post}) => post.uri.split('/').pop())
  }

  /** Opens the Sports panel. */
  function openPanel() {
    const client = new reactQuery.QueryClient()
    const wrapper = ({children}: React.PropsWithChildren) => (
      <reactQuery.QueryClientProvider client={client}>
        {children}
      </reactQuery.QueryClientProvider>
    )
    const {result, rerender} = renderHook(
      () => {
        favorites.useFavoritesSync()
        const teams = state.useFavoriteTeams(mockDid)
        return {teams, ...favorites.useFavoriteActions()}
      },
      {wrapper},
    )
    return {
      teams: () => result.current.teams,
      add: (f: FavoriteTeam) => act(() => result.current.add(f)),
      remove: (f: FavoriteTeam) => act(() => result.current.remove(f)),
      /** Clicks without waiting for the save. */
      click: (action: 'add' | 'remove', f: FavoriteTeam) =>
        act(() => {
          result.current[action](f).catch(() => {})
        }),
      switchTo: (next: string | undefined) => {
        mockDid = next
        rerender({})
      },
    }
  }
  /** What a chip calls a team. */
  const name = (f: FavoriteTeam) =>
    renderHook(() => favorites.useTeamName(f)).result.current
  return {covered, openPanel, isFavorite: state.isFavorite, name}
}

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms))
/** Lets everything that's under way finish. */
const settle = () => act(() => jest.advanceTimersByTimeAsync(10_000))

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) =>
        k in storage ? JSON.stringify(storage[k]) : null,
      setItem: (k: string, v: string) => {
        storage[k] = JSON.parse(v)
      },
    },
  })
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: {origin: 'https://app.test'},
  })
})

beforeEach(() => {
  jest.useFakeTimers()
  storage = {}
  repos = {
    [ANN]: {[`${SPOILERS}/self`]: {mode: 'myTeams', games: []}},
    [BOB]: {[`${SPOILERS}/self`]: {mode: 'myTeams', games: []}},
  }
  writes = []
  reads = []
  beforeAnswer = () => Promise.resolve()
  beforeWrite = () => Promise.resolve()
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(input => Promise.resolve(answer(input)))
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
  expect(writes).toEqual([])
})

describe('saved teams', () => {
  it('shows a new account the example, visit after visit, and saves it nowhere', async () => {
    for (let visit = 1; visit <= 2; visit++) {
      const page = openPage(ANN)
      const panel = page.openPanel()
      await settle()
      await page.covered()
      expect(panel.teams()).toEqual([BENGALS])
      expect(storedTeams()).toEqual({})
    }
  })

  it('writes nothing for a browser that already holds the example', async () => {
    storage[OLD_KEY] = [BENGALS]
    const panel = openPage(ANN).openPanel()
    await settle()
    expect(panel.teams()).toEqual([BENGALS])
    expect(storedTeams()).toEqual({[OLD_KEY]: [BENGALS]})
  })

  it("keeps somebody else's teams out of an account without a list", async () => {
    storage[OLD_KEY] = [LAKERS]
    const page = openPage(ANN)
    const panel = page.openPanel()
    expect(panel.teams()).toEqual([BENGALS])
    await settle()
    await page.covered()
    expect(panel.teams()).toEqual([BENGALS])
    expect(storedTeams()).toEqual({[OLD_KEY]: [LAKERS]})
  })

  it("keeps somebody else's teams out of an account with a list", async () => {
    storage[OLD_KEY] = [LAKERS, BENGALS]
    saveTeams(ANN, [EAGLES])
    const page = openPage(ANN)
    const panel = page.openPanel()
    await settle()
    await act(() => page.covered())
    expect(panel.teams()).toEqual([team('nfl', 'PHI')])
    expect(storedTeams()).toEqual({
      [OLD_KEY]: [LAKERS, BENGALS],
      [`${OLD_KEY}.${ANN}`]: [team('nfl', 'PHI')],
    })
  })

  it("takes the names from the account's list here, then from the old one", async () => {
    const philly = team('nfl', 'PHI', 'Philly')
    storage[`${OLD_KEY}.${ANN}`] = [philly]
    storage[OLD_KEY] = [EAGLES, LAKERS]
    const reds = team('mlb', 'CIN')
    saveTeams(ANN, [reds, LAKERS, philly])
    const panel = openPage(ANN).openPanel()
    expect(panel.teams()).toEqual([philly])
    await settle()
    expect(panel.teams()).toEqual([reds, LAKERS, philly])
  })

  it('takes a name nobody saved from the team itself, and an old abbreviation is no name', async () => {
    storage[`${OLD_KEY}.${ANN}`] = [team('nfl', 'PHI', 'PHI')]
    saveTeams(ANN, [EAGLES, LAKERS])
    const page = openPage(ANN)
    page.openPanel()
    await settle()
    expect(storedTeams()[`${OLD_KEY}.${ANN}`]).toEqual([
      {league: 'nfl', team: 'PHI'},
      {league: 'nba', team: 'LAL'},
    ])
    mockTeamNames = {'nba-lal': 'Los Angeles Lakers', 'nfl-phi': 'Eagles'}
    expect(page.name(team('nba', 'LAL'))).toBe('Los Angeles Lakers')
    expect(page.name(team('nfl', 'PHI', 'PHI'))).toBe('Eagles')
    expect(page.name(team('nfl', 'PHI', 'Philly'))).toBe('Philly')
    mockTeamNames = {}
    expect(page.name(team('nba', 'LAL'))).toBe('LAL')
  })

  it('replaces the example with the first team', async () => {
    const panel = openPage(ANN).openPanel()
    await settle()
    await panel.add(EAGLES)
    expect(panel.teams()).toEqual([EAGLES])
    await settle()
    expect(takeWrites()).toEqual([
      `put ${ANN}/${ITEM}/favorites-nfl-phi`,
      `put ${ANN}/${LIST}/favorites`,
    ])

    const page = openPage(ANN)
    const again = page.openPanel()
    await settle()
    expect(again.teams()).toEqual([EAGLES])
    expect(await act(() => page.covered())).toEqual(['nfl-PHI'])
  })

  it("lets the example's team be picked", async () => {
    const page = openPage(ANN)
    const panel = page.openPanel()
    await settle()
    expect(page.isFavorite(panel.teams(), 'nfl', 'CIN')).toBe(false)
    await panel.add(BENGALS)
    expect(page.isFavorite(panel.teams(), 'nfl', 'CIN')).toBe(true)
    expect(panel.teams()).toEqual([BENGALS])
    expect(takeWrites()).toEqual([
      `put ${ANN}/${ITEM}/favorites-nfl-cin`,
      `put ${ANN}/${LIST}/favorites`,
    ])
  })

  it('removes the example for good, without a delete', async () => {
    const panel = openPage(ANN).openPanel()
    await settle()
    await panel.remove(BENGALS)
    expect(panel.teams()).toEqual([])

    const page = openPage(ANN)
    const again = page.openPanel()
    await settle()
    expect(await page.covered()).toEqual([])
    expect(again.teams()).toEqual([])
  })

  it('deletes a saved team', async () => {
    saveTeams(ANN, [BENGALS, EAGLES])
    const panel = openPage(ANN).openPanel()
    await settle()
    await panel.remove(BENGALS)
    expect(panel.teams()).toEqual([team('nfl', 'PHI')])
    expect(takeWrites()).toEqual([`delete ${ANN}/${ITEM}/favorites-nfl-cin`])
  })

  it('loads the My teams feed anew after a team is added or removed', async () => {
    const reloads = jest.spyOn(
      reactQuery.QueryClient.prototype,
      'invalidateQueries',
    )
    const feedReloads = () =>
      reloads.mock.calls.filter(([x]) =>
        String(x?.queryKey?.[1]).endsWith('/myteams'),
      ).length
    const panel = openPage(ANN).openPanel()
    await settle()
    expect(feedReloads()).toBe(0)
    await panel.add(EAGLES)
    await settle()
    expect(feedReloads()).toBe(1)
    await panel.remove(EAGLES)
    await settle()
    expect(feedReloads()).toBe(2)
    expect(takeWrites()).toHaveLength(3)
  })

  it('writes the list record only where there is none', async () => {
    saveTeams(ANN, [])
    const page = openPage(ANN)
    await page.covered()
    await page.openPanel().add(EAGLES)
    expect(takeWrites()).toEqual([`put ${ANN}/${ITEM}/favorites-nfl-phi`])
  })

  it('takes back a first team before anything has been saved or read', async () => {
    beforeAnswer = () => wait(400)
    beforeWrite = () => wait(400)
    const panel = openPage(ANN).openPanel()
    panel.click('add', EAGLES)
    await act(() => jest.advanceTimersByTimeAsync(100))
    panel.click('remove', EAGLES)
    await settle()
    expect(panel.teams()).toEqual([])
    expect(records(ANN, ITEM)).toEqual([])
    expect(takeWrites()).toEqual([
      `put ${ANN}/${ITEM}/favorites-nfl-phi`,
      `delete ${ANN}/${ITEM}/favorites-nfl-phi`,
      `put ${ANN}/${LIST}/favorites`,
    ])
  })

  it("removes the example's team from an account that can't be read yet", async () => {
    saveTeams(ANN, [BENGALS, LAKERS])
    beforeAnswer = () => Promise.reject(new TypeError('offline'))
    const panel = openPage(ANN).openPanel()
    expect(panel.teams()).toEqual([BENGALS])
    await panel.remove(BENGALS)
    expect(takeWrites()).toEqual([`delete ${ANN}/${ITEM}/favorites-nfl-cin`])

    // The panel asks again by itself
    beforeAnswer = () => Promise.resolve()
    await settle()
    expect(panel.teams()).toEqual([team('nba', 'LAL')])
  })

  it('takes the teams from the account, without the index', async () => {
    saveTeams(ANN, [LAKERS])
    await openPage(ANN).openPanel().add(EAGLES)
    takeWrites()
    const page = openPage(ANN)
    await page.covered()
    const panel = page.openPanel()
    await settle()
    expect(panel.teams()).toEqual([team('nba', 'LAL'), EAGLES])
    expect(await page.covered()).toEqual(['nfl-PHI', 'nba-LAL'])
  })

  it('keeps a pick whose save is on its way when the list is read', async () => {
    saveTeams(ANN, [LAKERS])
    beforeAnswer = () => wait(100)
    beforeWrite = () => wait(1_000)
    const page = openPage(ANN)
    const panel = page.openPanel()
    panel.click('add', EAGLES)
    const covered = page.covered()
    await settle()
    expect(await covered).toEqual(['nfl-PHI', 'nba-LAL'])
    expect(panel.teams()).toEqual([team('nba', 'LAL'), EAGLES])
    expect(takeWrites()).toContain(`put ${ANN}/${ITEM}/favorites-nfl-phi`)
  })

  it('takes a team off again when it could not be saved', async () => {
    const panel = openPage(ANN).openPanel()
    await settle()
    beforeWrite = () => Promise.reject(new Error('refused'))
    panel.click('add', EAGLES)
    await settle()
    expect(panel.teams()).toEqual([BENGALS])
    expect(records(ANN, ITEM)).toEqual([])
    expect(records(ANN, LIST)).toEqual([])

    // No example comes back as somebody's pick
    const again = openPage(ANN).openPanel()
    await settle()
    expect(again.teams()).toEqual([BENGALS])
    beforeWrite = () => Promise.resolve()
    await again.add(LAKERS)
    expect(again.teams()).toEqual([LAKERS])
    takeWrites()
  })

  it('puts a team back when it could not be deleted', async () => {
    saveTeams(ANN, [EAGLES, LAKERS])
    const panel = openPage(ANN).openPanel()
    await settle()
    beforeWrite = () => Promise.reject(new Error('offline'))
    panel.click('remove', EAGLES)
    await settle()
    expect(panel.teams()).toEqual([team('nfl', 'PHI'), team('nba', 'LAL')])
  })

  it('undoes only what failed when several changes are on their way', async () => {
    saveTeams(ANN, [LAKERS])
    const panel = openPage(ANN).openPanel()
    await settle()
    beforeWrite = async key => {
      await wait(400)
      if (key.endsWith('nfl-phi')) throw new Error('refused')
    }
    panel.click('add', EAGLES)
    panel.click('remove', LAKERS)
    panel.click('add', BENGALS)
    expect(panel.teams()).toEqual([EAGLES, BENGALS])
    await settle()
    expect(panel.teams()).toEqual([BENGALS])
    expect(takeWrites()).toEqual([
      `delete ${ANN}/${ITEM}/favorites-nba-lal`,
      `put ${ANN}/${ITEM}/favorites-nfl-cin`,
    ])
  })

  it('keeps the first team when the page is closed before the list is saved', async () => {
    const panel = openPage(ANN).openPanel()
    await settle()
    beforeWrite = key =>
      key.startsWith(LIST) && !key.startsWith(ITEM)
        ? new Promise(() => {})
        : Promise.resolve()
    panel.click('add', EAGLES)
    await settle()
    expect(takeWrites()).toEqual([`put ${ANN}/${ITEM}/favorites-nfl-phi`])

    const page = openPage(ANN)
    const again = page.openPanel()
    await settle()
    expect(again.teams()).toEqual([EAGLES])
    // The next team brings the list
    beforeWrite = () => Promise.resolve()
    await again.add(LAKERS)
    expect(takeWrites()).toEqual([
      `put ${ANN}/${ITEM}/favorites-nba-lal`,
      `put ${ANN}/${LIST}/favorites`,
    ])
  })

  it('knows a team with a dash in its key again', async () => {
    storage[OLD_KEY] = [MIAMI]
    saveTeams(ANN, [MIAMI])
    const page = openPage(ANN)
    const panel = page.openPanel()
    await settle()
    expect(panel.teams()).toEqual([MIAMI])
    expect(await page.covered()).toEqual(['cfb-M-OH'])
  })

  it('shows each account its own teams when switching in one tab', async () => {
    saveTeams(ANN, [LAKERS])
    saveTeams(BOB, [EAGLES])
    const panel = openPage(ANN).openPanel()
    await settle()
    expect(panel.teams()).toEqual([team('nba', 'LAL')])

    panel.switchTo(BOB)
    expect(panel.teams()).toEqual([BENGALS])
    await settle()
    expect(panel.teams()).toEqual([team('nfl', 'PHI')])

    panel.switchTo(ANN)
    expect(panel.teams()).toEqual([team('nba', 'LAL')])
    await panel.add(BENGALS)
    expect(takeWrites()).toEqual([`put ${ANN}/${ITEM}/favorites-nfl-cin`])

    panel.switchTo(BOB)
    expect(panel.teams()).toEqual([team('nfl', 'PHI')])
  })

  it('keeps the teams of a signed-out visitor in this browser', async () => {
    storage[OLD_KEY] = [LAKERS]
    const panel = openPage().openPanel()
    expect(panel.teams()).toEqual([LAKERS])
    await panel.add(EAGLES)
    await panel.remove(LAKERS)
    expect(storedTeams()).toEqual({[OLD_KEY]: [EAGLES]})

    panel.switchTo(ANN)
    await settle()
    expect(panel.teams()).toEqual([BENGALS])
  })
})

const ALL = ['nfl-CIN', 'nfl-PHI', 'nba-LAL', 'cfb-M-OH']

describe('covers for my teams', () => {
  it.each([
    ['myTeams', ['nfl-PHI', 'nba-LAL']],
    ['all', ['nfl-CIN', 'nfl-PHI', 'nba-LAL', 'cfb-M-OH']],
  ])(
    'are right on the first page after the update, for two requests at once (%s)',
    async (mode, teams) => {
      storage[OLD_KEY] = [EAGLES, LAKERS]
      saveTeams(ANN, [LAKERS, EAGLES])
      repos[ANN][`${SPOILERS}/self`] = {mode, games: []}
      beforeAnswer = () => new Promise(resolve => setTimeout(resolve, 2_000))

      const page = openPage(ANN)
      const both = Promise.all([page.covered(), page.covered()])
      await jest.advanceTimersByTimeAsync(5_000)
      expect(await both).toEqual([teams, teams])
      expect(teamReads()).toBe(1)
      // In the order they were added, and with the full names that only the old list has
      expect(storage[`${OLD_KEY}.${ANN}`]).toEqual([LAKERS, EAGLES])
    },
  )

  it('go by the account that asks', async () => {
    saveTeams(ANN, [EAGLES])
    saveTeams(BOB, [LAKERS])
    const page = openPage(ANN)
    expect(await page.covered(ANN)).toEqual(['nfl-PHI'])
    expect(await page.covered(BOB)).toEqual(['nba-LAL'])
    expect(await page.covered(ANN)).toEqual(['nfl-PHI'])
  })

  it('find the teams behind long rankings', async () => {
    saveTeams(ANN, [EAGLES])
    for (let i = 0; i < 230; i++) {
      repos[ANN][`${ITEM}/ranking-nba-${i}`] = {
        list: `at://${ANN}/${LIST}/ranking-nba`,
        subject: `at://${BOT}/com.professorbutts.sports.team/nba-lal`,
      }
    }
    expect(await openPage(ANN).covered()).toEqual(['nfl-PHI'])
    expect(teamReads()).toBe(3)
  })

  it.each([
    ['fails', () => Promise.resolve(json({error: 'Oops'}, 500))],
    ['refuses', () => Promise.resolve(json({error: 'Forbidden'}, 403))],
    ["can't be reached", () => Promise.reject(new TypeError('offline'))],
  ])(
    "are for every game when the account's server %s, and ask again next time",
    async (_, failure) => {
      saveTeams(ANN, [EAGLES])
      const page = openPage(ANN)
      beforeAnswer = failure
      expect(await page.covered()).toEqual(ALL)
      beforeAnswer = () => Promise.resolve()
      expect(await page.covered()).toEqual(['nfl-PHI'])
      await page.covered()
      expect(teamReads()).toBe(2)
    },
  )

  it.each([ITEM, SPOILERS])(
    "don't hold up posts for long when a read gets no answer (%s)",
    async stuck => {
      saveTeams(ANN, [EAGLES])
      const page = openPage(ANN)
      let n = 0
      beforeAnswer = collection =>
        collection === stuck && !n++ ? new Promise(() => {}) : Promise.resolve()
      const both = Promise.all([page.covered(), page.covered()])
      await jest.advanceTimersByTimeAsync(5_000)
      const teams = stuck === ITEM ? ['nfl-CIN'] : ALL
      expect(await both).toEqual([teams, teams])
      expect(await page.covered()).toEqual(['nfl-PHI'])
    },
  )

  it("ask for the teams and the list at once, so that it's one wait", async () => {
    beforeAnswer = () => wait(1_000)
    const covered = openPage(ANN).covered()
    await jest.advanceTimersByTimeAsync(1_000)
    expect(jest.getTimerCount()).toBeLessThanOrEqual(2) // Only the time limits
    expect(reads.sort()).toEqual([LIST, ITEM, SPOILERS])
    await covered
  })

  it("still go by the saved mode when only the teams can't be read", async () => {
    repos[ANN] = {[`${SPOILERS}/self`]: {mode: 'all', games: []}}
    beforeAnswer = collection =>
      collection === ITEM
        ? Promise.reject(new TypeError('offline'))
        : new Promise(resolve => setTimeout(resolve, 2_000))
    const covered = openPage(ANN).covered()
    await jest.advanceTimersByTimeAsync(5_000)
    expect(await covered).toEqual(['nfl-CIN', 'nfl-PHI', 'nba-LAL', 'cfb-M-OH'])
  })

  it('take an emptied list for what it is, but not a missing one', async () => {
    storage[`${OLD_KEY}.${ANN}`] = [EAGLES]
    storage[`${OLD_KEY}.${BOB}`] = [EAGLES]
    saveTeams(ANN, [])
    const page = openPage(ANN)
    expect(await page.covered(ANN)).toEqual([])
    expect(await page.covered(BOB)).toEqual(['nfl-PHI'])
  })

  it("don't bring back a team that's removed while the list is read", async () => {
    storage[`${OLD_KEY}.${ANN}`] = [EAGLES, LAKERS]
    saveTeams(ANN, [EAGLES, LAKERS])
    const page = openPage(ANN)
    beforeAnswer = async collection => {
      if (collection !== ITEM || teamReads() > 1) return
      const before = json({records: records(ANN, ITEM)})
      await wait(100)
      return before
    }
    const panel = page.openPanel()
    panel.click('remove', LAKERS)
    await settle()
    expect(panel.teams()).toEqual([EAGLES])
    expect(await page.covered()).toEqual(['nfl-PHI'])
    expect(teamReads()).toBe(2)
    expect(takeWrites()).toEqual([`delete ${ANN}/${ITEM}/favorites-nba-lal`])
  })
})
