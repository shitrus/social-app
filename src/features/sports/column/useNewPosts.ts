import {useCallback, useRef, useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'

import {type FeedDescriptor, RQKEY} from '#/state/queries/post-feed'
import {truncateAndInvalidate} from '#/state/queries/util'
import {type ListMethods} from '#/view/com/util/List'

/**
 * What the column does with new posts: at the top it adds them, further down it offers them.
 * `feedProps` is for the PostFeed, which only asks for new posts if somebody wants to know.
 */
export function useNewPosts(
  feed: FeedDescriptor,
  scrollElRef: React.RefObject<ListMethods | null>,
) {
  const queryClient = useQueryClient()
  const isScrolledDown = useRef(false)
  const [hasNew, setHasNew] = useState(false)

  const loadNew = useCallback(() => {
    scrollElRef.current?.scrollToOffset({animated: false, offset: 0})
    setHasNew(false)
    void truncateAndInvalidate(queryClient, RQKEY(feed))
  }, [queryClient, feed, scrollElRef])

  const onHasNew = (found: boolean) => {
    if (!found) return
    if (isScrolledDown.current) setHasNew(true)
    else loadNew()
  }
  const onScrolledDownChange = (down: boolean) => {
    isScrolledDown.current = down
    if (!down && hasNew) loadNew()
  }

  return {
    hasNew,
    loadNew,
    feedProps: {disablePoll: hasNew, onHasNew, onScrolledDownChange},
  }
}
