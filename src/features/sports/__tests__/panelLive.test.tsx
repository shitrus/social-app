import {type PropsWithChildren} from 'react'
import {i18n} from '@lingui/core'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {usePanelLive} from '../api'

const SNAPSHOT = 'https://scores.professorbutts.com/panel/live.json'
const BOT = '/scorecard-api/panel/live'
const NOW = Date.parse('2026-12-24T10:00:00.000Z')

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

i18n.loadAndActivate({locale: 'en', messages: {}})

let mockDid: string | undefined
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: mockDid ? {did: mockDid} : undefined}),
  usePdsClient: () => ({}),
}))

/** Minutes since the bot wrote the snapshot. */
let age = 0
let bot: 'answers' | 'refuses' | 'is down' = 'answers'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

function answer(input: RequestInfo | URL) {
  if (input === SNAPSHOT) {
    const snapshotAt = new Date(NOW - age * 60e3).toISOString()
    return Promise.resolve(json({feedAt: 'snapshot', snapshotAt}))
  }
  if (input !== BOT) throw new Error('Unexpected request')
  if (bot === 'is down') return Promise.reject(new TypeError('offline'))
  return Promise.resolve(
    bot === 'answers'
      ? json({feedAt: 'bot'})
      : json({error: 'sign in to use scorecards'}, 401),
  )
}

/** Opens the panel and gives whose scores it shows, and whether the bot was asked. */
async function open() {
  const queryClient = new QueryClient({
    defaultOptions: {queries: {retry: false}},
  })
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const {result} = renderHook(() => usePanelLive(), {wrapper})
  await act(() => jest.advanceTimersByTimeAsync(1_000))
  const {data, error} = result.current
  return {
    shows: data?.feedAt ?? error?.message,
    askedBot: jest.mocked(fetch).mock.calls.some(([input]) => input === BOT),
  }
}

beforeEach(() => {
  jest.useFakeTimers({now: NOW})
  jest.spyOn(globalThis, 'fetch').mockImplementation(answer)
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('live scores, signed out', () => {
  beforeEach(() => {
    mockDid = undefined
    bot = 'refuses'
  })

  it.each([5, 12, 74])(
    'shows a snapshot that is %i minutes old, without asking the bot',
    async minutes => {
      age = minutes
      expect(await open()).toEqual({shows: 'snapshot', askedBot: false})
    },
  )

  it('asks the bot when the snapshot is 80 minutes old', async () => {
    age = 80
    expect(await open()).toEqual({
      shows: 'Sign in to use this.',
      askedBot: true,
    })
  })
})

describe('live scores, signed in', () => {
  beforeEach(() => {
    mockDid = 'did:plc:ann'
  })

  it('shows a fresh snapshot without asking the bot', async () => {
    age = 5
    bot = 'answers'
    expect(await open()).toEqual({shows: 'snapshot', askedBot: false})
  })

  it.each([12, 80])(
    'asks the bot first when the snapshot is %i minutes old',
    async minutes => {
      age = minutes
      bot = 'answers'
      expect(await open()).toEqual({shows: 'bot', askedBot: true})
    },
  )

  it.each(['refuses', 'is down'] as const)(
    'falls back to the old snapshot when the bot %s',
    async state => {
      age = 74
      bot = state
      expect(await open()).toEqual({shows: 'snapshot', askedBot: true})
      expect(jest.mocked(fetch)).toHaveBeenCalledTimes(2)
    },
  )

  it('has nothing to show when the bot is down and the snapshot too old', async () => {
    age = 80
    bot = 'is down'
    expect(await open()).toEqual({shows: 'offline', askedBot: true})
  })
})
