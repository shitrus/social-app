import {type Client} from '@atproto/lex'
import {QueryClient} from '@tanstack/react-query'

import {type ScorecardAttachment} from '#/lib/scorecard'
import {type EmbedDraft} from '#/view/com/composer/state/composer'
import {type app} from '#/lexicons'
import {post} from './index'

jest.unmock('multiformats/cid')
jest.mock('./computeCid', () => ({
  computeCid: () => Promise.resolve('cid'),
}))
jest.mock('./resolveRichText', () => ({
  resolveRichText: ({text}: {text: string}) => Promise.resolve({text}),
}))
jest.mock('./upload-blob', () => ({
  uploadBlob: () => Promise.resolve({blob: 'blob'}),
}))
jest.mock('#/lib/at-card', () => ({
  withCreator: (external: object) => external,
}))
jest.mock('#/logger', () => ({logger: {error: () => {}}}))
jest.mock('#/state/gallery', () => ({}))
jest.mock('#/state/queries/resolve-link', () => ({
  fetchResolveLinkQuery: (_: unknown, __: unknown, uri: string) =>
    Promise.resolve({type: 'external', uri, title: '', description: ''}),
}))
jest.mock('#/state/queries/threadgate', () => ({}))
jest.mock('../gif-alt-text', () => ({}))

const scorecard = {
  external: {
    uri: 'https://scores.professorbutts.com/g/x/nba-1',
    title: 'GS 109 – LAC 114 · Final',
    description: '',
  },
  imageUrl: '/scorecard-api/image/x.png',
  scoreboard: {
    $type: 'com.professorbutts.sports.scoreboard',
    game: 'at://did:plc:bot/com.professorbutts.sports.game/nba-1',
    snapshot: {status: 'final'},
    alt: 'Scoreboard',
  },
} satisfies ScorecardAttachment

/** The record that a post with an adult label and this embed is saved as. */
async function save(embed: Partial<EmbedDraft>) {
  const call = jest.fn().mockResolvedValue({})
  await post(new QueryClient(), {
    thread: {
      posts: [{richtext: {text: 'Look'}, labels: ['porn'], embed}],
      threadgate: [],
      postgate: {},
    } as unknown as Parameters<typeof post>[1]['thread'],
    includeTopics: false,
    appviewClient: {} as Client,
    chatClient: {} as Client,
    pdsClient: {assertDid: 'did:plc:ann', call} as unknown as Client,
  })
  const [, {writes}] = call.mock.calls[0] as [
    unknown,
    {writes: {value: app.bsky.feed.post.Main}[]},
  ]
  return writes[0].value
}

const ADULT = {
  $type: 'com.atproto.label.defs#selfLabels',
  values: [{val: 'porn'}],
}

beforeEach(() => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response('png', {headers: {'content-type': 'image/png'}}),
    )
})
afterEach(() => jest.restoreAllMocks())

it('posts the labels of a link card and of a scorecard', async () => {
  const link = {type: 'link', uri: 'https://example.com'} as const
  expect((await save({link})).labels).toEqual(ADULT)

  const record = await save({scorecard})
  expect(record.labels).toEqual(ADULT)
  expect(record).toMatchObject({
    embed: {external: {uri: scorecard.external.uri}},
    'com.professorbutts.sports.scoreboard': scorecard.scoreboard,
  })
})

it('posts no label that is left over from something that is gone', async () => {
  // Such as in a draft that lost its scorecard and kept the label
  expect((await save({})).labels).toBeUndefined()
})
