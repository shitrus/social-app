import {type PropsWithChildren} from 'react'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {
  act,
  configure,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native'

import {ScoreboardEmbed} from './index'
import {type LiveEntry} from './live'
import {type Attachment, type Leaderboard, type Standings} from './types'

jest.mock('#/components/Layout', () => ({SCROLLBAR_OFFSET: 0}))
jest.mock('#/storage', () => ({device: {get: () => undefined}}))
jest.mock('#/lib/haptics', () => ({useHaptics: () => ({tap: () => {}})}))
jest.mock('#/components/Link', () => ({Link: () => null}))
jest.mock('#/features/sports/WatchersRow', () => ({
  useInSportsColumn: () => false,
}))
jest.mock('expo-image', () => ({Image: () => null}))
jest.mock('@bsky.app/react-native-uitextview', () => ({
  UITextView:
    jest.requireActual<typeof import('react-native')>('react-native').Text,
}))

const BOT = 'did:plc:kh6nd4blegayjjicfmda2ra6'
const NS = `at://${BOT}/com.professorbutts.sports`

/** nfl-401873122 on December 14, 2026, posted (3n4lqegwjnl2w) before kickoff. */
const bills = {
  sport: 'football',
  league: 'NFL',
  season: '2026 Week 14',
  round: 'regular',
  venue: 'Lambeau Field, Green Bay',
  startsAt: '2026-12-14T01:20:00.000Z',
  updatedAt: '2026-12-14T04:32:00.000Z',
  status: 'final',
  away: {name: 'Bills', abbreviation: 'BUF', score: 40, record: '11-2'},
  home: {name: 'Packers', abbreviation: 'GB', score: 37, record: '7-6'},
}
const billsPost: Attachment = {
  kind: 'game',
  game: `${NS}.game/nfl-401873122`,
  snapshot: {
    capturedAt: '2026-12-14T01:01:26.712Z',
    status: 'scheduled',
    homeScore: 0,
    awayScore: 0,
  },
}
/** The same game under way, as at a milestone, and a post made then. */
const live = {
  ...bills,
  status: 'live',
  updatedAt: '2026-12-14T02:00:00.000Z',
  away: {...bills.away, score: 7, record: '10-2'},
  home: {...bills.home, score: 3, record: '7-5'},
  period: {number: 2, label: 'Q2'},
  clock: '8:10',
}
const livePost: Attachment = {
  ...billsPost,
  kind: 'game',
  snapshot: {
    capturedAt: '2026-12-14T02:00:01.000Z',
    status: 'live',
    homeScore: 3,
    awayScore: 7,
    period: {number: 2, label: 'Q2'},
    clock: '8:10',
  },
}
const entry = (clock: string, updatedAt: string): LiveEntry => ({
  status: 'live',
  away: {score: 7},
  home: {score: 3},
  period: {number: 2, label: 'Q2'},
  clock,
  updatedAt,
  ageMs: 1_000,
})
/** f1-600057448-race, on lap 4 and later. */
const race = (lap: number, updatedAt: string): Leaderboard => ({
  sport: 'motorsport',
  league: 'F1',
  name: 'MSC Cruises São Paulo Grand Prix',
  startsAt: '2026-11-08T17:00:00.000Z',
  updatedAt,
  status: 'live',
  progress: {session: 'race', lap},
  standings: [{name: 'Kimi Antonelli', team: 'Mercedes', position: 1}],
})
/** f1-2026-constructors, written on November 6. */
const constructors: Standings = {
  sport: 'motorsport',
  league: 'F1',
  name: "Constructors' Championship",
  season: '2026',
  afterEvent: 'Mexico City GP',
  next: {name: 'Brazilian GP FP1', startsAt: '2026-11-06T15:30:00.000Z'},
  updatedAt: '2026-11-06T13:51:53.376Z',
  standings: [{name: 'Mercedes', position: 1, score: '630 pts'}],
}

let record: unknown
let liveState: LiveEntry | null | 'silent'

function draw(attachment: Attachment) {
  const client = new QueryClient()
  const wrapper = ({children}: PropsWithChildren) => (
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </I18nProvider>
  )
  render(
    <ScoreboardEmbed
      attachment={attachment}
      link={{
        $type: 'app.bsky.embed.external#viewExternal',
        uri: 'https://scores.professorbutts.com/g/x',
        title: '',
        description: '',
      }}
      fallback="picture"
    />,
    {wrapper},
  )
}

async function advance(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
  for (let i = 0; i < 20; i++) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1)
    })
  }
}

const alt = () =>
  screen.getByTestId('scoreboardEmbed').props.accessibilityLabel as string
/** The switch's words, the chosen one with a star. */
const choices = () =>
  screen
    .queryAllByRole('radio')
    .map(
      r =>
        `${r.props.accessibilityLabel}${(r.props.accessibilityState as {checked?: boolean}).checked ? '*' : ''}`,
    )

beforeAll(() => {
  // The card's own texts are hidden from screen readers, which get its alt text.
  configure({defaultIncludeHiddenElements: true})
  i18n.loadAndActivate({locale: 'en', messages: {}})
  notifyManager.setNotifyFunction(callback => {
    act(callback)
  })
})

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(Date.parse('2026-12-14T02:01:00.000Z'))
  record = undefined
  liveState = null
  jest.spyOn(global, 'fetch').mockImplementation(input => {
    const url = String(input)
    const answer = (status: number, body: unknown) =>
      Promise.resolve({
        ok: status < 300,
        status,
        json: () => Promise.resolve(body),
      } as Response)
    if (url.startsWith('https://plc.directory/')) {
      return answer(200, {
        id: BOT,
        service: [
          {
            id: '#atproto_pds',
            type: 'AtprotoPersonalDataServer',
            serviceEndpoint: 'https://pds.example.com',
          },
        ],
      })
    }
    const value = url.startsWith('https://pds.example.com/')
      ? record
      : liveState === 'silent'
        ? undefined
        : liveState
    if (value === undefined) return new Promise(() => {})
    if (value === null) return answer(404, {})
    return answer(200, value === record ? {value} : value)
  })
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('which state a card shows', () => {
  it('starts with the posted one, and gives nothing away', async () => {
    record = bills
    draw(billsPost)
    await advance()
    expect(choices()).toEqual(['When posted*', 'Final'])
    screen.getByText('Not started when posted')
    expect(alt()).toContain('Bills at Packers. Starts ')
    expect(alt()).toMatch(/Not started when posted\.$/)
    expect(alt()).not.toMatch(/11-2|7-6|40|37|Live/)
    expect(screen.queryByText('11-2')).toBeNull()

    fireEvent.press(screen.getByTestId('scoreboardEmbed'))
    expect(choices()).toEqual(['When posted', 'Final*'])
    screen.getByText('Final score')
    screen.getByText('11-2')
    expect(alt()).toMatch(/Bills 40, Packers 37\. .*Final score\.$/)
    expect(alt()).not.toContain('Live')
  })

  it('keeps following a game once it shows the newest state', async () => {
    record = live
    draw(livePost)
    await advance()
    screen.getByText('LIVE')
    screen.getByText('Live score')
    expect(choices()).toEqual([])
    liveState = entry('7:40', '2026-12-14T02:01:10.000Z')
    await advance(15_000)
    screen.getByText('LIVE')
    screen.getByText('Q2 · 7:40')
    expect(choices()).toEqual(['When posted', 'Live*'])
    // back to the post only by hand, and then it stays there
    fireEvent.press(screen.getAllByRole('radio')[0])
    liveState = entry('7:20', '2026-12-14T02:01:30.000Z')
    await advance(15_000)
    expect(choices()).toEqual(['When posted*', 'Live'])
    screen.getByText('Q2 · 8:10')
    screen.getByText('Score when posted')
    expect(screen.queryByText('LIVE')).toBeNull()
  })

  it('does the same for a race', async () => {
    const then = race(4, '2026-12-14T02:00:00.000Z')
    record = then
    draw({
      kind: 'leaderboard',
      game: `${NS}.leaderboard/f1-600057448-race`,
      snapshot: {
        capturedAt: '2026-12-14T02:00:01.000Z',
        status: 'live',
        standings: then.standings,
        progress: then.progress,
      },
      highlight: [],
    })
    await advance()
    screen.getByText('Live standings')
    record = race(6, '2026-12-14T02:01:20.000Z')
    await advance(30_000)
    screen.getByText('LIVE')
    screen.getByText('Race · Lap 6')
    fireEvent.press(screen.getByTestId('scoreboardEmbed'))
    screen.getByText('RACE')
    screen.getByText('Lap 4')
    expect(alt()).not.toContain('Live')
  })

  it('waits for the live state before it takes the record for the newest', async () => {
    record = live
    liveState = 'silent'
    draw(livePost)
    await advance()
    expect(screen.queryByText('LIVE')).toBeNull()
    screen.getByText('Score when posted')
  })

  it('starts with the post when only the live state has moved on', async () => {
    record = live
    liveState = entry('7:40', '2026-12-14T02:00:50.000Z')
    draw(livePost)
    await advance()
    expect(choices()).toEqual(['When posted*', 'Live'])
  })

  it('never offers a record that is behind the post as the live one', async () => {
    record = {...live, clock: '9:30', updatedAt: '2026-12-14T01:59:30.000Z'}
    draw(livePost)
    await advance()
    expect(choices()).toEqual([])
    screen.getByText('Q2 · 8:10')
  })
})

describe('an old table', () => {
  it('says its own date, and no session that is over', async () => {
    record = constructors
    draw({
      kind: 'leaderboard',
      game: `${NS}.standings/f1-2026-constructors`,
      snapshot: {
        capturedAt: '2026-11-06T13:51:53.803Z',
        status: 'standings',
        standings: constructors.standings,
      },
      highlight: [],
    })
    await advance()
    screen.getByText('Standings on Nov 6')
    screen.getByText('After Mexico City GP')
    expect(alt()).toMatch(/Standings on November 6\.$/)
  })
})

describe('no answer', () => {
  it('gives the picture after six seconds, and leaves it there', async () => {
    draw(billsPost)
    await advance(5_900)
    expect(JSON.stringify(screen.toJSON())).not.toContain('picture')
    await advance(200)
    expect(JSON.stringify(screen.toJSON())).toContain('picture')
    record = bills
    await advance(60_000)
    expect(JSON.stringify(screen.toJSON())).toContain('picture')
  })
})
