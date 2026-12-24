import {
  interpretLabelValueDefinition,
  moderatePost,
  type ModerationOpts,
} from '@bsky/sdk/moderation'
import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render, screen} from '@testing-library/react-native'

import {SPOILER_LABELER_DID} from '#/features/sports/spoilerLabels'
import {type app} from '#/lexicons'
import {ComposerReplyTo} from './ComposerReplyTo'

jest.unmock('multiformats/cid')
jest.mock('expo-image', () => ({
  Image: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="picture" />
  },
}))
jest.mock('#/view/com/util/UserAvatar', () => ({
  PreviewableUserAvatar: () => null,
}))
jest.mock('#/components/Post/Embed', () => ({QuoteEmbed: () => null}))
jest.mock('#/components/ProfileBadges', () => ({ProfileBadges: () => null}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  utils: {alpha: () => ''},
  web: () => undefined,
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
// Covers when it's told to, like the real one, with a Show button
jest.mock('#/components/moderation/ContentHider', () => {
  const {useState} = jest.requireActual<typeof import('react')>('react')
  const {Text} = require('react-native') as typeof import('react-native')
  return {
    ContentHider: ({
      modui,
      children,
    }: {
      modui?: {blurs: unknown[]}
      children: React.ReactNode
    }) => {
      const [shown, setShown] = useState(false)
      if (!modui?.blurs[0]) return children
      return (
        <>
          <Text onPress={() => setShown(true)}>Show</Text>
          {shown && children}
        </>
      )
    },
  }
})

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

const i18n = setupI18n({locale: 'en', messages: {en: {}}})

const OTHER_LABELER = 'did:plc:other'
const FINAL = 'FINAL: New Mexico 34, Liberty 20'

const card = {
  $type: 'app.bsky.embed.external#view',
  external: {
    uri: 'https://scores.professorbutts.com/g/x/cfb-1',
    title: 'LIB 20 – UNM 34 · Final',
    description: 'Scoreboard',
  },
} satisfies app.bsky.feed.defs.PostView['embed']
const picture = {
  $type: 'app.bsky.embed.images#view',
  images: [{thumb: 'https://x.test/t', fullsize: 'https://x.test/f', alt: ''}],
} satisfies app.bsky.feed.defs.PostView['embed']

/** Opens the reply window for a post, with labels as [labeler, value]. */
function reply({
  text = '',
  embed,
  labels = [],
  spoilers = 'warn',
}: {
  text?: string
  embed?: app.bsky.feed.defs.PostView['embed']
  labels?: [string, string][]
  spoilers?: 'warn' | 'ignore'
}) {
  const author = {
    did: 'did:plc:scores',
    handle: 'scores.test',
  } satisfies app.bsky.actor.defs.ProfileViewBasic
  const uri = 'at://did:plc:scores/app.bsky.feed.post/1'
  const createdAt = '2026-12-24T12:00:00.000Z'
  const post = {
    uri,
    cid: 'cid',
    author,
    record: {$type: 'app.bsky.feed.post', text, createdAt},
    embed,
    indexedAt: createdAt,
    labels: labels.map(([src, val]) => ({src, val, uri, cts: createdAt})),
  } as app.bsky.feed.defs.PostView
  // As our labeler defines its labels: they cover in lists only
  const define = (did: string, identifier: string) =>
    interpretLabelValueDefinition(
      {identifier, blurs: 'content', severity: 'inform', locales: []},
      did,
    )
  const opts: ModerationOpts = {
    userDid: 'did:plc:ann',
    prefs: {
      adultContentEnabled: true,
      labels: {porn: 'warn'},
      labelers: [
        {did: SPOILER_LABELER_DID, labels: {'score-spoiler': spoilers}},
        {did: OTHER_LABELER, labels: {}},
      ],
      mutedWords: [],
      hiddenPosts: [],
    },
    labelDefs: {
      [SPOILER_LABELER_DID]: [define(SPOILER_LABELER_DID, 'score-spoiler')],
      [OTHER_LABELER]: [define(OTHER_LABELER, 'rude')],
    },
  }
  render(
    <I18nProvider i18n={i18n}>
      <ComposerReplyTo
        replyTo={{
          uri,
          cid: 'cid',
          text,
          author,
          embed,
          moderation: moderatePost(post, opts),
        }}
      />
    </I18nProvider>,
  )
}

const SPOILER: [string, string] = [SPOILER_LABELER_DID, 'score-spoiler']

it('covers the text and picture of a post that spoiler mode covers', () => {
  reply({text: FINAL, embed: picture, labels: [SPOILER]})
  expect(screen.queryByText(FINAL)).toBeNull()
  expect(screen.queryByTestId('picture')).toBeNull()

  fireEvent.press(screen.getByText('Show'))
  expect(screen.getByText(FINAL)).toBeTruthy()
  expect(screen.getByTestId('picture')).toBeTruthy()
})

it('shows the title of a post that is only a card', () => {
  reply({embed: card})
  expect(screen.getByText(card.external.title)).toBeTruthy()
})

it('covers that title too', () => {
  reply({embed: card, labels: [SPOILER]})
  expect(screen.queryByText(card.external.title)).toBeNull()

  fireEvent.press(screen.getByText('Show'))
  expect(screen.getByText(card.external.title)).toBeTruthy()
})

it('shows only the text of a post with text and a card', () => {
  reply({text: 'What a finish', embed: card})
  expect(screen.getByText('What a finish')).toBeTruthy()
  expect(screen.queryByText(card.external.title)).toBeNull()
})

it.each([
  ['spoiler mode is off for the post', {labels: [SPOILER], spoilers: 'ignore'}],
  ['the label is from another labeler', {labels: [[OTHER_LABELER, 'rude']]}],
  ['nothing labels the post', {}],
] as [string, Partial<Parameters<typeof reply>[0]>][])(
  'covers nothing when %s',
  (_, post) => {
    reply({text: FINAL, embed: picture, ...post})
    expect(screen.queryByText('Show')).toBeNull()
    expect(screen.getByText(FINAL)).toBeTruthy()
    expect(screen.getByTestId('picture')).toBeTruthy()
  },
)

it('treats a content warning as before: no picture, and the text stays', () => {
  reply({text: 'Hi', embed: picture, labels: [['did:plc:scores', 'porn']]})
  expect(screen.getByText('Hi')).toBeTruthy()
  expect(screen.queryByTestId('picture')).toBeNull()
  expect(screen.queryByText('Show')).toBeNull()
})
