import {type PropsWithChildren} from 'react'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {type LiveEntry} from './live'
import {type Game} from './types'
import {useScoreRecordQuery} from './useScoreRecordQuery'

const BOT = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const RKEY = 'nfl-401772977'
const GAME_URI = `at://${BOT}/com.professorbutts.sports.game/${RKEY}`
const PDS = 'https://pds.example.com'
const GET_RECORD = `${PDS}/xrpc/com.atproto.repo.getRecord?`
const LIVE = 'https://scores.professorbutts.com/live/'

/** The record as of the last milestone write. */
const record: Game = {
  sport: 'football',
  league: 'NFL',
  startsAt: '2026-12-20T18:00:00Z',
  updatedAt: '2026-12-20T19:30:00.000Z',
  status: 'live',
  away: {name: 'Bengals', abbreviation: 'CIN', score: 17},
  home: {name: 'Steelers', abbreviation: 'PIT', score: 14},
  period: {number: 3, label: 'Q3'},
  clock: '8:10',
}

/** The card service's live state for it, a few minutes on. */
const entry: LiveEntry = {
  status: 'live',
  away: {score: 20},
  home: {score: 14},
  period: {number: 3, label: 'Q3'},
  clock: '4:32',
  updatedAt: '2026-12-20T19:32:50.000Z',
  recordAt: record.updatedAt,
  ageMs: 10_000,
}

/** What the fake network answers. */
let current: Game
let live: LiveEntry | null | 'down'
let calls: string[]

function respond(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response)
}

function renderScoreRecord(uri = GAME_URI) {
  const queryClient = new QueryClient()
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useScoreRecordQuery(uri), {wrapper})
}

/**
 * Moves the clock on, then lets the fetches it starts, react-query's
 * notifications and the renders they cause run their course. Those
 * notifications go out on a zero timeout, which fake timers hold for a
 * millisecond when it's set during a tick.
 */
async function advance(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
  for (let i = 0; i < 20; i++) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1)
    })
  }
}

const reads = (prefix: string) => calls.filter(u => u.startsWith(prefix)).length

function shown(result: {current: ReturnType<typeof useScoreRecordQuery>}) {
  const data = result.current.data
  return data?.kind === 'game' ? data.value : undefined
}

beforeAll(() => {
  notifyManager.setNotifyFunction(callback => {
    act(callback)
  })
})

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(Date.parse('2026-12-20T19:33:00.000Z'))
  current = record
  live = entry
  calls = []
  jest.spyOn(global, 'fetch').mockImplementation((input: RequestInfo | URL) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    calls.push(url)
    if (url.startsWith('https://plc.directory/')) {
      return respond(200, {
        id: url.slice('https://plc.directory/'.length),
        service: [
          {
            id: '#atproto_pds',
            type: 'AtprotoPersonalDataServer',
            serviceEndpoint: PDS,
          },
        ],
      })
    }
    if (url.startsWith(GET_RECORD)) return respond(200, {value: current})
    if (url.startsWith(LIVE)) {
      if (live === 'down') return Promise.reject(new TypeError('offline'))
      return live ? respond(200, live) : respond(404, {error: 'NotFound'})
    }
    return Promise.reject(new Error(`Unexpected fetch: ${url}`))
  })
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('useScoreRecordQuery live state', () => {
  it("lays the card service's live state over the bot's game", async () => {
    const {result} = renderScoreRecord()
    await advance()
    expect(shown(result)).toMatchObject({
      clock: '4:32',
      away: {name: 'Bengals', score: 20},
      home: {name: 'Steelers', score: 14},
    })
    expect(calls).toContain(
      `${LIVE}did%3Aplc%3Akh6nd4blegayjjicfmda2ra6/${RKEY}.json`,
    )
  })

  it('shows the record alone when there is no live entry', async () => {
    live = null
    const {result} = renderScoreRecord()
    await advance()
    expect(shown(result)?.clock).toBe('8:10')
    expect(reads(LIVE)).toBe(1)
  })

  it("leaves other accounts' games and finished games alone", async () => {
    const other = renderScoreRecord(
      `at://did:plc:someoneelse/com.professorbutts.sports.game/${RKEY}`,
    )
    await advance()
    expect(shown(other.result)?.clock).toBe('8:10')
    current = {...record, status: 'final'}
    const final = renderScoreRecord()
    await advance()
    expect(shown(final.result)?.status).toBe('final')
    expect(reads(LIVE)).toBe(0)
  })

  it('polls the live state every 15 s and the record every minute', async () => {
    renderScoreRecord()
    await advance()
    expect([reads(GET_RECORD), reads(LIVE)]).toEqual([1, 1])
    await advance(15_000)
    expect([reads(GET_RECORD), reads(LIVE)]).toEqual([1, 2])
    await advance(45_000)
    expect([reads(GET_RECORD), reads(LIVE)]).toEqual([2, 5])
  })

  it('keeps the last entry through a failed poll, and reads the record every 15 s', async () => {
    const {result} = renderScoreRecord()
    await advance()
    await advance(15_000)
    // fails at 30 s, when nothing else re-renders the hook
    live = 'down'
    await advance(15_000)
    expect(shown(result)?.clock).toBe('4:32')
    expect(reads(GET_RECORD)).toBe(1)
    await advance(15_000)
    expect(reads(GET_RECORD)).toBe(2)
  })

  it('never goes back to an older state', async () => {
    const {result} = renderScoreRecord()
    await advance()
    // the card service has nothing any more, and the record is older
    live = null
    await advance(15_000)
    expect(shown(result)).toMatchObject({clock: '4:32', away: {score: 20}})
    // then something older again
    live = {...entry, clock: '6:00', updatedAt: '2026-12-20T19:31:00.000Z'}
    current = {...record, clock: '9:59', updatedAt: '2026-12-20T19:29:00.000Z'}
    await advance(60_000)
    expect(shown(result)?.clock).toBe('4:32')
    // a newer record takes over
    current = {...record, clock: '2:00', updatedAt: '2026-12-20T19:35:00.000Z'}
    await advance(15_000)
    expect(shown(result)?.clock).toBe('2:00')
    live = null
    current = {...record, clock: '9:59'}
    await advance(15_000)
    expect(shown(result)?.clock).toBe('2:00')
  })

  it('reads the record at once when the bot has written a newer one', async () => {
    const {result} = renderScoreRecord()
    await advance()
    current = {
      ...record,
      away: {...record.away, score: 20},
      clock: '4:31',
      updatedAt: '2026-12-20T19:33:05.000Z',
    }
    live = {
      ...entry,
      clock: '4:20',
      updatedAt: '2026-12-20T19:33:12.000Z',
      recordAt: current.updatedAt,
      ageMs: 3_000,
    }
    await advance(15_000)
    expect(reads(GET_RECORD)).toBe(2)
    expect(shown(result)?.clock).toBe('4:20')
  })

  it('stops polling once the game is final', async () => {
    const {result} = renderScoreRecord()
    await advance()
    const over = '2026-12-20T19:33:10.000Z'
    live = {
      status: 'final',
      away: {score: 23},
      home: {score: 21},
      period: {number: 4, label: 'Q4'},
      updatedAt: over,
      recordAt: over,
      ageMs: 4_000,
    }
    current = {
      ...record,
      status: 'final',
      away: {...record.away, score: 23},
      home: {...record.home, score: 21},
      period: {number: 4, label: 'Q4'},
      clock: undefined,
      updatedAt: over,
    }
    await advance(15_000)
    expect(shown(result)).toMatchObject({status: 'final', updatedAt: over})
    const before = [reads(GET_RECORD), reads(LIVE)]
    expect(before).toEqual([2, 2])
    await advance(120_000)
    expect([reads(GET_RECORD), reads(LIVE)]).toEqual(before)
  })
})
