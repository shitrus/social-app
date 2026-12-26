import {type ReactNode} from 'react'
import type * as ReactNative from 'react-native'
import {
  interpretLabelValueDefinitions,
  type ModerationUI,
} from '@bsky/sdk/moderation'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render} from '@testing-library/react-native'

import {MessageInputEmbed} from '#/screens/Messages/components/MessageInputEmbed'
import {PostEditHistoryScreen} from '#/screens/Post/PostEditHistory'
import {SPOILER_LABELER_DID as LABELER} from '../spoilerLabels'

const DID = 'did:plc:abcdefghijklmnopqrstuvwx'
const URI = `at://${DID}/app.bsky.feed.post/3example`
const LABEL = 'score-spoiler'

const mockPost = {
  uri: URI,
  cid: 'bafyreif5n5m2ol4zppdwjwfcq36xsoqoxn2k2bnaineijucvhkpmh6of2q',
  author: {did: DID, handle: 'fan.test'},
  record: {
    $type: 'app.bsky.feed.post',
    createdAt: '2026-12-24T00:00:00.000Z',
    text: 'Final: 20-45',
  },
  labels: [
    {src: LABELER, uri: URI, val: LABEL, cts: '2026-12-24T00:00:00.000Z'},
  ],
  indexedAt: '2026-12-24T00:00:00.000Z',
}
const mockOpts = {
  userDid: 'did:plc:ann',
  prefs: {
    adultContentEnabled: false,
    labels: {},
    labelers: [{did: LABELER, labels: {[LABEL]: 'warn'}}],
    mutedWords: [],
    hiddenPosts: [],
  },
  labelDefs: {
    [LABELER]: interpretLabelValueDefinitions({
      creator: {did: LABELER},
      policies: {
        labelValues: [LABEL],
        labelValueDefinitions: [
          {
            identifier: LABEL,
            blurs: 'content',
            severity: 'inform',
            defaultSetting: 'warn',
            adultOnly: false,
            locales: [{lang: 'en', name: LABEL, description: LABEL}],
          },
        ],
      },
    } as unknown as Parameters<typeof interpretLabelValueDefinitions>[0]),
  },
}

jest.mock('#/state/preferences/moderation-opts', () => ({
  useModerationOpts: () => mockOpts,
}))
jest.mock('#/state/queries/post', () => ({
  usePostQuery: () => ({data: mockPost, status: 'success'}),
}))
jest.mock('#/state/queries/post-versions', () => ({
  usePostVersionsQuery: () => ({data: {versions: [mockPost]}}),
}))
jest.mock('#/state/session', () => ({useSession: () => ({})}))
jest.mock('@react-navigation/native', () => ({}))
jest.mock('#/lib/hooks/useSetPostTitle', () => ({useSetPostTitle: () => {}}))
jest.mock('#/analytics', () => ({useAnalytics: () => ({metric: () => {}})}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
jest.mock('#/view/com/util/PostMeta', () => ({PostMeta: () => null}))
jest.mock('#/view/com/util/UserAvatar', () => ({
  PreviewableUserAvatar: () => null,
}))
jest.mock('#/components/Button', () => ({Button: () => null}))
jest.mock('#/components/dms/ChatInvite', () => ({}))
jest.mock('#/components/icons/Times', () => ({}))
jest.mock('#/components/icons/Heart2', () => ({
  Heart2_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Reply', () => ({
  Reply_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Repost', () => ({
  Repost_Stroke2_Corner3_Rounded: () => null,
}))
jest.mock('#/components/Loader', () => ({}))
jest.mock('#/components/Lists', () => ({}))
jest.mock('#/components/MediaPreview', () => ({Embed: () => null}))
jest.mock('#/components/Post/Embed', () => ({
  Embed: () => null,
  PostEmbedViewContext: {},
}))
jest.mock('#/components/PostControls/util', () => ({
  useFormatPostStatCount: () => String,
}))
jest.mock('#/components/Layout', () => {
  const {View} = jest.requireActual<typeof ReactNative>('react-native')
  return {
    Screen: View,
    Content: View,
    Header: {
      Outer: View,
      BackButton: () => null,
      Content: View,
      TitleText: View,
      Slot: () => null,
    },
  }
})
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof ReactNative>('react-native').Text,
}))
jest.mock('#/components/RichText', () => {
  const {Text} = jest.requireActual<typeof ReactNative>('react-native')
  return {
    RichText: ({value}: {value: {text: string}}) => <Text>{value.text}</Text>,
  }
})
jest.mock('#/components/moderation/PostAlerts', () => ({
  PostAlerts: () => null,
}))
jest.mock('#/components/moderation/ContentHider', () => {
  const {Text} = jest.requireActual<typeof ReactNative>('react-native')
  return {
    ContentHider: (p: {modui?: ModerationUI; children: ReactNode}) =>
      p.modui?.blur ? <Text>Covered</Text> : p.children,
  }
})

i18n.loadAndActivate({locale: 'en', messages: {}})

const route = {params: {name: DID, rkey: '3example'}}
type Props = Parameters<typeof PostEditHistoryScreen>[0]

it.each([
  [
    'a post on its way into a message',
    <MessageInputEmbed
      key="message"
      embed={{type: 'post', uri: URI}}
      setEmbed={() => {}}
    />,
  ],
  [
    'the versions of an edited post',
    <PostEditHistoryScreen key="history" {...({route} as unknown as Props)} />,
  ],
])('covers the score in %s', (_, page) => {
  const {getByText, queryByText} = render(
    <I18nProvider i18n={i18n}>{page}</I18nProvider>,
  )
  expect(getByText('Covered')).toBeTruthy()
  expect(queryByText('Final: 20-45')).toBeNull()
})
