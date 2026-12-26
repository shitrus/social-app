import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'

import {SelectScorecardBtn} from './SelectScorecardBtn'

let mockEscape: (() => void) | undefined

// The real window of the web app, without what needs a browser
jest.mock('#/components/Dialog', () =>
  jest.requireActual<typeof import('#/components/Dialog/index.web')>(
    '#/components/Dialog/index.web',
  ),
)
jest.mock('#/components/Portal', () => ({
  Portal: ({children}: {children: React.ReactNode}) => children,
}))
jest.mock('react-remove-scroll-bar', () => ({RemoveScrollBar: () => null}))
jest.mock('@radix-ui/react-focus-guards', () => ({useFocusGuards: () => {}}))
jest.mock('@radix-ui/react-focus-scope', () => ({
  FocusScope: ({children}: {children: React.ReactNode}) => children,
}))
jest.mock('@radix-ui/react-dismissable-layer', () => ({
  DismissableLayer: ({
    children,
    onDismiss,
  }: {
    children: React.ReactNode
    onDismiss: () => void
  }) => {
    mockEscape = onDismiss
    return children
  },
}))
jest.mock('#/state/dialogs', () => ({
  useDialogStateContext: () => ({activeDialogs: {current: new Map()}}),
  useDialogStateControlContext: () => ({setDialogIsOpen: () => {}}),
}))
jest.mock('#/state/a11y', () => ({useA11y: () => ({})}))
jest.mock('#/state/session', () => ({
  usePdsClient: () => ({}),
  useSession: () => ({currentAccount: {did: 'did:plc:ann'}}),
}))
jest.mock('#/logger', () => ({}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  flatten: (style: unknown) => style,
  web: (style: unknown) => style,
  useBreakpoints: () => ({}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: {},
  }),
}))
jest.mock('#/components/Admonition', () => ({
  Admonition: ({children}: {children: React.ReactNode}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text testID="error">{children}</Text>
  },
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
    ButtonIcon: () => null,
    ButtonText: Text,
  }
})
jest.mock('#/components/forms/TextField', () => {
  const {TextInput, View} =
    require('react-native') as typeof import('react-native')
  return {Input: TextInput, LabelText: View, Root: View}
})
jest.mock('#/components/icons/Live', () => ({
  Live_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/icons/Times', () => ({}))
jest.mock('#/components/Loader', () => ({
  Loader: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="loading" />
  },
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))

// The first test compiles the modules too, which takes a while on a busy machine
jest.setTimeout(120_000)

i18n.loadAndActivate({locale: 'en', messages: {}})

const game = (rkey: string, title: string) => ({
  kind: 'game',
  key: rkey,
  rkey,
  league: 'nfl',
  gameId: '1',
  title,
  line: 'Sat 4:30 PM',
  best: true,
})
const BENGALS = game('nfl-1', 'Bengals at Colts')
const CARD = {external: {title: 'CIN at IND'}}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

/** The scorecard service. Each request waits until the test answers it. */
let requests: {
  path: string
  signal?: AbortSignal | null
  answer: (response: Response | Error) => Promise<void>
}[] = []

beforeEach(() => {
  requests = []
  jest.spyOn(globalThis, 'fetch').mockImplementation(
    (path, init) =>
      new Promise((resolve, reject) => {
        requests.push({
          path: path as string,
          signal: init?.signal,
          answer: response =>
            act(async () => {
              if (response instanceof Error) reject(response)
              else resolve(response)
              // The callback of a closing window runs in its own task
              await new Promise(done => setTimeout(done, 5))
            }),
        })
      }),
  )
})
afterEach(() => jest.restoreAllMocks())

const onSelect = jest.fn()
beforeEach(() => onSelect.mockClear())

/** Opens the window and searches for a team. */
async function search(team: string) {
  if (!screen.queryByTestId('scorecardSearchInput')) {
    fireEvent.press(screen.getByTestId('openScorecardBtn'))
  }
  const input = screen.getByTestId('scorecardSearchInput')
  const count = requests.length
  fireEvent.changeText(input, team)
  fireEvent(input, 'submitEditing')
  await waitFor(() => expect(requests).toHaveLength(count + 1))
  return requests[count]
}

/** Searches for the Bengals and chooses their game. */
async function choose() {
  await (await search('bengals')).answer(json({games: [BENGALS]}))
  fireEvent.press(screen.getByTestId('scorecardGame-nfl-1'))
  await waitFor(() => expect(requests).toHaveLength(2))
  return requests[1]
}

beforeEach(() => {
  render(
    <I18nProvider i18n={i18n}>
      <SelectScorecardBtn onSelect={onSelect} />
    </I18nProvider>,
  )
})

it('adds the chosen card and closes', async () => {
  await (await choose()).answer(json(CARD))

  await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1))
  expect(onSelect).toHaveBeenCalledWith(CARD)
  expect(screen.queryByTestId('scorecardSearchInput')).toBeNull()
})

it.each([
  [
    'X',
    () => fireEvent.press(screen.getAllByLabelText('Close active dialog')[1]),
  ],
  ['Escape', () => act(() => mockEscape?.())],
])('adds nothing once the window is closed with %s', async (_, close) => {
  const request = await choose()
  close()
  expect(screen.queryByTestId('scorecardSearchInput')).toBeNull()

  await request.answer(json(CARD))
  expect(onSelect).not.toHaveBeenCalled()
  expect(request.signal?.aborted).toBe(true)
})

it('forgets a choice that is still loading when a new search starts', async () => {
  const choice = await choose()
  const next = await search('lakers')
  await choice.answer(json(CARD))
  expect(onSelect).not.toHaveBeenCalled()

  await next.answer(json({games: [game('nba-2', 'Suns at Lakers')]}))
  expect(screen.getByTestId('scorecardGame-nba-2')).toBeEnabled()
})

it('clears the old result when a new search starts, also when that fails', async () => {
  await (await search('bengals')).answer(json({games: [BENGALS]}))
  expect(screen.getByText('Bengals at Colts')).toBeTruthy()

  const next = await search('lakers')
  expect(screen.getByTestId('loading')).toBeTruthy()
  expect(screen.queryByText('Bengals at Colts')).toBeNull()

  await next.answer(json({error: 'bad gateway'}, 502))
  expect(screen.getByTestId('error')).toBeTruthy()
  expect(screen.queryByText('Bengals at Colts')).toBeNull()
})

it('says in plain words what went wrong', async () => {
  await (await search('bengals')).answer(new TypeError('Failed to fetch'))
  expect(screen.getByTestId('error')).toHaveTextContent(
    'Unable to connect. Please check your internet connection and try again.',
  )

  await (
    await search('bengals')
  ).answer(json({error: 'too many requests, try again in a minute'}, 429))
  expect(screen.getByTestId('error')).toHaveTextContent(
    'Too many searches. Try again in a minute.',
  )
})

it('keeps the list when a choice fails, to try again', async () => {
  await (await choose()).answer(json({error: 'boom'}, 500))

  expect(screen.getByTestId('error')).toHaveTextContent(
    'The server appears to be experiencing issues. Please try again in a few moments.',
  )
  expect(screen.getByTestId('scorecardGame-nfl-1')).toBeEnabled()
})

it('keeps the cursor in the field after Enter', () => {
  fireEvent.press(screen.getByTestId('openScorecardBtn'))
  // On the web the field gives up the focus on Enter unless told not to
  expect(screen.getByTestId('scorecardSearchInput').props.blurOnSubmit).toBe(
    false,
  )
})
