import {type ReactNode} from 'react'
import type * as ReactNative from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render} from '@testing-library/react-native'

import {type PanelGame} from '../api'
import {FanBlock} from '../FanBlock'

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
jest.mock('../Rankings', () => ({
  teamUri: (league: string, team: string) =>
    `at://bot/team/${league}-${team.toLowerCase()}`,
}))
jest.mock('#/lexicons', () => ({
  com: {atproto: {repo: {putRecord: 'put', deleteRecord: 'delete'}}},
}))

const ANN = 'did:plc:ann'
const CHECKIN = 'com.professorbutts.sports.checkin'
const RATING = 'com.professorbutts.sports.rating'

type Rec = Record<string, unknown>
/** The account's records, by collection/rkey. */
let repo: Record<string, Rec> = {}
let isServerDown = false
/** What was saved because somebody pressed Save. */
let writes: Rec[] = []

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {status})
const mockClient = {
  agent: {
    fetchHandler: (path: string) => {
      if (isServerDown) return Promise.resolve(json({}, 500))
      const q = new URL(path, 'https://pds.test').searchParams
      const value = repo[`${q.get('collection')}/${q.get('rkey')}`]
      return Promise.resolve(value ? json({value}) : json({}, 400))
    },
  },
  call: (
    action: string,
    input: {collection: string; rkey: string; record: Rec},
  ) => {
    if (action !== 'put') throw new Error('Nobody asked for this')
    if (isServerDown) return Promise.reject(new TypeError('Failed to fetch'))
    writes.push(input.record)
    repo[`${input.collection}/${input.rkey}`] = input.record
    return Promise.resolve({
      uri: `at://${ANN}/${input.collection}/${input.rkey}`,
    })
  },
}
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: {did: 'did:plc:ann'}}),
  usePdsClient: () => mockClient,
}))

const game = (rkey: string, status: string): PanelGame => ({
  kind: 'game',
  rkey,
  league: 'nba',
  leagueLabel: 'NBA',
  gameId: rkey,
  status,
  startsAt: '2026-12-24T03:00:00.000Z',
  line: '',
  title: '',
  away: {name: 'Nuggets', abbreviation: 'DEN', score: 1},
  home: {name: 'Suns', abbreviation: 'PHX', score: 2},
})

jest.setTimeout(120_000)
i18n.loadAndActivate({locale: 'en', messages: {}})

const settle = () => act(() => jest.advanceTimersByTimeAsync(2_000))
const clients: QueryClient[] = []
/** Opens a game's block, as after a reload: only what the browser stored is known. */
async function open(g: PanelGame) {
  const client = new QueryClient()
  clients.push(client)
  const block = render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <FanBlock game={g} live={false} />
      </QueryClientProvider>
    </I18nProvider>,
  )
  await settle()
  return {
    ...block,
    press: async (label: string) => {
      fireEvent.press(block.getByLabelText(label))
      await settle()
    },
  }
}

beforeEach(() => {
  jest.useFakeTimers()
  repo = {}
  writes = []
  isServerDown = false
  jest.spyOn(globalThis, 'fetch').mockImplementation(() =>
    Promise.resolve(
      json({
        event: null,
        checkins: {watching: 3, atVenue: 0, rootingFor: []},
        ratings: null,
        sidelineWatching: 0,
      }),
    ),
  )
})
afterEach(() => {
  clients.splice(0).forEach(c => c.clear())
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('a check-in', () => {
  it('starts with what was saved here', async () => {
    const first = await open(game('g1', 'live'))
    await first.press("I'm watching")
    await first.press('DEN')
    await first.press('Bar')
    await first.press('Save check-in')
    first.unmount()

    // From the browser, so not even the account is needed
    isServerDown = true
    const again = await open(game('g1', 'live'))
    isServerDown = false
    await again.press('Update check-in')
    await again.press('Save check-in')
    expect(writes).toHaveLength(2)
    expect(writes[1]).toMatchObject({
      rootingFor: 'at://bot/team/nba-den',
      where: 'bar',
    })
  })

  it("starts with the account's own on a new device", async () => {
    repo[`${CHECKIN}/g2`] = {
      rootingFor: 'at://bot/team/nba-phx',
      where: 'venue',
    }
    const block = await open(game('g2', 'live'))
    await block.press('Update check-in')
    await block.press('Save check-in')
    expect(writes).toMatchObject([
      {rootingFor: 'at://bot/team/nba-phx', where: 'venue'},
    ])
  })

  it("can't replace one that couldn't be read", async () => {
    isServerDown = true
    const block = await open(game('g3', 'live'))
    await settle()
    expect(block.queryByLabelText("I'm watching")).toBeNull()
    expect(
      block.getByText("What you saved before couldn't be loaded."),
    ).toBeTruthy()
    isServerDown = false
    await block.press('Try again')
    expect(block.getByLabelText("I'm watching")).toBeTruthy()
  })

  it('says in a sentence what went wrong', async () => {
    const block = await open(game('g4', 'live'))
    await block.press("I'm watching")
    isServerDown = true
    await block.press('Save check-in')
    expect(block.queryByText('Failed to fetch')).toBeNull()
    expect(block.getByText(/^Unable to connect\./)).toBeTruthy()
  })

  it('is not offered for a game that is over', async () => {
    const block = await open(game('g5', 'final'))
    expect(block.queryByLabelText("I'm watching")).toBeNull()
    expect(block.getByText('3 watched')).toBeTruthy()
  })
})

it('a rating starts with its stars, review and spoiler mark', async () => {
  const saved = {stars: 7, review: 'Wow', watched: 'replay', spoilers: true}
  repo[`${RATING}/g6`] = saved
  const block = await open(game('g6', 'final'))
  await block.press('Update your rating')
  await block.press('Save rating')
  expect(writes).toMatchObject([saved])
})
