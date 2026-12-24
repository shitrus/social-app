import {type PanelGame} from '../api'
import {
  coveredStatusText,
  gameFromList,
  noteText,
  statusText,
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
