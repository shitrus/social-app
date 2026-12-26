import {type PanelBoard, type PanelGame} from '../api'
import {
  boardStatusText,
  coveredStatusText,
  dayText,
  gameFromList,
  noteText,
  scoreTime,
  shorten,
  sortLive,
  startText,
  statusText,
  tablePoints,
} from '../panelText'

const START = '2026-12-24T07:28:00.000Z'
/** A game in the panel's list, as the score bot writes it. */
const game = (status: string, more: Partial<PanelGame> = {}): PanelGame => ({
  kind: 'game',
  rkey: 'nhl-1',
  league: 'nhl',
  leagueLabel: 'NHL',
  gameId: '1',
  sport: 'hockey',
  status,
  startsAt: START,
  line: '',
  title: '',
  away: {name: 'Cardinal', abbreviation: 'STAN', score: 2},
  home: {name: 'Beavers', abbreviation: 'ORST', score: 1},
  ...more,
})
const nothing = {
  away: {name: 'Cardinal', abbreviation: 'STAN', score: 0},
  home: {name: 'Beavers', abbreviation: 'ORST', score: 0},
}
/** The status and the line under the row. */
const row = (g: PanelGame, others: PanelGame[] = []) => [
  statusText(g),
  noteText(g, others),
]

describe('a covered row', () => {
  it.each([
    ['Final', game('final', {period: '3OT'})],
    [
      'Final',
      game('final', {
        sport: 'tennis',
        result: {outcome: 'home', method: 'walkover'},
      }),
    ],
    ['Live', game('live', {period: 'OT', clock: '1:02'})],
    ['Half', game('halftime')],
    ['Break', game('interval', {period: 'End Set 4'})],
    ['Suspended', game('suspended', {period: 'OT'})],
  ])('says %s and nothing that tells the score', (text, g) => {
    expect(coveredStatusText(g)).toBe(text)
  })
})

it("makes a scorecard's game from the list's", () => {
  const listed = game('final', {
    leagueLabel: '\u{1F3D2} NHL',
    period: 'SO',
    statusReason: 'Rain',
  })
  expect(gameFromList(listed)).toMatchObject({
    sport: 'hockey',
    league: 'NHL',
    status: 'final',
    startsAt: START,
    period: {label: 'SO'},
    statusReason: 'Rain',
    away: listed.away,
    home: listed.home,
  })
})

describe('panel rows', () => {
  it('say which intermission it is', () => {
    expect(row(game('live', {period: 'End P1'}))).toEqual(['End P1', ''])
    expect(row(game('interval', {period: 'End P1'}))).toEqual([
      'Intermission',
      'End P1',
    ])
    expect(
      row(game('interval', {sport: 'volleyball', period: 'End Set 2'})),
    ).toEqual(['Between sets', 'End Set 2'])
  })

  it('say nothing twice', () => {
    const cricket = (status: string, period: string, statusReason?: string) =>
      row(game(status, {sport: 'cricket', period, statusReason}))
    expect(cricket('interval', 'Innings break')).toEqual(['Innings break', ''])
    expect(cricket('interval', 'tea')).toEqual(['Tea', ''])
    expect(cricket('delayed', 'Rain', 'Rain')).toEqual(['Delayed', 'Rain'])
  })

  it('say why and where a game stopped', () => {
    expect(
      row(
        game('delayed', {statusReason: 'Power', period: 'Q1', clock: '6:32'}),
      ),
    ).toEqual(['Delayed', 'Power · Q1 6:32'])
    expect(row(game('suspended', {period: 'Inning 2'}))).toEqual([
      'Suspended',
      'Inning 2 · To be finished another day',
    ])
  })

  it('have nothing to finish when a game was suspended before the start', () => {
    const [status, note] = row(game('suspended', nothing))
    expect(status).toBe('Suspended')
    expect(note).toMatch(/^Was set for .*\d:28/)
    expect(note).not.toContain('finished')
  })

  it('say who won when the score does not', () => {
    const level = {
      away: {name: 'Stanford', score: 1},
      home: {name: 'Oregon St', score: 1},
    }
    const result = {outcome: 'away', method: 'penalties'}
    expect(row(game('final', {...level, period: 'Pens', result}))).toEqual([
      'Final/Pens',
      'Stanford won on penalties',
    ])
    expect(row(game('final', {result: {outcome: 'no-result'}}))).toEqual([
      'Abandoned',
      '',
    ])
  })

  it('read as before without the new words', () => {
    const on = {period: 'P3', clock: '4:12'}
    expect(row(game('live', on))).toEqual(['P3 4:12', ''])
    expect(row(game('halftime', on))).toEqual(['Half', ''])
    expect(row(game('final'))).toEqual(['Final', ''])
    expect(row(game('final', {period: 'SO'}))).toEqual(['Final/SO', ''])
    expect(row(game('postponed', nothing))).toEqual(['Postponed', ''])
    expect(row(game('canceled', nothing))).toEqual(['Canceled', ''])
    const [status, note] = row(game('scheduled', nothing))
    expect(status).toMatch(/\d:28/)
    expect(note).toBe('')
  })
})

describe('a start', () => {
  const now = new Date(2026, 11, 24, 20, 0).getTime()
  const start = (...at: [number, number, number, number]) =>
    startText(new Date(...at, 0).toISOString(), now)

  it.each([
    ['today, by its time', start(2026, 11, 24, 23), /^11:00.PM$/],
    [
      'within six days, by the weekday',
      start(2026, 11, 30, 13),
      /^Wed.1:00.PM$/,
    ],
    [
      'a week away, with its date',
      start(2026, 11, 31, 13),
      /^Thu,.Dec.31, 1:00.PM$/,
    ],
    [
      'next year, with its date',
      start(2027, 0, 1, 16),
      /^Fri,.Jan.1, 4:00.PM$/,
    ],
  ])('%s', (_, text, expected) => {
    expect(text).toMatch(expected)
    // Only between the date and the time can it go on in a new line
    expect(text.split(' ')).toHaveLength(
      text.includes(', 1') || text.includes(', 4') ? 2 : 1,
    )
  })

  it('gives a finished game its day', () => {
    const startsAt = new Date(2026, 11, 22, 19).toISOString()
    expect(dayText(game('final', {startsAt}))).toBe('Dec\u00a022')
  })
})

describe("a score's time", () => {
  const at = new Date(2026, 11, 26, 20, 14).toISOString()
  const after = (minutes: number, g = game('live', {at})) =>
    scoreTime(g, Date.parse(at) + minutes * 60e3)

  it('is said once it is more than 3 minutes ago', () => {
    expect(after(3)).toBeUndefined()
    expect(after(3.1)).toMatch(/^8:14.PM$/)
  })
  it('is not said when it is not known', () => {
    expect(after(60, game('live'))).toBeUndefined()
  })
})

describe('a list of games', () => {
  const list = (leagues: string) =>
    [...leagues].map((league, i) => game('live', {league, rkey: `${i}`}))
  const keys = (games: PanelGame[]) => games.map(g => g.rkey).join('')

  it("has the person's teams first, then ranked ones", () => {
    const games = list('abcd')
    games[1].home = {...games[1].home, rank: 4}
    games[3].home = {...games[3].home, rank: 1}
    const mine = [{league: 'c', team: 'STAN'}]
    expect(keys(sortLive(games, mine))).toBe('2130')
    expect(keys(sortLive(games, []))).toBe('1302')
  })

  it('is cut after the games to see, and folded leagues make room', () => {
    expect(keys(shorten(list('aaabbc'), [], 3))).toBe('012')
    expect(keys(shorten(list('aaabbc'), ['a'], 2))).toBe('01234')
    expect(keys(shorten(list('aaabbc'), ['a', 'b'], 2))).toBe('012345')
  })
})

it('gives the points of a table that does not say them', () => {
  const row = {name: 'Arsenal', mine: true}
  expect(tablePoints({...row, score: 'P16 W11 D4 L1', points: 37})).toBe(37)
  expect(tablePoints({...row, score: '17 pts', points: 17})).toBeUndefined()
  expect(tablePoints({...row, score: '9-5'})).toBeUndefined()
})

it.each([
  ['live', 'Live'],
  ['final', 'Final'],
  ['suspended', 'Suspended'],
])('says that a %s leaderboard is %s', (status, text) => {
  expect(boardStatusText({status, startsAt: START} as PanelBoard)).toBe(text)
})
