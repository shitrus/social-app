import {RichText} from '@bsky/sdk/richtext'
import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen} from '@testing-library/react-native'

import {type Attachment} from '#/components/Post/Embed/Scoreboard/types'
import {app, com} from '#/lexicons'
import {EditPostComposer} from './EditPostComposer'

jest.unmock('multiformats/cid')
jest.mock('#/env', () => ({__esModule: true, IS_WEB: true}))
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}))
jest.mock('expo-image', () => ({}))
jest.mock('@bsky.app/bottom-sheet', () => ({
  BottomSheetPortalProvider: ({children}: {children: React.ReactNode}) =>
    children,
}))
const mockPds = jest.fn()
const mockAppview = jest.fn()
jest.mock('#/state/session', () => ({
  useAppviewClient: () => ({call: mockAppview}),
  usePdsClient: () => ({call: mockPds}),
  useSession: () => ({currentAccount: {did: 'did:plc:ann'}}),
}))
jest.mock('#/lib/api/resolveRichText', () => ({
  resolveRichText: ({text}: {text: string}) => Promise.resolve({text}),
}))
jest.mock('#/state/cache/post-shadow', () => ({updatePostShadow: () => {}}))
jest.mock('#/state/dialogs', () => ({
  useDialogStateControlContext: () => ({closeAllDialogs: () => {}}),
}))
jest.mock('#/state/preferences/languages', () => ({}))
jest.mock('#/state/queries/profile', () => ({useProfileQuery: () => ({})}))
const mockClose = jest.fn()
jest.mock('#/state/shell/composer', () => ({
  useComposerControls: () => ({closeComposer: mockClose}),
}))
jest.mock('#/view/com/composer/char-progress/CharProgress', () => ({
  CharProgress: () => null,
}))
jest.mock('#/view/com/composer/labels/LabelsBtn', () => ({
  LabelsBtn: () => null,
}))
jest.mock('#/view/com/composer/photos/ImageAltTextDialog', () => ({}))
jest.mock('#/view/com/composer/photos/OpenCameraBtn', () => ({
  OpenCameraBtn: () => null,
}))
jest.mock('#/view/com/composer/photos/SelectGifBtn', () => ({
  SelectGifBtn: () => null,
}))
jest.mock('#/view/com/composer/select-language/PostLanguageSelect', () => ({
  PostLanguageSelect: () => null,
}))
jest.mock('#/view/com/composer/SelectMediaButton', () => ({
  SelectMediaButton: () => null,
}))
const mockRichText = RichText
jest.mock('#/view/com/composer/text-input/TextInput', () => ({
  TextInput: ({setRichText}: {setRichText: (rt: RichText) => void}) => {
    const {TextInput} = require('react-native') as typeof import('react-native')
    return (
      <TextInput
        accessibilityLabel="Text"
        accessibilityHint=""
        testID="text"
        onChangeText={(text: string) => setRichText(new mockRichText({text}))}
      />
    )
  },
}))
jest.mock('#/view/com/util/UserAvatar', () => ({UserAvatar: () => null}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  tokens: {borderRadius: {}},
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
jest.mock('#/analytics', () => ({
  useAnalytics: () => ({features: {enabled: () => false}, metric: () => {}}),
}))
jest.mock('#/components/Button', () => {
  const {Pressable, Text} =
    require('react-native') as typeof import('react-native')
  return {
    Button: ({
      label,
      ...props
    }: React.ComponentProps<typeof Pressable> & {label: string}) => (
      <Pressable {...props} accessibilityLabel={label} accessibilityHint="" />
    ),
    ButtonText: Text,
  }
})
jest.mock('#/components/Dialog', () => ({}))
jest.mock('#/components/icons/Check', () => ({}))
jest.mock('#/components/icons/Plus', () => ({}))
jest.mock('#/components/MediaInsetBorder', () => ({}))
jest.mock('#/components/Prompt', () => {
  const Empty = () => null
  return {
    Basic: Empty,
    Outer: Empty,
    usePromptControl: () => ({open: () => {}}),
  }
})
jest.mock('#/components/Toast', () => ({show: () => {}}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('./EditInteractionSettingsBtn', () => ({
  EditInteractionSettingsBtn: () => null,
}))
jest.mock('./Hourglass', () => ({}))

// The feed's own embed, with stand-ins for the cards it chooses from
jest.mock('#/components/Post/Embed/Scoreboard', () => ({
  getScoreboardAttachment: jest.requireActual<
    typeof import('#/components/Post/Embed/Scoreboard/utils')
  >('#/components/Post/Embed/Scoreboard/utils').getScoreboardAttachment,
  ScoreboardEmbed: ({attachment}: {attachment: Attachment}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text testID="scoreboard">{attachment.game}</Text>
  },
}))
jest.mock('#/components/Post/Embed/ExternalEmbed', () => ({
  ExternalEmbed: ({post}: {post?: unknown}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text testID="linkCard">{post ? 'counted' : ''}</Text>
  },
}))
jest.mock('#/components/moderation/ContentHider', () => ({
  ContentHider: ({children}: {children: React.ReactNode}) => children,
}))
jest.mock('#/lib/at-card', () => ({}))
jest.mock('#/lib/routes/links', () => ({}))
jest.mock('#/state/preferences/moderation-opts', () => ({}))
jest.mock('#/view/com/util/Link', () => ({}))
jest.mock('#/view/com/util/PostMeta', () => ({}))
jest.mock('#/screens/PostThread/components/ThreadItemPostNumber', () => ({}))
jest.mock('#/components/atmosphere/AtmospherePostEmbed', () => ({}))
jest.mock('#/components/images/Gallery', () => ({}))
jest.mock('#/components/moderation/PostAlerts', () => ({}))
jest.mock(
  '#/components/moderation/ReportDialog/ReportDialogMetadataContext',
  () => ({}),
)
jest.mock('#/components/Post/Embed/AtCard', () => ({}))
jest.mock('#/components/Post/Embed/AtCard/providers', () => ({
  getAtCardProvider: () => undefined,
}))
jest.mock('#/components/Post/Embed/ChatInviteEmbed', () => ({}))
jest.mock('#/components/Post/Embed/FeedEmbed', () => ({}))
jest.mock('#/components/Post/Embed/ImageEmbed', () => ({}))
jest.mock('#/components/Post/Embed/ListEmbed', () => ({}))
jest.mock('#/components/Post/Embed/PostPlaceholder', () => ({}))
jest.mock('#/components/Post/Embed/StandardSiteEmbed', () => ({}))
jest.mock('#/components/Post/Embed/VideoEmbed', () => ({}))
jest.mock('#/components/RichText', () => ({}))
jest.mock('#/components/StarterPack/StarterPackCard', () => ({}))
jest.mock('#/components/SubtleHover', () => ({}))

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

const i18n = setupI18n({locale: 'en', messages: {en: {}}})

const GAME = 'at://did:plc:bot/com.professorbutts.sports.game/cfb-401874414'
const external = {
  uri: 'https://scores.professorbutts.com/g/x/cfb-401874414/s/a.b',
  title: 'LIB 20 – UNM 34 · Final',
  description: 'Scoreboard',
} as const
const scoreboard = {
  'com.professorbutts.sports.scoreboard': {
    $type: 'com.professorbutts.sports.scoreboard',
    game: GAME,
    snapshot: {status: 'final', homeScore: 34, awayScore: 20},
    alt: 'Scoreboard',
  },
}

/** A post by the person, seconds old, whose card is a link to a game. */
function makePost(extra: object) {
  const createdAt = new Date().toISOString()
  const record = {
    $type: 'app.bsky.feed.post',
    text: 'Watching this one',
    createdAt,
    langs: ['en'],
    embed: {$type: 'app.bsky.embed.external', external},
    ...extra,
  }
  return {
    uri: 'at://did:plc:ann/app.bsky.feed.post/3n5abc',
    cid: 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku',
    author: {did: 'did:plc:ann', handle: 'ann.test'},
    record,
    embed: {$type: 'app.bsky.embed.external#view', external},
    indexedAt: createdAt,
  } as unknown as app.bsky.feed.defs.PostView
}

function edit(post: app.bsky.feed.defs.PostView) {
  const queryClient = new QueryClient({
    defaultOptions: {mutations: {gcTime: Infinity}},
  })
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider i18n={i18n}>
        <EditPostComposer post={post} />
      </I18nProvider>
    </QueryClientProvider>,
  )
}

it('shows the scoreboard of a scorecard post, as the feed does', () => {
  edit(makePost(scoreboard))
  expect(screen.getByTestId('scoreboard')).toHaveTextContent(GAME)
  expect(screen.queryByTestId('linkCard')).toBeNull()
})

it('shows an ordinary link card as before', () => {
  edit(makePost({}))
  expect(screen.queryByTestId('scoreboard')).toBeNull()
  expect(screen.getByTestId('linkCard')).toHaveTextContent('')
})

it('saves a new text and leaves the scorecard as it was', async () => {
  const post = makePost(scoreboard)
  mockPds.mockImplementation((method: unknown) =>
    Promise.resolve(
      method === com.atproto.repo.getRecord
        ? {cid: post.cid, value: post.record}
        : {cid: 'new'},
    ),
  )
  mockAppview.mockResolvedValue({posts: [{cid: 'new'}]})
  edit(post)
  fireEvent.changeText(screen.getByTestId('text'), 'What a game')
  await act(async () => {
    fireEvent.press(screen.getByTestId('editPostSaveBtn'))
    await new Promise(done => setTimeout(done, 50))
  })

  const [method, input] = mockPds.mock.lastCall as [
    unknown,
    {record: app.bsky.feed.post.Main},
  ]
  expect(method).toBe(com.atproto.repo.putRecord)
  expect(input.record).toEqual({
    ...(post.record as object),
    text: 'What a game',
  })
  expect(mockClose).toHaveBeenCalled()
})
