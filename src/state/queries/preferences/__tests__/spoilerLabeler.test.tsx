import {type ReactNode} from 'react'
import {QueryClient, QueryClientProvider, useQuery} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {RQKEY_ROOT} from '#/state/queries/post-feed'
import {usePreferencesQuery} from '#/state/queries/preferences'
import {postThreadQueryKeyRoot} from '#/state/queries/usePostThread/types'
import {POST_KEYS} from '#/features/sports/postKeys'

const LABELER = 'did:plc:fmnlag6dlehqu4734z3npiuv'

/** The labelers the account has, and those this device knows of. */
let labelers: string[] = []
let mockKnown: string[] | undefined

jest.mock('#/state/queries/post-feed', () => ({RQKEY_ROOT: 'post-feed'}))
jest.mock('#/state/session', () => {
  const client = {did: 'did:plc:ann', call: () => mockPreferences()}
  return {
    usePdsClient: () => client,
    useAppviewClient: () => client,
    useChatClient: () => client,
  }
})
jest.mock('#/state/session/moderation', () => ({
  applyLabelersToClient: () => {
    mockIsApplied = true
  },
  readLabelers: () => mockKnown,
  saveLabelers: (_: string, dids: string[]) => {
    mockKnown = dids
  },
}))
jest.mock('#/ageAssurance', () => ({
  useAgeAssurance: () => ({
    state: {access: 'full'},
    Access: {Full: 'full'},
    flags: {},
  }),
}))
jest.mock('#/ageAssurance/util', () => ({}))
jest.mock('#/analytics', () => ({}))

let mockIsApplied = false
const mockPreferences = async () => {
  await new Promise(resolve => setTimeout(resolve, 1_000))
  return {
    moderationPrefs: {labelers: labelers.map(did => ({did, labels: {}}))},
    savedFeeds: [],
    feedViewPrefs: {},
  }
}

const settle = () => act(() => jest.advanceTimersByTimeAsync(5_000))
let queryClient: QueryClient
/** A page with posts, which say whether they were asked for with the labeler. */
async function openPage(postsTake: number) {
  const requests: boolean[] = []
  mockIsApplied = !!mockKnown
  queryClient = new QueryClient()
  const page = renderHook(
    () => {
      const preferences = usePreferencesQuery()
      const posts = useQuery({
        queryKey: ['post-feed', 'following'],
        queryFn: async () => {
          const isLabeled = mockIsApplied
          requests.push(isLabeled)
          await new Promise(resolve => setTimeout(resolve, postsTake))
          return isLabeled
        },
        staleTime: Infinity,
      })
      return {preferences, posts}
    },
    {
      wrapper: ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  )
  await settle()
  return {requests, page}
}

beforeEach(() => {
  jest.useFakeTimers()
  labelers = [LABELER]
  mockKnown = undefined
})
afterEach(() => {
  queryClient.clear()
  jest.useRealTimers()
})

it.each([
  ['were here before', 10],
  ['were still on their way', 3_000],
])(
  'asks for posts again, once, that %s without the labeler',
  async (_, postsTake) => {
    const {requests, page} = await openPage(postsTake)
    expect(requests).toEqual([false, true])
    expect(page.result.current.posts.data).toBe(true)
    void page.result.current.preferences.refetch()
    await settle()
    expect(requests).toHaveLength(2)
  },
)

it("doesn't on a device that knows the labeler, or for an account without it", async () => {
  mockKnown = [LABELER]
  expect((await openPage(10)).requests).toEqual([true])
  queryClient.clear()
  mockKnown = undefined
  labelers = ['did:plc:other']
  expect((await openPage(10)).requests).toEqual([false])
})

it('knows the keys of all posts', () => {
  expect(POST_KEYS).toEqual(
    expect.arrayContaining([RQKEY_ROOT, postThreadQueryKeyRoot]),
  )
})
