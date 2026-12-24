import {type ScorecardAttachment} from '#/lib/scorecard'
import {
  composerReducer,
  type ComposerState,
  createComposerState,
  type PostAction,
} from '#/view/com/composer/state/composer'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {composerStateToDraft, draftToComposerPosts} from './api'

jest.unmock('multiformats/cid')
jest.mock('#/lib/api/resolve', () => ({}))
jest.mock('#/lib/deviceName', () => ({getDeviceName: () => 'Web'}))
jest.mock('#/lib/media/manip', () => ({}))
jest.mock('#/state/gallery', () => ({}))
jest.mock('#/state/queries/postgate/util', () => ({
  createPostgateRecord: () => ({}),
}))
jest.mock('#/state/queries/threadgate', () => ({
  threadgateRecordToAllowUISetting: () => [],
}))
jest.mock('#/state/queries/threadgate/util', () => ({
  threadgateAllowUISettingToAllowRecordValue: () => undefined,
}))
jest.mock('#/analytics/identifiers', () => ({getDeviceId: () => 'device'}))
jest.mock('./logger', () => ({logger: {debug: jest.fn()}}))
jest.mock('./storage', () => ({}))

const CARD_LINK =
  'https://scores.professorbutts.com/g/did%3Aplc%3Akh6nd4blegayjjicfmda2ra6/f1-2026-drivers/s/eyJ0IjoxfQ.abc_-1?hl=Charles%20Leclerc'
const scorecard = {
  external: {uri: CARD_LINK, title: 'Leclerc 3rd', description: ''},
  imageUrl: '/scorecard-api/image/x.png',
  scoreboard: {},
} as ScorecardAttachment

/** What the server gets for a composer after these actions on its post. */
async function save(...actions: PostAction[]) {
  const empty = createComposerState({
    initText: undefined,
    initMention: undefined,
    initImageUris: undefined,
    initQuoteUri: undefined,
    initInteractionSettings: undefined,
  })
  const state = actions.reduce<ComposerState>(
    (s, postAction) =>
      composerReducer(s, {
        type: 'update_post',
        postId: s.thread.posts[0].id,
        postAction,
      }),
    empty,
  )
  const {draft} = await composerStateToDraft({} as never, state)
  // As it goes over the wire
  return JSON.parse(JSON.stringify(draft)) as app.bsky.draft.defs.Draft
}

describe('a draft with a scorecard', () => {
  it('is saved like a post with a link card, with nothing old clients do not know', async () => {
    const draft = await save({type: 'embed_add_scorecard', scorecard})

    expect(draft.posts).toEqual([
      {
        $type: 'app.bsky.draft.defs#draftPost',
        text: '',
        embedExternals: [
          {
            $type: 'app.bsky.draft.defs#draftEmbedExternal',
            uri: CARD_LINK,
          },
        ],
      },
    ])
    expect(bsky.matches(app.bsky.draft.defs.draft, draft)).toBe(true)
    expect(draft).toEqual(await save({type: 'embed_add_uri', uri: CARD_LINK}))
  })

  it('keeps its labels', async () => {
    const draft = await save(
      {type: 'embed_add_scorecard', scorecard},
      {type: 'update_labels', labels: ['graphic-media']},
    )
    const {posts} = await draftToComposerPosts(draft, new Map())

    expect(posts[0].labels).toEqual(['graphic-media'])
    expect(posts[0].embed.link).toEqual({type: 'link', uri: CARD_LINK})
  })
})
