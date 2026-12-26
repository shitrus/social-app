import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render, screen} from '@testing-library/react-native'

import {DraftItem} from './DraftItem'
import {type DraftSummary} from './state/schema'

jest.mock('expo-video-thumbnails', () => ({}))
jest.mock('#/lib/deviceName', () => ({}))
jest.mock('./state/logger', () => ({}))
jest.mock('./state/storage', () => ({}))
jest.mock('#/view/com/util/TimeElapsed', () => ({TimeElapsed: () => null}))
jest.mock('#/components/MediaPreview', () => ({}))
jest.mock('#/components/Button', () => ({Button: () => null}))
jest.mock('#/components/icons/CirclePlus', () => ({
  CirclePlus_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/DotGrid', () => ({}))
jest.mock('#/components/icons/Live', () => ({
  Live_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Pencil', () => ({}))
jest.mock('#/components/icons/Quote', () => ({}))
jest.mock('#/components/icons/Warning', () => ({}))
jest.mock('#/components/Pressable', () => ({
  Pressable:
    jest.requireActual<typeof import('react-native')>('react-native').Pressable,
}))
jest.mock('#/components/Prompt', () => ({
  Basic: () => null,
  usePromptControl: () => ({}),
}))
jest.mock('#/components/RichText', () => ({
  RichText: ({value}: {value: string}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>{value}</Text>
  },
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  select: () => '',
  useTheme: () => ({
    name: 'light',
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))

const i18n = setupI18n({locale: 'en', messages: {en: {}}})

/** A draft in the list whose first post is only this link. */
function renderDraft(uri: string) {
  const draft = {
    id: 'draft',
    posts: [{id: 'post-0', text: ''}],
    draft: {posts: [{text: '', embedExternals: [{uri}]}]},
    meta: {isOriginatingDevice: true, replyCount: 0},
  } as unknown as DraftSummary
  render(
    <I18nProvider i18n={i18n}>
      <DraftItem draft={draft} onSelect={jest.fn()} onDelete={jest.fn()} />
    </I18nProvider>,
  )
}

it('says that a draft without text is a scorecard', () => {
  renderDraft(
    'https://scores.professorbutts.com/g/did%3Aplc%3Akh6nd4blegayjjicfmda2ra6/nba-401910186/s/eyJ0IjoxfQ.abc_-1',
  )
  expect(screen.getByText('Scorecard')).toBeTruthy()
})

it('does not call other links a scorecard', () => {
  renderDraft('https://example.com/story')
  expect(screen.queryByText('Scorecard')).toBeNull()
})
