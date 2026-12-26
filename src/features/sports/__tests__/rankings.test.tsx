import {type ReactNode} from 'react'
import type * as ReactNative from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render} from '@testing-library/react-native'

import {parseTeamUri, RankingsSection, teamUri} from '../Rankings'
import {getRankingDraft} from '../state'

// The look isn't under test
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
    Button: (p: {
      label: string
      disabled?: boolean
      onPress?: () => void
      children: ReactNode
    }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.label}
        accessibilityHint=""
        disabled={p.disabled}
        onPress={p.onPress}>
        {p.children}
      </Pressable>
    ),
    ButtonIcon: () => null,
    ButtonText: Text,
  }
})
jest.mock('../SportsInput', () => ({
  SportsInput: jest.requireActual<typeof ReactNative>('react-native').TextInput,
}))
jest.mock('#/components/icons/Chevron', () => ({}))
jest.mock('#/components/icons/Plus', () => ({}))
jest.mock('#/components/icons/TimesLarge', () => ({}))
jest.mock('../TeamLogo', () => ({TeamLogo: () => null}))
jest.mock('#/lexicons', () => ({
  com: {atproto: {repo: {applyWrites: 'apply'}}},
}))

const LIST = 'com.professorbutts.sports.list'
const ITEM = 'com.professorbutts.sports.listitem'
type Item = {list: string; subject: string; position: number; note?: string}

let mockDid = 'did:plc:ann'
/** What each account holds: records by <collection>/<rkey>. */
let repos: Record<string, Record<string, object>> = {}
let isServerDown = false
/** Every write an account got, as '<action> <rkey>'. */
let writes: string[] = []

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {status})
const records = (did: string, collection: string) =>
  Object.entries(repos[did] ?? {})
    .filter(([key]) => key.startsWith(`${collection}/`))
    .map(([key, value]) => ({uri: `at://${did}/${key}`, value}))

/** The account's own server. Writes all go through or none does. */
const mockClient = {
  agent: {
    fetchHandler: (path: string) => {
      const q = new URL(path, 'https://pds.test').searchParams
      return Promise.resolve(
        isServerDown
          ? json({}, 502)
          : json({records: records(q.get('repo')!, q.get('collection')!)}),
      )
    },
  },
  call: (
    _: 'apply',
    input: {
      repo: string
      writes: {
        $type: string
        collection: string
        rkey: string
        value: object
      }[]
    },
  ) => {
    if (isServerDown) return Promise.reject(new Error('down'))
    const repo = {...repos[input.repo]}
    for (const w of input.writes) {
      const key = `${w.collection}/${w.rkey}`
      const action = w.$type.split('#')[1]
      if ((action === 'create') === key in repo)
        return Promise.reject(new Error(`Can't ${action} ${key}`))
      if (action === 'delete') delete repo[key]
      else repo[key] = w.value
    }
    repos[input.repo] = repo
    writes.push(...input.writes.map(w => `${w.$type.split('#')[1]} ${w.rkey}`))
    return Promise.resolve({})
  },
}
let mockIsSignedIn = true
jest.mock('#/state/session', () => ({
  useSession: () => ({
    currentAccount: mockIsSignedIn ? {did: mockDid} : undefined,
  }),
  usePdsClient: () => mockClient,
}))

/** Puts a top 25 into the account, as another device would. */
function saveElsewhere(abbrs: string[], keys: Record<string, string> = {}) {
  const uri = `at://${mockDid}/${LIST}/ranking-cfb`
  repos[mockDid] = {
    [`${LIST}/ranking-cfb`]: {
      purpose: `${LIST}#ranking`,
      league: 'cfb',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    ...Object.fromEntries(
      abbrs.map((abbr, i) => [
        `${ITEM}/ranking-cfb-${keys[abbr] ?? abbr}`,
        {list: uri, subject: teamUri('cfb', abbr), position: i + 1},
      ]),
    ),
  }
}
/** The account's top 25, best first. */
const savedTeams = () =>
  records(mockDid, ITEM)
    .map(r => r.value as Item)
    .sort((x, y) => x.position - y.position)
    .map(item => parseTeamUri(item.subject)!.abbr)

let fanPoll: object[] = []
function answer(input: RequestInfo | URL) {
  const url = input as string
  if (url.includes('getFanPoll')) return json({ballots: 1, ranking: fanPoll})
  throw new Error(`Unexpected request: ${url}`)
}
const mockAskBot = jest.fn((path: string) =>
  Promise.resolve({
    team: {name: `Team ${/team=([^&]+)/.exec(path)![1]}`},
  }),
)
jest.mock('#/lib/scorecard', () => ({
  ...jest.requireActual<object>('#/lib/scorecard'),
  scorecardCall: (path: string) => mockAskBot(path),
  searchScorecards: () =>
    Promise.resolve({
      games: [
        {
          kind: 'game',
          league: 'cfb',
          away: {name: 'Bearcats', abbreviation: 'CIN'},
          home: {name: 'Bears', abbreviation: 'BAY'},
        },
        {
          kind: 'game',
          league: 'cfb',
          away: {name: 'Bearcats of Miami', abbreviation: 'M-OH'},
          home: {name: 'Bearcats of Texas', abbreviation: 'TX-ST'},
        },
      ],
    }),
}))
jest.mock('#/components/Post/Embed/Scoreboard/useScoreRecordQuery', () => ({
  useTeamNameQuery: (uri?: string) => ({data: uri && `Record of ${uri}`}),
}))

jest.setTimeout(120_000)
i18n.loadAndActivate({locale: 'en', messages: {}})

const settle = () => act(() => jest.advanceTimersByTimeAsync(3_000))
const clients: QueryClient[] = []
async function open() {
  const client = new QueryClient()
  clients.push(client)
  const section = render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <RankingsSection />
      </QueryClientProvider>
    </I18nProvider>,
  )
  const tap = async (text: string) => {
    fireEvent.press(section.getByText(text))
    await settle()
  }
  await tap('My top 25')
  return {...section, tap}
}
type Section = Awaited<ReturnType<typeof open>>
async function rankBearcats(section: Section, name = 'Bearcats') {
  const field = section.getByLabelText('Add a team to your ranking')
  fireEvent.changeText(field, 'bearcats')
  fireEvent(field, 'submitEditing')
  await settle()
  fireEvent.press(section.getByLabelText(`Rank ${name}`))
  await settle()
}
/** The teams of the ranking on the page, best first. */
const shownTeams = (section: Section) =>
  section
    .queryAllByText(/^Team /)
    .map(x => (x.props.children as string).slice('Team '.length))
async function save(section: Section) {
  fireEvent.press(section.getByLabelText('Save ranking'))
  await settle()
}
async function remove(section: Section, abbr: string) {
  const at = shownTeams(section).indexOf(abbr)
  fireEvent.press(section.getAllByLabelText('Remove from ranking')[at])
  await settle()
}
const isRanked = (section: Section) =>
  !!section.queryByLabelText('Remove from ranking')

beforeEach(() => {
  jest.useFakeTimers()
  repos = {}
  isServerDown = false
  writes = []
  mockIsSignedIn = true
  fanPoll = []
  mockAskBot.mockClear()
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(input => Promise.resolve(answer(input)))
})
afterEach(() => {
  clients.splice(0).forEach(c => c.clear())
  Reflect.deleteProperty(globalThis, 'localStorage')
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('keeps an unsaved top 25 per account and league, until it is saved', async () => {
  const section = await open()
  await rankBearcats(section)
  await section.tap('Fan poll')
  await section.tap('My top 25')
  expect(isRanked(section)).toBe(true)
  await section.tap('NBA')
  expect(isRanked(section)).toBe(false)
  await section.tap('CFB')
  expect(isRanked(section)).toBe(true)
  section.unmount()

  mockDid = 'did:plc:bob'
  expect(isRanked(await open())).toBe(false)
  mockDid = 'did:plc:ann'
  const again = await open()
  expect(isRanked(again)).toBe(true)
  expect(writes).toEqual([])

  await save(again)
  expect(writes).toEqual(['create ranking-cfb', 'create ranking-cfb-cin'])
  expect(isRanked(again)).toBe(true)
  expect(getRankingDraft(mockDid, 'cfb')).toBeNull()
})

it('lets go of a draft that is discarded, and says why a long note keeps it from being saved', async () => {
  mockDid = 'did:plc:cat'
  const section = await open()
  await rankBearcats(section)
  fireEvent.press(section.getByLabelText('Add a note'))
  fireEvent.changeText(section.getByLabelText('Note'), 'x'.repeat(101))
  expect(
    section.getByText(/^This note has 101 characters\. Shorten it to 100/),
  ).toBeTruthy()
  await section.tap('Discard')
  expect(isRanked(section)).toBe(false)
})

describe('teams with a hyphen in their key', () => {
  it('reads the league and the team', () => {
    expect(parseTeamUri(teamUri('cfb', 'M-OH'))).toEqual({
      league: 'cfb',
      abbr: 'm-oh',
    })
    expect(parseTeamUri(teamUri('cfb', 'CIN'))).toEqual({
      league: 'cfb',
      abbr: 'cin',
    })
  })
  it('gives each its own record, and finds the one that was saved as x', async () => {
    mockDid = 'did:plc:hyphen'
    saveElsewhere(['osu', 'm-oh'], {'m-oh': 'x'})
    const section = await open()
    await rankBearcats(section, 'Bearcats of Texas')
    await save(section)
    expect(writes).toEqual(['create ranking-cfb-tx-st'])
    expect(savedTeams()).toEqual(['osu', 'm-oh', 'tx-st'])

    await remove(section, 'osu')
    await save(section)
    expect(writes.slice(1).sort()).toEqual([
      'delete ranking-cfb-osu',
      'update ranking-cfb-tx-st',
      'update ranking-cfb-x',
    ])
    await remove(section, 'm-oh')
    await save(section)
    expect(savedTeams()).toEqual(['tx-st'])
  })
})

describe('a saved top 25', () => {
  let visitor = 0
  beforeEach(() => {
    mockDid = `did:plc:fan${++visitor}`
  })

  it("can't be changed while it can't be read, and is asked for again", async () => {
    saveElsewhere(['osu', 'uga', 'tex'])
    isServerDown = true
    const section = await open()
    expect(section.getByText("Couldn't load your saved ranking.")).toBeTruthy()
    expect(section.queryByLabelText('Add a team to your ranking')).toBeNull()
    expect(section.queryByLabelText('Save ranking')).toBeNull()

    isServerDown = false
    await section.tap('Try again')
    expect(shownTeams(section)).toEqual(['osu', 'uga', 'tex'])
    expect(writes).toEqual([])
  })

  it('keeps its teams when a draft was made without them', async () => {
    // As it was stored by an app that let people edit an unread list
    const stored = [
      {subject: teamUri('cfb', 'cin'), name: 'Bearcats', note: ''},
    ]
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) =>
          key.endsWith(`${mockDid}.cfb`) ? JSON.stringify(stored) : null,
        setItem: () => {},
      },
    })
    saveElsewhere(['osu', 'uga', 'tex'])
    const section = await open()
    expect(shownTeams(section)).toEqual(['osu', 'uga', 'tex', 'cin'])
    expect(section.getByText(/^Your saved ranking has changed/)).toBeTruthy()
    await save(section)
    expect(writes).toEqual(['create ranking-cfb-cin'])
  })

  it('keeps what was added to it after a draft was begun', async () => {
    saveElsewhere(['osu', 'uga'])
    const section = await open()
    await rankBearcats(section)
    await remove(section, 'uga')
    section.unmount()

    saveElsewhere(['tex', 'osu', 'uga'])
    const again = await open()
    expect(shownTeams(again)).toEqual(['tex', 'osu', 'cin'])
    await save(again)
    expect(savedTeams()).toEqual(['tex', 'osu', 'cin'])
    expect(writes.filter(w => w.startsWith('delete'))).toEqual([
      'delete ranking-cfb-uga',
    ])
    expect(getRankingDraft(mockDid, 'cfb')).toBeNull()
  })

  it("doesn't bring back a team removed on another device, and asks before it saves", async () => {
    saveElsewhere(['osu', 'uga', 'tex'])
    const section = await open()
    await rankBearcats(section)
    saveElsewhere(['osu', 'tex'])

    await save(section)
    expect(writes).toEqual([])
    expect(section.getByText(/^Your saved ranking has changed/)).toBeTruthy()
    expect(shownTeams(section)).toEqual(['osu', 'tex', 'cin'])
    await save(section)
    expect(savedTeams()).toEqual(['osu', 'tex', 'cin'])
    expect(section.getByText('Saved.')).toBeTruthy()
  })

  it("isn't written over when it can't be read right before", async () => {
    saveElsewhere(['osu'])
    const section = await open()
    await rankBearcats(section)
    isServerDown = true
    await save(section)
    expect(writes).toEqual([])
    expect(shownTeams(section)).toEqual(['osu', 'cin'])
    isServerDown = false
    await save(section)
    expect(savedTeams()).toEqual(['osu', 'cin'])
  })
})

describe('the fan poll', () => {
  beforeEach(() => {
    fanPoll = [{rank: 1, subject: teamUri('cfb', 'm-oh'), points: 25}]
  })
  const poll = async () => {
    const section = await open()
    await section.tap('Fan poll')
    return section
  }

  it("names teams from their records when signed out, and doesn't ask the bot", async () => {
    mockIsSignedIn = false
    const section = await poll()
    expect(
      section.getByText(`Record of ${teamUri('cfb', 'm-oh')}`),
    ).toBeTruthy()
    expect(mockAskBot).not.toHaveBeenCalled()
  })

  it('asks the bot when signed in', async () => {
    expect((await poll()).getByText('Team m-oh')).toBeTruthy()
  })
})
