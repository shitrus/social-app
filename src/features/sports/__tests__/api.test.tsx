import {type PropsWithChildren} from 'react'
import {afterEach, beforeEach, expect, it, jest} from '@jest/globals'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {usePanelGame} from '../api'

let mockStatus: string
let mockDid: string | undefined
const mockAsk = jest.fn()

jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: mockDid ? {did: mockDid} : undefined}),
  usePdsClient: () => ({}),
}))
jest.mock('#/lib/scorecard', () => ({
  scorecardCall: () => {
    mockAsk()
    return Promise.resolve({
      record: {
        sport: 'football',
        league: 'NFL',
        status: mockStatus,
        startsAt: '2026-12-14T01:20:00.000Z',
        updatedAt: '2026-12-14T02:00:00.000Z',
        home: {name: 'Packers', score: 37},
        away: {name: 'Bills', score: 40},
      },
    })
  },
}))

beforeEach(() => {
  jest.useFakeTimers()
  mockAsk.mockClear()
})

afterEach(() => {
  jest.useRealTimers()
})

function open() {
  const client = new QueryClient()
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  const hook = renderHook(
    ({live}: {live: boolean}) => usePanelGame('nfl-401873122', live),
    {wrapper, initialProps: {live: true}},
  )
  return {...hook, client, advance}
}

it('reads the opened game until it says itself that it is over', async () => {
  mockDid = 'did:plc:ann'
  mockStatus = 'live'
  const {result, rerender, client, advance} = open()
  await advance(10)
  expect(result.current.data?.record.status).toBe('live')
  // the list has the final first
  rerender({live: false})
  mockStatus = 'final'
  await advance(60_000)
  expect(result.current.data?.record.status).toBe('final')
  mockAsk.mockClear()
  await advance(5 * 60_000)
  expect(mockAsk).not.toHaveBeenCalled()
  client.clear()
})

it('never asks the bot for an opened game signed out', async () => {
  mockDid = undefined
  mockStatus = 'live'
  const {client, advance} = open()
  await advance(5 * 60_000)
  expect(mockAsk).not.toHaveBeenCalled()
  client.clear()
})
