import {type PropsWithChildren} from 'react'
import {afterEach, beforeEach, expect, it, jest} from '@jest/globals'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {usePanelGame} from '../api'

let mockStatus: string

jest.mock('#/state/session', () => ({
  useSession: () => ({}),
  usePdsClient: () => undefined,
}))
jest.mock('#/lib/scorecard', () => ({
  scorecardCall: () =>
    Promise.resolve({
      record: {
        sport: 'football',
        league: 'NFL',
        status: mockStatus,
        startsAt: '2026-12-14T01:20:00.000Z',
        updatedAt: '2026-12-14T02:00:00.000Z',
        home: {name: 'Packers', score: 37},
        away: {name: 'Bills', score: 40},
      },
    }),
}))

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

it('reads the opened game until it says itself that it is over', async () => {
  const client = new QueryClient()
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  mockStatus = 'live'
  const {result, rerender} = renderHook(
    ({live}: {live: boolean}) => usePanelGame('nfl-401873122', live),
    {wrapper, initialProps: {live: true}},
  )
  await advance(10)
  expect(result.current.data?.record.status).toBe('live')
  // the list has the final first
  rerender({live: false})
  mockStatus = 'final'
  await advance(60_000)
  expect(result.current.data?.record.status).toBe('final')
  client.clear()
})
