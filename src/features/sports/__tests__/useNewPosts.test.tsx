import {type PropsWithChildren} from 'react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {useNewPosts} from '../column/useNewPosts'

jest.mock('#/state/queries/post-feed', () => ({
  RQKEY: (feed: string) => ['post-feed', feed, {}],
}))

const FEED = 'feedgen|at://did:plc:bot/app.bsky.feed.generator/live'

function open() {
  const queryClient = new QueryClient()
  const loads = jest.spyOn(queryClient, 'invalidateQueries')
  const scrollToOffset = jest.fn()
  const list = {current: {scrollToOffset}} as unknown as Parameters<
    typeof useNewPosts
  >[1]
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const {result} = renderHook(() => useNewPosts(FEED, list), {wrapper})
  return {
    state: () => result.current,
    find: () => act(() => result.current.feedProps.onHasNew(true)),
    scroll: (down: boolean) =>
      act(() => result.current.feedProps.onScrolledDownChange(down)),
    press: () => act(() => result.current.loadNew()),
    loads,
    scrollToOffset,
  }
}

describe("the column's new posts", () => {
  it('are added when it stands at the top', () => {
    const column = open()
    column.find()
    expect(column.loads).toHaveBeenCalledWith({
      queryKey: ['post-feed', FEED, {}],
    })
    expect(column.state().hasNew).toBe(false)
  })

  it('are offered further down, and come with a press', () => {
    const column = open()
    column.scroll(true)
    column.find()
    expect(column.loads).not.toHaveBeenCalled()
    expect(column.state().hasNew).toBe(true)
    expect(column.state().feedProps.disablePoll).toBe(true)
    column.press()
    expect(column.loads).toHaveBeenCalledTimes(1)
    expect(column.scrollToOffset).toHaveBeenCalled()
    expect(column.state().hasNew).toBe(false)
  })

  it('come by themselves once somebody scrolls back up', () => {
    const column = open()
    column.scroll(true)
    column.find()
    column.scroll(false)
    expect(column.loads).toHaveBeenCalledTimes(1)
    expect(column.state().hasNew).toBe(false)
  })
})
