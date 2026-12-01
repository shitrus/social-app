import {
  collectPostViews,
  effectiveLabels,
  mergeLabels,
  SPOILER_LABELER_DID as L,
} from '../spoilerLabels'

const post = (
  uri: string,
  extra: object = {},
): {uri: string; cid: string; labels?: unknown[]} => ({
  uri,
  cid: 'c-' + uri.slice(-1),
  author: {did: 'did:plc:x'},
  record: {text: 't'},
  ...extra,
})
const A = 'at://did:plc:a/app.bsky.feed.post/1'
const B = 'at://did:plc:b/app.bsky.feed.post/2'

describe('spoiler labels', () => {
  it('finds feed posts and quoted posts', () => {
    const quoted = {
      $type: 'app.bsky.embed.record#viewRecord',
      uri: B,
      cid: 'c-2',
      author: {},
      value: {},
    }
    const json = {feed: [{post: post(A, {embed: {record: quoted}})}]}
    expect(collectPostViews(json).map(v => v.uri)).toEqual([A, B])
  })

  it('keeps only labels in force from our labeler', () => {
    const got = effectiveLabels([
      {id: 1, src: L, uri: A, val: 'score-spoiler', cts: '1'},
      {id: 2, src: L, uri: B, val: 'score-spoiler', cts: '2'},
      {id: 3, src: L, uri: B, val: 'score-spoiler', neg: true, cts: '3'},
      {id: 4, src: 'did:plc:other', uri: A, val: 'x', cts: '4'},
    ])
    expect(got.map(l => l.uri)).toEqual([A])
  })

  it('adds labels once, and not to another version of the post', () => {
    const views = [post(A), post(B)]
    const labels = effectiveLabels([
      {id: 1, src: L, uri: A, cid: 'c-1', val: 'score-spoiler', cts: '1'},
      {id: 2, src: L, uri: B, cid: 'old', val: 'score-spoiler', cts: '2'},
    ])
    expect(mergeLabels(views, labels)).toBe(1)
    expect(mergeLabels(views, labels)).toBe(0)
    expect(views[0].labels).toHaveLength(1)
    expect(views[1].labels).toBeUndefined()
  })
})
