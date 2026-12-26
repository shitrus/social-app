import {type QueryClient} from '@tanstack/react-query'

/**
 * The query keys of everything that shows posts and can have spoiler covers.
 * Written out, because the preferences query needs them too and the files
 * they are from import that one.
 */
export const POST_KEYS = [
  'post-feed',
  'post-thread-v2',
  'search-posts',
  'post-quotes',
  'bookmarks',
  'grouped-notifications',
  'post',
  'post-versions',
]

/**
 * Asks for all posts on the page again. One that is still on its way is
 * stopped first: it was sent without our labeler, and would count as new.
 */
export function reloadPosts(queryClient: QueryClient) {
  for (const key of POST_KEYS) {
    void queryClient
      .cancelQueries({queryKey: [key]})
      .then(() => queryClient.invalidateQueries({queryKey: [key]}))
  }
}
