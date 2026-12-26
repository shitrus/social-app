import {type ReactNode} from 'react'
import type * as ReactNative from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render} from '@testing-library/react-native'

import {type PanelBoard, type PanelGame, type PanelTeam} from '../api'
import {SportsPanel} from '../SportsPanel'
import {addFavoriteTeam} from '../state'

// The panel's look isn't under test
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof ReactNative>('react-native').Text,
}))
jest.mock('#/components/Button', () => {
  const {Pressable, Text} =
    jest.requireActual<typeof ReactNative>('react-native')
  return {
    Button: ({
      label,
      disabled,
      onPress,
      children,
    }: {
      label: string
      disabled?: boolean
      onPress?: () => void
      children: ReactNode
    }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint=""
        disabled={disabled}
        onPress={onPress}>
        {children}
      </Pressable>
    ),
    ButtonIcon: () => null,
    ButtonText: Text,
  }
})
jest.mock('#/components/Menu', () => {
  const {Pressable, View, Text} =
    jest.requireActual<typeof ReactNative>('react-native')
  return {
    Root: View,
    Trigger: (p: {
      label: string
      children: (state: object) => React.ReactElement
    }) => p.children({props: {accessibilityLabel: p.label}}),
    Outer: View,
    LabelText: () => null,
    Group: View,
    Item: (p: {label: string; onPress: () => void}) => (
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel={`Choose ${p.label}`}
        accessibilityHint=""
        onPress={p.onPress}
      />
    ),
    ItemText: Text,
    ItemRadio: () => null,
  }
})
jest.mock('#/components/forms/SegmentedControl', () => ({}))
jest.mock('#/components/icons/ArrowRotate', () => ({}))
jest.mock('#/components/icons/Chevron', () => ({
  ChevronBottom_Stroke2_Corner0_Rounded: () => null,
  ChevronRight_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Eye', () => ({
  Eye_Stroke2_Corner0_Rounded: () => null,
  EyeSlash_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Plus', () => ({}))
jest.mock('#/components/icons/TimesLarge', () => ({}))
jest.mock('#/components/Post/Embed/Scoreboard', () => {
  const {Text} = jest.requireActual<typeof ReactNative>('react-native')
  return {
    ScoreboardGameCard: ({game}: {game: PanelGame}) => (
      <Text>{`Card ${game.league} ${game.away.score}:${game.home.score}`}</Text>
    ),
  }
})
jest.mock('#/components/Toast', () => ({}))
jest.mock('#/components/Post/Embed/Scoreboard/SetScores', () => ({}))
jest.mock('../SportsInput', () => ({
  SportsInput: jest.requireActual<typeof ReactNative>('react-native').TextInput,
}))
jest.mock('../FanBlock', () => ({
  FanBlock: () => null,
  gameUri: (rkey: string) => `at://bot/game/${rkey}`,
}))
jest.mock('../leagueLogos', () => ({
  LeagueLogo: () => null,
  labelWithoutEmoji: (label: string) => label,
}))
jest.mock('../Rankings', () => ({
  RankingsSection: () => null,
  teamUri: (league: string, team: string) => `${league}-${team}`,
  useFollowerCount: () => ({}),
}))
jest.mock('../TeamLogo', () => ({TeamLogo: () => null}))
jest.mock('../WatchersRow', () => ({WatchersRow: () => null}))
jest.mock('#/lexicons', () => ({
  com: {
    atproto: {
      repo: {putRecord: 'put', deleteRecord: 'delete'},
      server: {getServiceAuth: 'auth'},
    },
  },
}))
jest.mock('#/state/queries/post-feed', () => ({
  RQKEY: (feed: string) => ['post-feed', feed, {}],
  RQKEY_ROOT: 'post-feed',
}))
jest.mock('#/state/queries/usePostThread/types', () => ({
  postThreadQueryKeyRoot: 'post-thread',
}))
/** What the app's clock says; it goes on once a minute. */
let mockNow = 0
jest.mock('#/state/shell', () => ({useTickEveryMinute: () => mockNow}))
const mockSignIn = jest.fn()
jest.mock('#/state/shell/logged-out', () => ({
  useLoggedOutViewControls: () => ({requestSwitchToAccount: mockSignIn}),
}))
jest.mock('#/state/util', () => ({
  useCloseAllActiveElements: () => () => {},
}))

const LABELER = 'did:plc:fmnlag6dlehqu4734z3npiuv'
const BOT = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const SPOILERS = 'com.professorbutts.sports.spoilers'
type Settings = {mode: string; games: {game: string; cover: boolean}[]}

jest.setTimeout(120_000)

let mockDid: string | undefined
/** Bluesky's own setting for our label. Undefined: not subscribed. */
let mockLabel: string | undefined
/** The account's record, on its own server. */
let record: {value: Settings; cid: string} | undefined
let isServerDown = false
let answersAfter = 0
let writes: Settings[] = []
let requests: string[] = []
let visitor = 0

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

jest.mock('#/state/queries/preferences', () => ({
  usePreferencesQuery: () => ({
    isPending: false,
    data: {
      moderationPrefs: {
        labelers: mockLabel
          ? [
              {
                did: 'did:plc:fmnlag6dlehqu4734z3npiuv',
                labels: {'score-spoiler': mockLabel},
              },
            ]
          : [],
      },
    },
  }),
  useSetContentLabelMutation: () => ({
    isPending: false,
    mutateAsync: ({visibility}: {visibility: string}) => {
      mockLabel = visibility
      return Promise.resolve()
    },
  }),
}))
jest.mock('#/state/queries/labeler', () => ({
  useLabelerSubscriptionMutation: () => ({
    isPending: false,
    mutateAsync: () => {
      mockLabel = 'warn'
      return Promise.resolve()
    },
  }),
}))

/** The account's server. It saves only what the person asked for, and only over what was read. */
const mockClient = {
  agent: {
    fetchHandler: async (path: string) => {
      if (answersAfter)
        await new Promise(resolve => setTimeout(resolve, answersAfter))
      if (isServerDown) return json({}, 500)
      if (path.includes('listRecords')) return json({records: []})
      return path.includes(SPOILERS) && record ? json(record) : json({}, 400)
    },
  },
  call: (
    action: string,
    input: {collection: string; record: Settings; swapRecord?: string | null},
  ) => {
    if (action === 'auth') return Promise.resolve({token: 't'})
    if (action !== 'put' || input.collection !== SPOILERS)
      throw new Error(`Nobody asked for this: ${action} ${input.collection}`)
    if (isServerDown) return Promise.reject(new Error('down'))
    if (input.swapRecord !== (record?.cid ?? null))
      return Promise.reject(new Error('InvalidSwap'))
    const value = {mode: input.record.mode, games: input.record.games}
    record = {value, cid: `${record?.cid ?? 'cid'}+`}
    writes.push(value)
    return Promise.resolve({cid: record.cid})
  },
}
jest.mock('#/state/session', () => ({
  useSession: () => ({
    hasSession: !!mockDid,
    currentAccount: mockDid ? {did: mockDid} : undefined,
  }),
  usePdsClient: () => mockClient,
}))

const side = (name: string, score: number) => ({
  name,
  abbreviation: name.slice(0, 3).toUpperCase(),
  score,
})
const game = (
  away: string,
  home: string,
  more: Partial<PanelGame> = {},
): PanelGame => ({
  kind: 'game',
  rkey: away,
  league: 'nba',
  leagueLabel: '🏀 NBA',
  gameId: away,
  status: 'final',
  startsAt: '2026-12-24T03:00:00.000Z',
  period: '2OT',
  line: `${away} 101, ${home} 99, Final/2OT`,
  title: `${away} at ${home}`,
  away: side(away, 101),
  home: side(home, 99),
  ...more,
})

/** The panel's list, and what the bot knows about any team. */
let live: PanelGame[] = []
let finals: PanelGame[] = []
let leaderboards: Partial<PanelBoard>[] = []
let teamInfo: Partial<PanelTeam> | undefined
let found: PanelGame[] = []

function answer(input: RequestInfo | URL) {
  const url = input as string
  requests.push(url)
  if (teamInfo && url.includes('/panel/team'))
    return Promise.resolve(json(teamInfo))
  if (url.includes('/search')) return Promise.resolve(json({games: found}))
  if (!url.endsWith('live.json')) return Promise.resolve(json({}, 401))
  return Promise.resolve(
    json({
      snapshotAt: new Date().toISOString(),
      feedAt: null,
      live,
      finals,
      upcoming: [],
      leaderboards,
    }),
  )
}

const queryClients: QueryClient[] = []
function openPanel() {
  const client = new QueryClient()
  queryClients.push(client)
  const page = (
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <SportsPanel />
      </QueryClientProvider>
    </I18nProvider>
  )
  const screen = render(page)
  return {
    ...screen,
    press: async (name: string | RegExp) => {
      const [button] = screen.getAllByLabelText(name)
      fireEvent.press(button)
      await settle()
      screen.rerender(page)
    },
    /** Everything that can be read or heard. */
    says: () => JSON.stringify(screen.toJSON()),
  }
}
const settle = (ms = 2_000) => act(() => jest.advanceTimersByTimeAsync(ms))
const allGames = (games: Settings['games'] = []) => ({
  value: {mode: 'all', games},
  cid: 'cid',
})

i18n.loadAndActivate({locale: 'en', messages: {}})

beforeEach(() => {
  jest.useFakeTimers()
  mockDid = `did:plc:visitor${++visitor}`
  mockLabel = 'warn'
  record = undefined
  isServerDown = false
  answersAfter = 0
  writes = []
  requests = []
  live = [game('Bulls', 'Heat', {status: 'live', period: 'OT'})]
  finals = [game('Lakers', 'Nets')]
  leaderboards = []
  teamInfo = undefined
  mockNow = Date.now()
  jest.spyOn(globalThis, 'fetch').mockImplementation(answer)
})
afterEach(() => {
  queryClients.splice(0).forEach(c => c.clear())
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('a covered game in the panel', () => {
  it('shows its teams and where it stands, and no numbers', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    expect(panel.says()).toContain('Lakers')
    expect(panel.getByText('Live')).toBeTruthy()
    expect(panel.getAllByText('Final')).toHaveLength(2)
    expect(panel.says()).not.toMatch(/101|99|OT/)
    expect(panel.says()).toContain('Scores of all games are covered')
  })

  it('stays covered when it is opened', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    await panel.press(/^Lakers at Nets, Final/)
    expect(panel.says()).toContain('Tap Show to see this game')
    expect(panel.says()).not.toMatch(/101|99|OT/)
    expect(requests.filter(url => url.includes('/panel/game'))).toEqual([])
  })

  it('shows this one game with a tap, and saves that', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    await panel.press('Show the score of Lakers at Nets')
    const games = [{game: 'at://bot/game/Lakers', cover: false}]
    expect(writes).toEqual([{mode: 'all', games}])
    expect(panel.getAllByText('101')).toHaveLength(1)
    expect(
      panel.getByLabelText('Cover the score of Lakers at Nets'),
    ).toBeTruthy()
    expect(
      panel.getAllByLabelText('Show the score of Bulls at Heat'),
    ).toBeTruthy()
  })

  it("gives nothing away before the account's settings are here", async () => {
    record = {value: {mode: 'myTeams', games: []}, cid: 'cid'}
    answersAfter = 4_000
    const panel = openPanel()
    await settle()
    expect(panel.says()).toContain('Lakers')
    expect(panel.says()).not.toMatch(/101|99/)
    await panel.press('Show the score of Lakers at Nets')
    await settle()
    // Neither is one of my teams, and the tap came too early
    expect(panel.getAllByText('101')).toHaveLength(2)
    expect(writes).toEqual([])
  })
})

describe('a leaderboard', () => {
  const board = {
    league: 'f1',
    leagueLabel: 'F1',
    startsAt: '',
    rows: Array.from({length: 7}, (_, i) => ({
      position: i + 1,
      name: `Driver ${i}`,
      score: `+${i}.1`,
    })),
  }
  beforeEach(() => {
    finals = []
    live = []
    leaderboards = [
      {...board, rkey: 'gp', name: 'Abu Dhabi Grand Prix', status: 'final'},
    ]
  })

  it('is covered with all games, until a tap shows it', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    expect(panel.getByText('Abu Dhabi Grand Prix')).toBeTruthy()
    expect(panel.says()).not.toMatch(/Driver|\.1/)
    expect(panel.queryByText('Show more')).toBeNull()
    await panel.press('Show the score of Abu Dhabi Grand Prix')
    expect(panel.getByText('Driver 0')).toBeTruthy()
    const game = `at://${BOT}/com.professorbutts.sports.leaderboard/gp`
    expect(writes).toEqual([{mode: 'all', games: [{game, cover: false}]}])
    await panel.press('Cover the score of Abu Dhabi Grand Prix')
    expect(panel.says()).not.toContain('Driver')
  })

  it('stays open with my teams, and before it starts', async () => {
    record = {value: {mode: 'myTeams', games: []}, cid: 'cid'}
    const panel = openPanel()
    await settle()
    expect(panel.getByText('Driver 0')).toBeTruthy()
    expect(panel.queryByLabelText(/the score of/)).toBeNull()

    mockDid = `did:plc:visitor${++visitor}`
    record = allGames()
    leaderboards = [{...leaderboards[0], status: 'scheduled'}]
    const second = openPanel()
    await settle()
    expect(second.getByText('Driver 0')).toBeTruthy()
  })
})

describe('mode Off', () => {
  it.each(['ignore', undefined])('has no eyes (%s)', async label => {
    record = allGames([{game: 'at://bot/game/Lakers', cover: true}])
    mockLabel = label
    const panel = openPanel()
    await settle()
    expect(panel.queryAllByLabelText(/the score of/)).toEqual([])
    expect(panel.getAllByText('101')).toHaveLength(2)
    expect(panel.says()).toContain('Scores show normally')
  })

  it('takes the eyes away when it is chosen', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    await panel.press('Choose Off')
    expect(panel.queryAllByLabelText(/the score of/)).toEqual([])
    expect(mockLabel).toBe('ignore')
    expect(writes).toEqual([{mode: 'off', games: []}])
  })
})

describe("the account's settings", () => {
  it('are shown as saved, also where Sports is opened first', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    expect(panel.getByLabelText('Spoiler mode: All games')).toBeTruthy()
  })

  it("can't be changed, and say so, while they can't be read", async () => {
    record = allGames([{game: 'at://bot/game/Bulls', cover: false}])
    isServerDown = true
    const panel = openPanel()
    await settle(500)
    expect(panel.says()).toContain("Your setting couldn't be loaded")
    for (const eye of panel.getAllByLabelText(
      "Your spoiler setting couldn't be loaded",
    ))
      fireEvent.press(eye)
    expect(writes).toEqual([])

    isServerDown = false
    await panel.press(/Try again$/)
    await settle(60_000)
    expect(panel.getByLabelText('Spoiler mode: All games')).toBeTruthy()
    expect(
      panel.getByLabelText('Cover the score of Bulls at Heat'),
    ).toBeTruthy()
  })

  it('are asked for at once with Try again, also while the next try waits', async () => {
    record = allGames()
    isServerDown = true
    const panel = openPanel()
    // Three have failed, and the fourth is eight seconds away
    await settle(8_000)
    isServerDown = false
    await panel.press(/Try again$/)
    expect(panel.getByLabelText('Spoiler mode: All games')).toBeTruthy()
  })

  it('are not replaced when another device has changed them since', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    const other = {
      value: {
        mode: 'all',
        games: [{game: 'at://bot/game/Bulls', cover: false}],
      },
      cid: 'other',
    }
    record = other
    await panel.press('Show the score of Lakers at Nets')
    expect(record).toEqual(other)
    await settle()
    // They have been read again, and now a tap adds to them
    expect(
      panel.getByLabelText('Cover the score of Bulls at Heat'),
    ).toBeTruthy()
    await panel.press('Show the score of Lakers at Nets')
    expect(record.value.games).toHaveLength(2)
  })

  it('keep two quick taps', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    for (const name of ['Lakers at Nets', 'Bulls at Heat'])
      fireEvent.press(panel.getAllByLabelText(`Show the score of ${name}`)[0])
    await settle()
    expect(record.value.games).toHaveLength(2)
    expect(panel.queryAllByLabelText(/^Show the score of/)).toEqual([])
  })

  it('are each their own when switching accounts', async () => {
    record = allGames()
    const panel = openPanel()
    await settle()
    expect(panel.getByLabelText('Spoiler mode: All games')).toBeTruthy()
    record = {value: {mode: 'myTeams', games: []}, cid: 'cid'}
    mockDid = `did:plc:visitor${++visitor}`
    const second = openPanel()
    await settle()
    expect(second.getByLabelText('Spoiler mode: My teams')).toBeTruthy()
    expect(writes).toEqual([])
  })
})

describe('what the panel says', () => {
  beforeEach(() => {
    mockLabel = undefined
    live = []
    finals = []
  })

  it("shows six live games, a person's team first, and the rest on demand", async () => {
    live = Array.from({length: 9}, (_, i) =>
      game(`T${i}`, 'Heat', {status: 'live', period: 'Q1', line: `Row ${i}`}),
    )
    live[7].home.rank = 3
    live[8] = {...live[8], league: 'nfl', leagueLabel: 'NFL'}
    live[8].away.abbreviation = 'CIN'
    record = {value: {mode: 'off', games: []}, cid: 'cid'}
    addFavoriteTeam(mockDid, {league: 'nfl', team: 'CIN', name: 'Bengals'})
    const panel = openPanel()
    await settle()
    const rows = () =>
      panel
        .getAllByLabelText(/^Row \d/)
        .map(x => /\d/.exec(x.props.accessibilityLabel as string)![0])
        .join('')
    expect(rows()).toBe('870123')
    fireEvent.press(panel.getByText('Show all 9'))
    expect(rows()).toBe('870123456')
    fireEvent.press(panel.getByText('Show less'))
    expect(rows()).toBe('870123')
  })

  it('counts all games of a folded league and shows others in their place', async () => {
    finals = [
      ...Array.from({length: 7}, (_, i) => game(`T${i}`, 'Heat')),
      game('Bengals', 'Bears', {league: 'nfl', leagueLabel: 'NFL'}),
    ]
    const panel = openPanel()
    await settle()
    expect(panel.queryByText('Bengals')).toBeNull()
    await panel.press('Hide 🏀 NBA')
    expect(panel.getByText('🏀 NBA · 7')).toBeTruthy()
    expect(panel.getByText('Bengals')).toBeTruthy()
    expect(panel.queryByText(/^Show all/)).toBeNull()
    expect(
      panel.getByLabelText('Show 🏀 NBA').props.accessibilityState,
    ).toMatchObject({expanded: false})
    await panel.press('Show 🏀 NBA')
  })

  it('lists the home team first in soccer, and no 0-0 of a game that was not played', async () => {
    const none = {
      sport: 'soccer',
      away: side('Leeds', 0),
      home: side('Aston Villa', 0),
    }
    finals = [game('a', 'b', {...none, status: 'canceled', period: undefined})]
    const panel = openPanel()
    await settle()
    const says = panel.says()
    expect(says.indexOf('"Aston Villa"')).toBeGreaterThan(0)
    expect(says.indexOf('"Aston Villa"')).toBeLessThan(says.indexOf('"Leeds"'))
    expect(panel.queryAllByText('0')).toEqual([])
  })

  it('says how old a live score is, as time goes on', async () => {
    const at = new Date(mockNow).toISOString()
    live = [game('Bulls', 'Heat', {status: 'live', period: 'Q1', at})]
    const panel = openPanel()
    await settle()
    expect(panel.queryByText(/^as of/)).toBeNull()
    mockNow += 4 * 60e3
    await panel.press('Hide 🏀 NBA')
    await panel.press('Show 🏀 NBA')
    expect(panel.getByText(/^as of \d+:\d\d.[AP]M$/)).toBeTruthy()
  })

  it("says a team's league, the day of its last game, and its points", async () => {
    teamInfo = {
      leagueLabel: '⚽ EPL',
      team: {name: 'Arsenal', abbreviation: 'ARS'},
      live: null,
      last: game('Arsenal', 'Leeds', {startsAt: '2026-12-22T17:00:00.000Z'}),
      next: null,
      standings: {
        rkey: 't',
        league: 'epl',
        name: 'Table',
        rows: [
          {name: 'Arsenal', score: 'P16 W11 D4 L1', points: 37, mine: true},
        ],
      },
    }
    const panel = openPanel()
    await settle()
    expect(panel.says()).toMatch(/"Arsenal",.*⚽\sEPL/)
    expect(panel.getByText(/^Last, Dec\s22$/)).toBeTruthy()
    fireEvent.press(panel.getByText('Standings'))
    expect(panel.getByText('37 pts')).toBeTruthy()
  })

  it('says whether a leaderboard is still going', async () => {
    const board = {league: 'pga', leagueLabel: 'PGA', rows: [], startsAt: ''}
    leaderboards = [
      {...board, rkey: 'a', name: 'Open', status: 'live'},
      {...board, rkey: 'b', name: 'Masters', status: 'final'},
    ]
    const panel = openPanel()
    await settle()
    expect(panel.getByText('Live')).toBeTruthy()
    expect(panel.getAllByText('Final')).toHaveLength(1)
  })
})

describe('signed out', () => {
  beforeEach(() => {
    mockDid = undefined
    mockLabel = undefined
  })

  it('shows no team that nobody chose, and a way to sign in', async () => {
    const panel = openPanel()
    await settle()
    expect(panel.says()).not.toContain('Bengals')
    expect(panel.getByText('Sign in to follow teams.')).toBeTruthy()
    expect(panel.queryByLabelText('Add a team')).toBeNull()
    await panel.press('Sign in')
    expect(mockSignIn).toHaveBeenCalledWith({requestedAccount: 'none'})
  })

  it('opens a game from the list, without asking the bot', async () => {
    const panel = openPanel()
    await settle()
    await panel.press(/^Lakers 101/)
    expect(panel.getByText('Card NBA 101:99')).toBeTruthy()
    expect(requests.filter(url => !url.endsWith('live.json'))).toEqual([])
  })
})

it('offers no cricket team, the panel has no page for one', async () => {
  found = [
    game('England', 'Australia', {
      league: 'intl',
      leagueLabel: '🏏 Internationals',
    }),
    game('England Rugby', 'Wales', {
      league: 'sixn',
      leagueLabel: '🏉 Six Nations',
    }),
  ]
  const panel = openPanel()
  await settle()
  await panel.press('Add a team')
  const input = panel.getByPlaceholderText(/^Add a team/)
  fireEvent.changeText(input, 'england')
  fireEvent(input, 'submitEditing')
  await settle()
  expect(panel.getByLabelText('Add England Rugby')).toBeTruthy()
  expect(panel.queryByLabelText('Add England')).toBeNull()
})

it('uses the labeler of the app', () => {
  const {SPOILER_LABELER_DID} =
    jest.requireActual<typeof import('../spoilerLabels')>('../spoilerLabels')
  expect(SPOILER_LABELER_DID).toBe(LABELER)
})
