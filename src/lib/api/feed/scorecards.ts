import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'

import {serviceError} from '#/lib/scorecard'
import {app} from '#/lexicons'
import {type FeedAPI, type FeedAPIResponse} from './types'

/**
 * Sports fork (Cyrus 2026-12-01): one person's scorecard posts, newest first. The list comes from the
 * sports indexer on this site (/sports-index), the posts themselves from the appview.
 */
export class ScorecardsFeedAPI implements FeedAPI {
  client: Client
  actor: string
  peek: app.bsky.feed.defs.FeedViewPost | null = null

  constructor({
    client,
    feedParams,
  }: {
    client: Client
    feedParams: {actor: string}
  }) {
    this.client = client
    this.actor = feedParams.actor
  }

  peekLatest(): Promise<app.bsky.feed.defs.FeedViewPost> {
    return this.peek
      ? Promise.resolve(this.peek)
      : Promise.reject(new Error('Has not fetched yet'))
  }

  async fetch({
    cursor,
    limit,
  }: {
    cursor: string | undefined
    limit: number
  }): Promise<FeedAPIResponse> {
    if (typeof location === 'undefined' || !location.origin) return {feed: []}
    const q = new URLSearchParams({
      actor: this.actor,
      limit: String(Math.min(limit || 25, 25)),
    })
    if (cursor) q.set('cursor', cursor)
    const res = await fetch(
      `${location.origin}/sports-index/xrpc/com.professorbutts.sports.getActorScorecards?${q}`,
    )
    if (!res.ok) throw serviceError(res.status)
    const page = (await res.json()) as {posts?: string[]; cursor?: string}
    const uris = (page.posts ?? []) as AtUriString[]
    if (!uris.length) return {feed: []}
    const data = await this.client.call(app.bsky.feed.getPosts, {uris})
    const byUri = new Map(data.posts.map(p => [p.uri as string, p]))
    const feed = uris
      .map(u => byUri.get(u))
      .filter((p): p is app.bsky.feed.defs.PostView => !!p)
      .map(post => ({post}))
    if (!cursor && feed[0]) this.peek = feed[0]
    return {cursor: page.cursor, feed}
  }
}
