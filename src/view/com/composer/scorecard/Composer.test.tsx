/*
 * The whole composer with scorecards in it: what the person sees and what gets
 * posted. Only what has nothing to do with them is left out.
 */
import {RichText} from '@bsky/sdk/richtext'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen} from '@testing-library/react-native'

import * as apilib from '#/lib/api/index'
import {type ScorecardAttachment} from '#/lib/scorecard'
import {ComposePost} from '#/view/com/composer/Composer'
import {composerStateToDraft} from '#/view/com/composer/drafts/state/api'
import {type DraftSummary} from '#/view/com/composer/drafts/state/schema'
import {
  type ComposerState,
  type EmbedDraft,
} from '#/view/com/composer/state/composer'
import {getPendingCardLink} from './ScorecardLink'

jest.unmock('multiformats/cid')
jest.mock('#/env', () => ({__esModule: true, IS_WEB: true}))
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}))
jest.mock('react-native-progress', () => ({Circle: () => null}))
jest.mock('react-native-reanimated', () => {
  const {ScrollView, View} =
    require('react-native') as typeof import('react-native')
  const layout = {duration: () => layout}
  return {
    __esModule: true,
    default: {ScrollView, View},
    FadeIn: layout,
    FadeOut: layout,
    LayoutAnimationConfig: ({children}: {children: React.ReactNode}) =>
      children,
    useAnimatedRef: () => ({current: null}),
    useAnimatedScrollHandler: () => undefined,
    useAnimatedStyle: () => ({}),
    useDerivedValue: () => ({get: () => 0}),
    useSharedValue: () => ({get: () => 0, set: () => {}}),
  }
})
jest.mock('react-native-worklets', () => ({scheduleOnUI: () => {}}))
jest.mock('@bsky.app/bottom-sheet', () => ({
  BottomSheetPortalProvider: ({children}: {children: React.ReactNode}) =>
    children,
}))
jest.mock('@react-navigation/native', () => ({useNavigation: () => ({})}))
jest.mock('#/lib/api/index', () => ({post: jest.fn()}))
jest.mock('#/lib/api/resolve', () => ({}))
jest.mock('#/lib/appState', () => ({useAppState: () => 'active'}))
jest.mock('#/lib/deviceName', () => ({getDeviceName: () => 'Web'}))
jest.mock('#/lib/media/manip', () => ({}))
jest.mock('#/lib/media/video/telemetry', () => ({
  createVideoTelemetry: () => ({picked: () => {}, published: () => {}}),
}))
jest.mock('#/logger', () => ({
  logger: {debug: () => {}, error: () => {}, info: () => {}, warn: () => {}},
}))
jest.mock('#/state/dialogs', () => ({
  useDialogStateControlContext: () => ({closeAllDialogs: () => {}}),
}))
jest.mock('#/state/events', () => ({emitPostCreated: () => {}}))
jest.mock('#/state/gallery', () => ({}))
jest.mock('#/state/preferences', () => ({
  useRequireAltTextEnabled: () => false,
}))
jest.mock('#/state/preferences/languages', () => ({
  fromPostLanguages: () => 'en',
  useLanguagePrefs: () => ({primaryLanguage: 'en'}),
  useLanguagePrefsApi: () => ({savePostLanguageToHistory: () => {}}),
}))
jest.mock('#/state/queries/postgate/util', () => ({
  createPostgateRecord: () => ({}),
}))
jest.mock('#/state/queries/preferences', () => ({
  usePreferencesQuery: () => ({}),
}))
jest.mock('#/state/queries/profile', () => ({useProfileQuery: () => ({})}))
jest.mock('#/state/queries/resolve-link', () => ({
  resolveLinkQueryOptions: (_: unknown, uri: string) => ({
    queryKey: ['resolve-link', uri],
    queryFn: () => null,
  }),
}))
jest.mock('#/state/queries/threadgate', () => ({
  threadgateRecordToAllowUISetting: () => [],
}))
jest.mock('#/state/session', () => {
  const client = {}
  return {
    useAppviewClient: () => client,
    useChatClient: () => client,
    usePdsClient: () => client,
    useSession: () => ({
      currentAccount: {did: 'did:plc:ann', service: 'https://pds.test'},
    }),
  }
})
jest.mock('#/state/shell/composer', () => ({
  useComposerControls: () => ({closeComposer: () => {}}),
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  native: () => undefined,
  web: () => undefined,
  useBreakpoints: () => ({}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
jest.mock('#/analytics', () => ({
  useAnalytics: () => ({features: {enabled: () => false}, metric: () => {}}),
}))
jest.mock('#/analytics/identifiers', () => ({getDeviceId: () => 'device'}))
jest.mock('#/view/com/composer/char-progress/CharProgress', () => ({
  CharProgress: () => null,
}))
jest.mock('#/view/com/composer/ComposerReplyTo', () => ({}))
/** What the Drafts button can do, and whether the composer counts as changed. */
let mockDrafts: {
  onSelectDraft: (draft: DraftSummary) => void
  onSaveDraft: () => Promise<unknown>
  isDirty: boolean
}
jest.mock('#/view/com/composer/drafts/DraftsButton', () => ({
  DraftsButton: (props: typeof mockDrafts) => {
    mockDrafts = props
    return null
  },
}))
jest.mock('#/view/com/composer/drafts/state/logger', () => ({
  logger: {debug: () => {}},
}))
jest.mock('#/view/com/composer/drafts/state/queries', () => ({
  loadDraftMedia: () => Promise.resolve({loadedMedia: new Map()}),
  useCleanupPublishedDraftMutation: () => ({mutate: () => {}}),
  useSaveDraftMutation: () => ({mutateAsync: mockSave}),
}))
const mockSave = jest.fn<
  Promise<{draftId: string}>,
  [{composerState: ComposerState}]
>(() => Promise.resolve({draftId: 'draft'}))
jest.mock('#/view/com/composer/drafts/state/storage', () => ({
  revokeAllMediaUrls: () => {},
}))
jest.mock('#/view/com/composer/ExternalEmbed', () => ({
  ExternalEmbedLink: ({uri}: {uri: string}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text testID="linkCard">{uri}</Text>
  },
}))
jest.mock('#/view/com/composer/ExternalEmbedRemoveBtn', () => ({
  ExternalEmbedRemoveBtn: ({onRemove}: {onRemove: () => void}) => {
    const {Pressable} = require('react-native') as typeof import('react-native')
    return (
      <Pressable
        accessibilityRole="button"
        testID="remove"
        onPress={onRemove}
      />
    )
  },
}))
jest.mock('#/view/com/composer/GifAltText', () => ({}))
jest.mock('#/view/com/composer/labels/LabelsBtn', () => ({
  LabelsBtn: ({
    labels,
    onChange,
  }: {
    labels: string[]
    onChange: (labels: string[]) => void
  }) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return (
      <Text testID="labels" onPress={() => onChange(['porn'])}>
        {labels.join()}
      </Text>
    )
  },
}))
jest.mock('#/view/com/composer/photos/Gallery', () => ({}))
jest.mock('#/view/com/composer/photos/OpenCameraBtn', () => ({
  OpenCameraBtn: () => null,
}))
jest.mock('#/view/com/composer/photos/SelectGifBtn', () => ({
  SelectGifBtn: () => null,
}))
jest.mock('#/view/com/composer/scorecard/ScorecardPreview', () => ({
  ScorecardPreview: ({
    scorecard,
    onRemove,
  }: {
    scorecard: ScorecardAttachment
    onRemove: () => void
  }) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return (
      <Text testID="scoreboard" onPress={onRemove}>
        {scorecard.external.title}
      </Text>
    )
  },
}))
/** Chooses a card in the scorecard window. */
let mockChoose: (scorecard: ScorecardAttachment) => void
jest.mock('#/view/com/composer/scorecard/SelectScorecardBtn', () => ({
  SelectScorecardBtn: ({onSelect}: {onSelect: typeof mockChoose}) => {
    mockChoose = onSelect
    return null
  },
}))
jest.mock('#/view/com/composer/select-language/PostLanguageSelect', () => ({
  PostLanguageSelect: () => null,
}))
jest.mock('#/view/com/composer/select-language/SuggestedLanguage', () => ({
  SuggestedLanguage: () => null,
}))
jest.mock('#/view/com/composer/SelectMediaButton', () => ({
  SelectMediaButton: () => null,
}))
/** Finishes the upload of the post's video. */
let mockUploaded: () => void
jest.mock('#/view/com/composer/state/video', () => ({
  NO_VIDEO: {},
  createVideoState: (asset: object) => ({asset, status: 'uploading'}),
  videoReducer: (state: object) => ({...state, status: 'done'}),
  processVideo: (_: unknown, dispatch: (action: object) => void) => {
    mockUploaded = () => dispatch({})
  },
}))
jest.mock('#/view/com/composer/text-input/TextInput', () => ({
  // Pastes, for a changed text, like the real one: the text and its link
  TextInput: ({
    richtext,
    setRichText,
    onNewLink,
  }: {
    richtext: RichText
    setRichText: (rt: RichText) => void
    onNewLink: (uri: string) => void
  }) => {
    const {TextInput} = require('react-native') as typeof import('react-native')
    return (
      <TextInput
        accessibilityLabel="Text"
        accessibilityHint=""
        testID="text"
        value={richtext.text}
        onChangeText={(text: string) => {
          setRichText(new mockRichText({text}))
          const link = /https:\S+/.exec(text)
          if (link) onNewLink(link[0])
        }}
      />
    )
  },
}))
const mockRichText = RichText
jest.mock('#/view/com/composer/threadgate/ThreadgateBtn', () => ({
  ThreadgateBtn: () => null,
}))
jest.mock('#/view/com/composer/topics/recentTopics', () => ({}))
jest.mock('#/view/com/composer/topics/TopicButton', () => ({}))
jest.mock('#/view/com/composer/videos/metadata', () => ({}))
jest.mock('#/view/com/composer/videos/SubtitleDialog', () => ({
  SubtitleDialogBtn: () => null,
}))
jest.mock('#/view/com/composer/videos/VideoPreview', () => ({}))
jest.mock('#/view/com/composer/videos/VideoTranscodeBackdrop', () => ({
  clearThumbnailCache: () => {},
}))
jest.mock('#/view/com/composer/videos/VideoTranscodeProgress', () => ({}))
jest.mock('#/view/com/util/UserAvatar', () => ({UserAvatar: () => null}))
jest.mock('#/components/Admonition', () => ({}))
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
    ButtonIcon: () => null,
    ButtonText: Text,
  }
})
jest.mock('#/components/EmojiPicker', () => ({}))
jest.mock('#/components/icons/CircleCheck', () => ({}))
jest.mock('#/components/icons/CircleInfo', () => ({
  CircleInfo_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Emoji', () => ({}))
jest.mock('#/components/icons/Plus', () => ({
  PlusLarge_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Times', () => ({}))
jest.mock('#/components/Loader', () => ({
  Loader: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="loading" />
  },
}))
jest.mock('#/components/Post/Embed/LazyQuoteEmbed', () => ({
  LazyQuoteEmbed: () => null,
}))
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
jest.mock('#/features/polls/PollButton', () => ({}))
jest.mock('#/features/polls/PollEditor', () => ({}))

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

i18n.loadAndActivate({locale: 'en', messages: {}})

const BOT = 'did%3Aplc%3Akh6nd4blegayjjicfmda2ra6'
const CARD_LINK = `https://scores.professorbutts.com/g/${BOT}/nba-401910186`
const CARD: ScorecardAttachment = {
  external: {
    uri: `${CARD_LINK}/s/eyJ0IjoxfQ.abc_-1`,
    title: 'GS 109 – LAC 114 · Final',
    description: '',
  },
  imageUrl: `/scorecard-api/image/${BOT}/nba-401910186/s/x.png`,
  scoreboard: {
    $type: 'com.professorbutts.sports.scoreboard',
    game: 'at://did:plc:bot/com.professorbutts.sports.game/nba-401910186',
    snapshot: {status: 'final'},
    alt: 'Scoreboard',
  },
}

/** What the scorecard service was asked for. It answers when a test says so. */
let asked: {body: unknown; answer: (response: Response | Error) => void}[] = []

const card = () =>
  new Response(JSON.stringify(CARD), {
    headers: {'content-type': 'application/json'},
  })

beforeEach(() => {
  asked = []
  jest.useFakeTimers()
  jest.mocked(apilib.post).mockReset().mockResolvedValue({uris: []})
  jest.spyOn(globalThis, 'fetch').mockImplementation(
    (_, init) =>
      new Promise((resolve, reject) => {
        asked.push({
          body: JSON.parse(init!.body as string),
          answer: response =>
            response instanceof Error ? reject(response) : resolve(response),
        })
      }),
  )
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

function compose(props: React.ComponentProps<typeof ComposePost> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {queries: {gcTime: Infinity}},
  })
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider i18n={i18n}>
        <ComposePost {...props} />
      </I18nProvider>
    </QueryClientProvider>,
  )
}

/** Lets promises settle, and time pass. */
const wait = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms))

const paste = (text: string) =>
  fireEvent.changeText(screen.getByTestId('text'), text)

/** Presses Post and says what was posted, if anything was. */
async function post() {
  fireEvent.press(screen.getByTestId('composerPublishBtn'))
  await wait()
  return jest.mocked(apilib.post).mock.calls[0]?.[1].thread.posts[0]
}

async function lastRequest() {
  await wait()
  expect(asked).toHaveLength(1)
  return asked[0]
}

describe('a pasted card link', () => {
  it('shows a placeholder, and the post waits for the card', async () => {
    compose()
    paste(`Look at this ${CARD_LINK}`)
    const request = await lastRequest()
    expect(request.body).toMatchObject({rkey: 'nba-401910186'})
    expect(screen.getByTestId('loading')).toBeTruthy()
    expect(screen.queryByTestId('linkCard')).toBeNull()
    expect(await post()).toBeUndefined()

    request.answer(card())
    await wait()
    expect(screen.queryByTestId('loading')).toBeNull()
    expect(screen.getByTestId('scoreboard')).toHaveTextContent(
      CARD.external.title,
    )
    expect((await post()).embed).toMatchObject({
      link: undefined,
      scorecard: CARD,
    })
  })

  it('becomes a plain link card on an error', async () => {
    compose()
    paste(CARD_LINK)
    ;(await lastRequest()).answer(new TypeError('Failed to fetch'))
    await wait()

    expect(screen.getByTestId('linkCard')).toHaveTextContent(CARD_LINK)
    const {embed} = await post()
    expect(embed.link?.uri).toBe(CARD_LINK)
    expect(embed.scorecard).toBeUndefined()
    expect(asked).toHaveLength(1)
  })

  it('becomes a plain link card when there is no answer in time', async () => {
    compose()
    paste(CARD_LINK)
    const request = await lastRequest()
    await wait(7000)
    expect(screen.getByTestId('loading')).toBeTruthy()

    await wait(2000)
    expect(screen.getByTestId('linkCard')).toHaveTextContent(CARD_LINK)

    // Too late
    request.answer(card())
    await wait()
    expect(screen.queryByTestId('scoreboard')).toBeNull()
    expect((await post()).embed.link?.uri).toBe(CARD_LINK)
  })

  it('stays away once its placeholder is removed', async () => {
    compose()
    paste(`Look ${CARD_LINK}`)
    const request = await lastRequest()
    fireEvent.press(screen.getByTestId('remove'))
    request.answer(card())
    await wait()

    expect(screen.queryByTestId('loading')).toBeNull()
    expect(screen.queryByTestId('scoreboard')).toBeNull()
    expect((await post()).embed).toMatchObject({link: undefined})
  })
})

it('turns the card link of a compose link into the scoreboard', async () => {
  compose({text: `What a finish ${CARD_LINK}`})
  ;(await lastRequest()).answer(card())
  await wait()

  expect(screen.getByTestId('scoreboard')).toBeTruthy()
  expect((await post()).embed.scorecard).toEqual(CARD)
})

it('keeps the scorecard of a draft', async () => {
  compose()
  act(() => mockChoose(CARD))
  await act(() => mockDrafts.onSaveDraft())
  const {composerState} = mockSave.mock.lastCall![0]
  const {draft} = await composerStateToDraft({} as never, composerState)

  // Another day
  screen.unmount()
  compose()
  await act(async () => {
    mockDrafts.onSelectDraft({
      id: 'draft',
      createdAt: '2026-12-24T12:00:00.000Z',
      posts: [{id: 'post-0', text: ''}],
      draft,
    } as unknown as DraftSummary)
    await jest.advanceTimersByTimeAsync(0)
  })
  ;(await lastRequest()).answer(card())
  await wait()

  expect(screen.getByTestId('scoreboard')).toBeTruthy()
  // Nothing to save yet
  expect(mockDrafts.isDirty).toBe(false)
  expect((await post()).embed.scorecard).toEqual(CARD)
})

it('keeps a card chosen while the pasted one was still loading', async () => {
  compose()
  paste(CARD_LINK)
  const request = await lastRequest()
  const chosen = {...CARD, external: {...CARD.external, title: 'Chosen'}}
  act(() => mockChoose(chosen))
  request.answer(card())
  await wait()

  expect(screen.getByTestId('scoreboard')).toHaveTextContent('Chosen')
  expect((await post()).embed.scorecard).toEqual(chosen)
})

it('waits for a card also when the post is queued behind a video', async () => {
  compose({videoUri: {uri: 'blob:video', width: 16, height: 9}})
  await wait()
  fireEvent.press(screen.getByLabelText('Add another post to thread'))
  fireEvent.changeText(screen.getAllByTestId('text')[1], 'And')
  expect(await post()).toBeUndefined()

  fireEvent.changeText(screen.getAllByTestId('text')[1], `And ${CARD_LINK}`)
  const request = await lastRequest()
  act(() => mockUploaded())
  await wait()
  expect(apilib.post).not.toHaveBeenCalled()

  request.answer(card())
  await wait()
  const {posts} = jest.mocked(apilib.post).mock.calls[0][1].thread
  expect(posts[1].embed.scorecard).toEqual(CARD)
})

describe('getPendingCardLink', () => {
  const link = {type: 'link', uri: CARD_LINK} as const
  const embed: EmbedDraft = {link, media: undefined, quote: undefined}

  it('is a card link on a post that can take the card', () => {
    expect(getPendingCardLink(embed, false)).toBe(CARD_LINK)
  })

  it.each<[string, Partial<EmbedDraft>, boolean?]>([
    ['another link', {link: {type: 'link', uri: 'https://example.com'}}],
    ['no link', {link: undefined}],
    ['a card link that failed', {link: {...link, plain: true}}],
    ['the card itself', {link: undefined, scorecard: CARD}],
    ['a card link behind pictures', {media: {type: 'images', images: []}}],
    ['a card link next to a quote', {quote: link}],
    ['a card link next to a poll', {}, true],
  ])('is not %s', (_, extra, hasPoll = false) => {
    expect(getPendingCardLink({...embed, ...extra}, hasPoll)).toBeUndefined()
  })
})

describe('labels', () => {
  /** A post with a link card labeled as adult, whose link a card replaces. */
  async function labelAndChoose() {
    compose()
    paste('Look https://example.com/story')
    fireEvent.press(screen.getByTestId('labels'))
    expect(screen.getByTestId('labels')).toHaveTextContent('porn')
    act(() => mockChoose(CARD))
    await wait()
    expect(screen.getByTestId('scoreboard')).toBeTruthy()
  }

  it('go with the link card that a scorecard replaces', async () => {
    await labelAndChoose()
    expect((await post()).labels).toEqual([])
    expect(screen.getByTestId('labels')).toHaveTextContent('')
  })

  it('do not come back when that scorecard is removed', async () => {
    await labelAndChoose()
    fireEvent.press(screen.getByTestId('scoreboard'))
    expect(screen.queryByTestId('labels')).toBeNull()
    expect((await post()).labels).toEqual([])
  })

  it('go with the scorecard they were set for', async () => {
    await labelAndChoose()
    fireEvent.press(screen.getByTestId('labels'))
    expect(screen.getByTestId('labels')).toHaveTextContent('porn')
    fireEvent.press(screen.getByTestId('scoreboard'))
    expect((await post()).labels).toEqual([])
  })

  it('stay in sight on a scorecard, and are posted with it', async () => {
    await labelAndChoose()
    fireEvent.press(screen.getByTestId('labels'))
    expect(screen.getByTestId('labels')).toHaveTextContent('porn')
    expect((await post()).labels).toEqual(['porn'])
  })
})
