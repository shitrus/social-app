import {
  interpretLabelValueDefinitions,
  moderatePost,
} from '@bsky/sdk/moderation'

import {contentViewWithSpoilerCover, getSpoilerCover} from '../spoilerCover'
import {SPOILER_LABELER_DID as OURS} from '../spoilerLabels'

const OTHER = 'did:plc:otherlabeler'
const AUTHOR = 'did:plc:fan'

/** As both labelers define it: covers in lists, tags an opened post. */
const labelDefs = (did: string, val: string) =>
  interpretLabelValueDefinitions({
    creator: {did},
    policies: {
      labelValues: [val],
      labelValueDefinitions: [
        {
          identifier: val,
          blurs: 'content',
          severity: 'inform',
          defaultSetting: 'warn',
          adultOnly: false,
          locales: [{lang: 'en', name: val, description: val}],
        },
      ],
    },
  } as unknown as Parameters<typeof interpretLabelValueDefinitions>[0])

function decide(
  labels: {src: string; val: string}[],
  {setting = 'warn', muted = false} = {},
) {
  const uri = `at://${AUTHOR}/app.bsky.feed.post/1`
  const post = {
    uri,
    cid: 'c',
    author: {did: AUTHOR, handle: 'fan.test', viewer: {muted}},
    record: {$type: 'app.bsky.feed.post', text: 'Final: 20-45'},
    labels: labels.map(l => ({...l, uri, cts: '2026-12-24T00:00:00Z'})),
    indexedAt: '2026-12-24T00:00:00Z',
  } as unknown as Parameters<typeof moderatePost>[0]
  return moderatePost(post, {
    userDid: 'did:plc:ann',
    prefs: {
      adultContentEnabled: false,
      labels: {},
      labelers: [
        {did: OURS, labels: {'score-spoiler': setting}},
        {did: OTHER, labels: {}},
      ],
      mutedWords: [],
      hiddenPosts: [],
    },
    labelDefs: {
      [OURS]: labelDefs(OURS, 'score-spoiler'),
      [OTHER]: labelDefs(OTHER, 'spoiler'),
    },
  } as unknown as Parameters<typeof moderatePost>[1])
}
const ours = {src: OURS, val: 'score-spoiler'}
const theirs = {src: OTHER, val: 'spoiler'}

describe('the spoiler cover where posts have the rule for opened ones', () => {
  it('covers a post with our label, without the tag', () => {
    const before = decide([ours]).ui('contentView')
    expect([before.blur, before.inform]).toEqual([false, true])
    const ui = contentViewWithSpoilerCover(decide([ours]))
    expect([ui.blur, ui.inform]).toEqual([true, false])
  })

  it("leaves another labeler's label as it is", () => {
    const decision = decide([theirs])
    expect(contentViewWithSpoilerCover(decision)).toEqual(
      decision.ui('contentView'),
    )
    expect(getSpoilerCover(decision)).toBeUndefined()
  })

  it('covers for ours alone when a post has both', () => {
    const ui = contentViewWithSpoilerCover(decide([theirs, ours]))
    expect(ui.blurs).toHaveLength(1)
    expect(ui.blurs[0]).toMatchObject({label: ours})
    expect(ui.informs).toHaveLength(1)
    expect(ui.informs[0]).toMatchObject({label: theirs})
  })

  it('covers nothing when the label is switched off', () => {
    const decision = decide([ours], {setting: 'ignore'})
    expect(contentViewWithSpoilerCover(decision).blur).toBe(false)
    expect(getSpoilerCover(decision)).toBeUndefined()
  })

  it('keeps only our cover on replies somebody asked to see', () => {
    expect(getSpoilerCover(decide([], {muted: true}))).toBeUndefined()
    const cover = getSpoilerCover(decide([ours], {muted: true}))
    expect(cover?.blurs.map(c => c.type)).toEqual(['label'])
    expect(cover?.filter).toBe(false)
  })
})
