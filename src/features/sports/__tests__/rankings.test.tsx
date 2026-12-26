import {type ReactNode} from 'react'
import type * as ReactNative from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render} from '@testing-library/react-native'

import {itemRkey, parseTeamUri, RankingsSection, teamUri} from '../Rankings'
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

let mockDid = 'did:plc:ann'
const mockSave = jest.fn(() => Promise.resolve({}))
const mockClient = {call: mockSave}
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: {did: mockDid}}),
  usePdsClient: () => mockClient,
}))

/** What the index has of the account. */
let lists: unknown[] = []
const json = (body: unknown) => new Response(JSON.stringify(body))
function answer(input: RequestInfo | URL) {
  const url = input as string
  if (url.includes('getLists')) return json({lists})
  if (url.includes('getFanPoll')) return json({ballots: 0, ranking: []})
  throw new Error(`Unexpected request: ${url}`)
}
jest.mock('#/lib/scorecard', () => ({
  ...jest.requireActual<object>('#/lib/scorecard'),
  scorecardCall: () => Promise.resolve({team: {name: 'Bearcats'}}),
  searchScorecards: () =>
    Promise.resolve({
      games: [
        {
          kind: 'game',
          league: 'cfb',
          away: {name: 'Bearcats', abbreviation: 'CIN'},
          home: {name: 'Bears', abbreviation: 'BAY'},
        },
      ],
    }),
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
async function rankBearcats(section: Section) {
  const field = section.getByLabelText('Add a team to your ranking')
  fireEvent.changeText(field, 'bearcats')
  fireEvent(field, 'submitEditing')
  await settle()
  fireEvent.press(section.getByLabelText('Rank Bearcats'))
  await settle()
}
const isRanked = (section: Section) =>
  !!section.queryByLabelText('Remove from ranking')

beforeEach(() => {
  jest.useFakeTimers()
  lists = []
  mockSave.mockClear()
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(input => Promise.resolve(answer(input)))
})
afterEach(() => {
  clients.splice(0).forEach(c => c.clear())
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
  expect(mockSave).not.toHaveBeenCalled()

  const [{subject}] = getRankingDraft(mockDid, 'cfb')!
  lists = [
    {
      uri: `at://${mockDid}/com.professorbutts.sports.list/ranking-cfb`,
      purpose: 'com.professorbutts.sports.list#ranking',
      league: 'cfb',
      items: [{subject, position: 1, note: null}],
    },
  ]
  fireEvent.press(again.getByLabelText('Save ranking'))
  await settle()
  expect(mockSave).toHaveBeenCalledTimes(1)
  expect(isRanked(again)).toBe(true)
  expect(getRankingDraft(mockDid, 'cfb')).toBeNull()
})

it('lets go of a draft that is discarded, and says why a long note keeps it from being saved', async () => {
  lists = []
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
  it('keeps the record keys of rankings that were already saved', () => {
    expect(itemRkey('cfb', teamUri('cfb', 'M-OH'))).toBe('ranking-cfb-x')
    expect(itemRkey('cfb', teamUri('cfb', 'CIN'))).toBe('ranking-cfb-cin')
  })
})
