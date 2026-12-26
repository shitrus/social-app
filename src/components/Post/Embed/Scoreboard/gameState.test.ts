import {describe, expect, it} from '@jest/globals'

import {
  type GameState,
  getDayPlayed,
  getDecision,
  getEarlyEnd,
  getGameNumberLabel,
  getNoResult,
  getPlaceholder,
  getResumeText,
  getSets,
  getStatusReason,
  getStatusWord,
  getUnsetStart,
  getUnsetStartText,
  getWinner,
  hasMissedStart,
  hasStarted,
  isNewStatus,
} from './gameState'
import {type Game, type GameView} from './types'
import {
  applySnapshot,
  formatDay,
  getAltText,
  getHeading,
  getRefreshInterval,
  getSituationLabel,
  getStoppedPeriod,
  hasChangedSinceSnapshot,
  isInProgress,
  showsScore,
  teamName,
} from './utils'

const OLD_WORDS = [
  'scheduled',
  'live',
  'halftime',
  'final',
  'postponed',
  'canceled',
]
const LINE_SCORE = 'com.professorbutts.sports.defs#lineScore'

function game(status: string, more: Partial<Game> = {}): Game {
  return {
    sport: 'football',
    league: 'NFL',
    status,
    startsAt: '2026-12-30T04:59:00.000Z',
    updatedAt: '2026-12-24T05:00:00.000Z',
    home: {name: 'Steelers', abbreviation: 'PIT', score: 0},
    away: {name: 'Bengals', abbreviation: 'CIN', score: 0},
    ...more,
  }
}

const view = (g: Game): GameView => ({...g, isSnapshot: false})
/** No time yet, on December 29 at the venue. */
const UNSET = {startTimeTbd: true, startDay: '2026-12-29'}

/** The Wimbledon final of 2026, two sets in. */
const tennis: Game = game('live', {
  sport: 'tennis',
  league: 'ATP',
  title: 'Wimbledon 2026',
  round: 'final',
  home: {name: 'Jannik Sinner', score: 0, scoreDisplay: '6 6'},
  away: {name: 'Alexander Zverev', score: 1, scoreDisplay: '7 6'},
  period: {number: 2, label: 'Set 2'},
  stats: [
    {
      $type: LINE_SCORE,
      periods: [
        {
          label: 'Set 1',
          home: 6,
          away: 7,
          homeTiebreak: 7,
          awayTiebreak: 9,
        },
        {label: 'Set 2', home: 6, away: 6},
      ],
    },
  ],
  situation: {
    server: 'away',
    homePoints: '4',
    awayPoints: '2',
    tiebreak: true,
  },
})

describe('status words', () => {
  it('tells new words from the ones the card always knew', () => {
    expect(OLD_WORDS.map(isNewStatus)).toEqual(OLD_WORDS.map(() => false))
    expect(
      ['delayed', 'suspended', 'interval', 'rain-delay'].every(isNewStatus),
    ).toBe(true)
    expect(isNewStatus('')).toBe(false)
    expect(isNewStatus(undefined)).toBe(false)
  })

  it('shows a word nobody told us about as it is', () => {
    const word = (status: string) => getStatusWord({status})
    expect(word('delayed')).toBe('Delayed')
    expect(word('rain-delay')).toBe('Rain delay')
    expect(word('rainDelay')).toBe('Rain delay')
    expect(word('VAR check')).toBe('VAR check')
    expect([...word('x'.repeat(60))].length).toBe(24)
  })

  it("names a planned stop by the record's word, else the sport's", () => {
    const word = (sport: string, label?: string) =>
      getStatusWord({status: 'interval', sport, period: {number: 1, label}})
    expect(word('cricket')).toBe('Interval')
    expect(word('cricket', 'Tea')).toBe('Tea')
    expect(word('hockey', 'P2')).toBe('Intermission')
    expect(word('baseball')).toBe('Between innings')
    expect(word('chess')).toBe('Break')
  })

  it('never takes one for the end of the game', () => {
    const now = Date.parse('2026-12-29T20:00:00Z')
    for (const status of ['delayed', 'suspended', 'interval', 'odd-word']) {
      expect(getWinner(game(status, {home: {name: 'A', score: 3}}))).toBe(
        undefined,
      )
      expect(getRefreshInterval(game(status), now)).not.toBe(false)
    }
    expect(isInProgress('interval')).toBe(true)
    expect(isInProgress('delayed')).toBe(false)
  })
})

describe('hasStarted', () => {
  it('goes by the word when the word says it', () => {
    const started = OLD_WORDS.filter(s => hasStarted(game(s)))
    expect(started).toEqual(['live', 'halftime', 'final'])
    expect(hasStarted(game('interval'))).toBe(true)
  })

  it('needs points, a period or a set for a delay or a suspension', () => {
    for (const status of ['delayed', 'suspended']) {
      expect(hasStarted(game(status))).toBe(false)
      expect(hasStarted(game(status, {period: {number: 0}}))).toBe(false)
      expect(hasStarted(game(status, {period: {number: 2}}))).toBe(true)
      expect(hasStarted(game(status, {away: {name: 'B', score: 1}}))).toBe(true)
    }
    expect(hasStarted(game('odd', {home: {name: 'A', score: 3}}))).toBe(true)
    expect(hasStarted({...game('delayed'), period: 'Q2'} as GameState)).toBe(
      true,
    )
    expect(
      hasStarted(
        game('delayed', {
          sport: 'tennis',
          home: {name: 'A', score: 0, scoreDisplay: '2'},
          away: {name: 'B', score: 0, scoreDisplay: '1'},
        }),
      ),
    ).toBe(true)
  })

  it('shows no 0-0 before a start', () => {
    expect(showsScore(game('delayed'))).toBe(false)
    expect(showsScore(game('suspended'))).toBe(false)
    expect(showsScore(game('suspended', {period: {number: 1}}))).toBe(true)
    expect(showsScore(game('postponed', UNSET))).toBe(false)
    expect(OLD_WORDS.filter(s => showsScore(game(s)))).toEqual([
      'live',
      'halftime',
      'final',
    ])
    // stopped, and called postponed
    const played = {home: {name: 'A', score: 3}}
    expect(showsScore(game('postponed', played))).toBe(true)
    expect(getAltText(view(game('postponed', played)))).toMatch(
      /Postponed\. A 3, Bengals 0 when it stopped\.$/,
    )
  })
})

describe('no time set', () => {
  it('says the day, or that there is none', () => {
    expect(getUnsetStartText(game('scheduled', UNSET))).toBe(
      'Tue, Dec 29, time not set',
    )
    expect(getUnsetStartText(game('scheduled', {startTimeTbd: true}))).toBe(
      'Date not set',
    )
    expect(getUnsetStartText(game('postponed', {startTimeTbd: true}))).toBe(
      'New date not set',
    )
    expect(getUnsetStartText(game('scheduled'))).toBeUndefined()
    expect(
      getUnsetStartText(game('scheduled', {startDay: '2026-12-29'})),
    ).toBeUndefined()
  })

  it('ignores a day that is none', () => {
    for (const startDay of ['2026-02-30', '2026-13-01', 'Dec 29', '']) {
      expect(
        getUnsetStart(game('scheduled', {startTimeTbd: true, startDay})),
      ).toEqual({day: undefined})
    }
  })

  it('is over once play begins', () => {
    expect(getUnsetStart(game('live', UNSET))).toBeUndefined()
  })

  it('dates a finished game by its day, not by the placeholder', () => {
    // the last minute of December 29 in Los Angeles is the 30th here
    const played = (more: Partial<Game>) =>
      formatDay(
        getDayPlayed(
          game('final', {startsAt: '2026-12-30T07:59:00.000Z', ...more}),
        ),
      )
    expect(played(UNSET)).toBe('Tue, Dec 29')
    expect(played({startTimeTbd: true})).toBeUndefined()
    // one with a time: by its start, as ever
    const start = formatDay(new Date('2026-12-30T07:59:00.000Z'))
    expect(played({})).toBe(start)
    expect(played({startDay: '2026-12-01'})).toBe(start)
    expect(played({startsAt: 'soon'})).toBeUndefined()
  })

  it('never counts down to the placeholder', () => {
    const g = game('scheduled', UNSET)
    const on = (iso: string) => getRefreshInterval(g, Date.parse(iso))
    // ten minutes before the placeholder, on the day, and a week earlier
    expect(on('2026-12-30T04:49:00Z')).toBe(5 * 60_000)
    expect(on('2026-12-29T17:00:00Z')).toBe(5 * 60_000)
    expect(on('2026-12-22T17:00:00Z')).toBe(false)
    expect(
      getRefreshInterval(
        game('scheduled', {startTimeTbd: true}),
        Date.parse('2026-12-30T04:49:00Z'),
      ),
    ).toBe(false)
  })

  it('says so in the alt text', () => {
    const alt = (g: Game) => getAltText(view(g))
    expect(alt(game('scheduled', UNSET))).toContain(
      'Bengals at Steelers. On Tuesday, December 29, the time isn’t set.',
    )
    expect(alt(game('scheduled', UNSET))).not.toContain('11:59')
    expect(
      alt(game('postponed', {startTimeTbd: true, statusReason: 'Lightning'})),
    ).toContain('Postponed, Lightning. The new date isn’t set.')
  })
})

describe('sides and doubleheaders', () => {
  const waiting = {name: 'TBD', score: 0, placeholder: 'Winner of Orange Bowl'}

  it('says what will fill a side', () => {
    expect(getPlaceholder(waiting)).toBe('Winner of Orange Bowl')
    expect(getPlaceholder({name: 'Army'})).toBeUndefined()
    expect(teamName(waiting)).toBe('Winner of Orange Bowl')
    expect(getAltText(view(game('scheduled', {home: waiting})))).toContain(
      'Bengals at Winner of Orange Bowl.',
    )
  })

  it('numbers a game only when that says something', () => {
    const one = game('scheduled', {gameNumber: 1, startDay: '2026-09-23'})
    const two = {...one, gameNumber: 2}
    expect(getGameNumberLabel(two)).toBe('Game 2')
    expect(getGameNumberLabel(one)).toBeUndefined()
    expect(getGameNumberLabel(one, [one, two])).toBe('Game 1')
    expect(
      getGameNumberLabel(one, [one, {...two, startDay: '2026-09-24'}]),
    ).toBeUndefined()
    expect(getGameNumberLabel(game('scheduled'))).toBeUndefined()
    // the composer's list has leaderboards in it too, which have no sides
    expect(getGameNumberLabel(one, [{}, {...two}])).toBe('Game 1')
    expect(getGameNumberLabel({}, [one, two])).toBeUndefined()
    expect(getHeading({...two, league: 'MLB'})).toBe('MLB · Game 2')
  })
})

describe('held up', () => {
  const delayed = game('delayed', {
    statusReason: ' Rain ',
    home: {name: 'Steelers', score: 7},
    period: {number: 2, label: 'Q2'},
    clock: '8:10',
  })

  it('says why, and the score so far', () => {
    expect(getStatusReason(delayed)).toBe('Rain')
    expect(getAltText(view(delayed))).toBe(
      'Scoreboard. NFL. Bengals at Steelers. Delayed, Rain. Steelers 7, Bengals 0. 2nd quarter, 8:10 left. Score so far.',
    )
    expect(getAltText(view({...delayed, status: 'suspended'}))).toContain(
      'Suspended, Rain, to be finished another day. Steelers 7, Bengals 0.',
    )
  })

  it('gives no score for a delay before the start', () => {
    const alt = getAltText(view(game('delayed', {statusReason: 'Lightning'})))
    expect(alt).toContain('Delayed, Lightning. Not started yet, was set for ')
    expect(alt).not.toContain('Tied')
  })

  it('has nothing to finish when it was suspended before the start', () => {
    const alt = getAltText(view(game('suspended', {statusReason: 'Lightning'})))
    expect(alt).toContain('Suspended, Lightning. Not started yet, was set for ')
    expect(alt).not.toMatch(/Tied|finished another day/)
    expect(hasMissedStart(game('suspended'))).toBe(true)
  })

  it('takes the old start for a start only when it was one', () => {
    const early = game('delayed')
    const day = {startTimeTbd: true, startDay: '2026-12-29'}
    expect(hasMissedStart(early)).toBe(true)
    expect(hasMissedStart(delayed)).toBe(false)
    expect(hasMissedStart(game('scheduled'))).toBe(false)
    expect(hasMissedStart({...early, ...day})).toBe(false)
    expect(getAltText(view({...early, ...day}))).toContain(
      'Delayed. Not started yet. On Tuesday, December 29, the time isn\u2019t set.',
    )
    expect(getAltText(view(game('postponed', day)))).toContain(
      'Postponed. On Tuesday, December 29, the time isn\u2019t set.',
    )
  })

  it("keeps today's reason off a post made before the stop", () => {
    const snapshot = {
      capturedAt: '2026-12-29T18:00:00Z',
      status: 'live',
      homeScore: 3,
      awayScore: 0,
      period: {number: 1, label: 'Q1'},
    }
    expect(getAltText(applySnapshot(delayed, snapshot))).not.toContain('Rain')
    expect(
      getAltText(applySnapshot(delayed, {...snapshot, status: 'delayed'})),
    ).toContain('Delayed, Rain. Steelers 3, Bengals 0.')
  })

  it('says a word it does not know as it is', () => {
    expect(getAltText(view({...delayed, status: 'under-review'}))).toContain(
      'Under review, Rain. Steelers 7, Bengals 0.',
    )
  })
})

describe('a break in play', () => {
  const cricket = (label: string, more: Partial<Game> = {}) =>
    game('interval', {sport: 'cricket', period: {number: 2, label}, ...more})

  it('is said once', () => {
    const lunch = cricket('Innings break')
    expect(getStoppedPeriod(lunch)).toBeUndefined()
    expect(getAltText(view(lunch)).match(/Innings break/g)).toHaveLength(1)
    const stumps = cricket('Stumps, Day 4', {
      situation: {state: 'Stumps'} as Game['situation'],
    })
    expect(getStoppedPeriod(stumps)?.label).toBe('Day 4')
    const rain = cricket('Rain', {status: 'delayed', statusReason: 'Rain'})
    expect(getAltText(view(rain)).match(/Rain/g)).toHaveLength(1)
    const intermission = game('interval', {
      sport: 'hockey',
      period: {number: 1, label: 'End P1'},
    })
    expect(getStoppedPeriod(intermission)?.label).toBe('End P1')
  })

  it('says when play goes on, until then', () => {
    const now = new Date(2026, 11, 29, 19, 30).getTime()
    const at = (h: number, day = 29) =>
      new Date(2026, 11, day, h, 15).toISOString()
    const held = (resumesAt: string, more: Partial<Game> = {}) =>
      getResumeText(
        game('delayed', {period: {number: 2}, resumesAt, ...more}),
        now,
      )?.replace(/\s/g, ' ')
    expect(held(at(20))).toBe('back at 8:15 PM')
    expect(held(at(13, 30))).toBe('back Wed, Dec 30, 1:15 PM')
    expect(held(at(20), {period: undefined})).toBe('now expected at 8:15 PM')
    expect(held(at(19))).toBeUndefined()
    expect(held('soon')).toBeUndefined()
    expect(held(at(20), {status: 'live'})).toBeUndefined()
  })
})

describe('tennis', () => {
  it('reads the sets, with the tiebreaks from the line score', () => {
    expect(getSets(tennis)).toEqual([
      {home: 6, away: 7, homeTiebreak: 7, awayTiebreak: 9},
      {home: 6, away: 6},
    ])
    // no display: the line score alone; no line score: the display alone
    const noDisplay = {
      ...tennis,
      home: {...tennis.home, scoreDisplay: undefined},
    }
    expect(getSets(noDisplay)).toHaveLength(2)
    expect(getSets({...tennis, stats: undefined})).toEqual([
      {home: 6, away: 7},
      {home: 6, away: 6},
    ])
  })

  it('takes the display over an older line score', () => {
    const newer = {
      ...tennis,
      home: {...tennis.home, scoreDisplay: '6 6 1'},
      away: {...tennis.away, scoreDisplay: '7 7 0'},
    }
    expect(getSets(newer)).toEqual([
      {home: 6, away: 7, homeTiebreak: 7, awayTiebreak: 9},
      {home: 6, away: 7},
      {home: 1, away: 0},
    ])
  })

  it('shows the points of a match tiebreak', () => {
    const periods = [
      {
        label: 'Match tiebreak',
        home: 1,
        away: 0,
        homeTiebreak: 13,
        awayTiebreak: 11,
      },
    ]
    expect(
      getSets({
        ...tennis,
        home: {score: 2, scoreDisplay: '1'},
        away: {score: 1, scoreDisplay: '0'},
        stats: [{$type: LINE_SCORE, periods}],
      }),
    ).toEqual([{home: 13, away: 11, decider: true}])
    // which a post from during it can't know
    const match: Game = {
      ...tennis,
      status: 'final',
      stats: [{$type: LINE_SCORE, periods}],
    }
    const posted = applySnapshot(match, {
      capturedAt: '2026-12-24T04:00:00.000Z',
      status: 'live',
      homeScore: 1,
      awayScore: 1,
      homeScoreDisplay: '1',
      awayScoreDisplay: '0',
    })
    expect(getSets(posted)).toEqual([{home: 1, away: 0}])
    expect(getAltText(posted)).not.toContain('13')
  })

  it('leaves other sports and junk alone', () => {
    expect(getSets({...tennis, sport: 'volleyball'})).toEqual([])
    expect(
      getSets({
        ...tennis,
        home: {scoreDisplay: '6 x'},
        away: {scoreDisplay: '7 6'},
        stats: [null, {$type: LINE_SCORE, periods: [null, {home: -1}, 'x']}],
      } as unknown as GameState),
    ).toEqual([])
  })

  it('names the tournament, the server and the points', () => {
    expect(getHeading(tennis)).toBe('ATP · Wimbledon 2026 · Final')
    expect(getSituationLabel(tennis)).toBe(
      'Tiebreak 4-2, Alexander Zverev serving',
    )
    expect(getSituationLabel({...tennis, situation: undefined})).toBeUndefined()
    expect(getAltText(view(tennis))).toBe(
      'Scoreboard. ATP, Wimbledon 2026, Final. Jannik Sinner against Alexander Zverev. Live. Sets: Jannik Sinner 0, Alexander Zverev 1. By set, Jannik Sinner first: 6-7 (7-9), 6-6. Set 2. Tiebreak 4-2, Alexander Zverev serving. Live score.',
    )
  })

  it('says how a match ended', () => {
    const done = (result: Game['result'], more: Partial<Game> = {}) =>
      view({...tennis, status: 'final', result, situation: undefined, ...more})
    expect(getAltText(done({outcome: 'away'}))).toContain(
      'Final. Alexander Zverev beat Jannik Sinner 7-6 (9-7), 6-6.',
    )
    const retired = done({outcome: 'away', method: 'retired'})
    expect(getAltText(retired)).toContain('Jannik Sinner retired.')
    expect(showsScore(retired)).toBe(true)
    expect(getAltText(done({outcome: 'home', method: 'default'}))).toContain(
      'Alexander Zverev defaulted.',
    )
    const walkover = done(
      {outcome: 'home', method: 'walkover'},
      {
        home: {name: 'Sinner', score: 0},
        away: {name: 'Zverev', score: 0},
        stats: undefined,
      },
    )
    expect(getEarlyEnd(walkover)).toBe('walkover')
    expect(showsScore(walkover)).toBe(false)
    expect(getWinner(walkover)).toBe('home')
    expect(getAltText(walkover)).toContain('Walkover, won by Sinner.')
  })

  it("keeps a post's own sets", () => {
    const later = {
      ...tennis,
      home: {...tennis.home, score: 3, scoreDisplay: '6 7 6 6'},
      away: {...tennis.away, score: 1, scoreDisplay: '7 6 3 4'},
      status: 'final',
      result: {outcome: 'home'},
    }
    const snapshot = {
      capturedAt: '2026-07-12T16:40:00Z',
      status: 'live',
      homeScore: 0,
      awayScore: 1,
      homeScoreDisplay: '6 6',
      awayScoreDisplay: '7 6',
      period: {number: 2, label: 'Set 2'},
    }
    expect(getSets(applySnapshot(later, snapshot))).toEqual([
      {home: 6, away: 7, homeTiebreak: 7, awayTiebreak: 9},
      {home: 6, away: 6},
    ])
    // a post without them shows the sets won, not what came later
    const bare = {...snapshot, homeScoreDisplay: undefined}
    expect(getSets(applySnapshot(later, bare))).toEqual([])
  })

  it('sees games won inside a set', () => {
    const snapshot = {
      capturedAt: '2026-07-12T16:40:00Z',
      status: 'live',
      homeScore: 0,
      awayScore: 1,
      homeScoreDisplay: '6 5',
      awayScoreDisplay: '7 6',
      period: tennis.period,
    }
    expect(hasChangedSinceSnapshot(tennis, snapshot)).toBe(true)
    expect(
      hasChangedSinceSnapshot(tennis, {...snapshot, homeScoreDisplay: '6 6'}),
    ).toBe(false)
  })
})

describe('getWinner', () => {
  it("goes by the record's result, else by the score", () => {
    const final = (more: Partial<Game>) => getWinner(game('final', more))
    expect(final({home: {name: 'A', score: 3}})).toBe('home')
    expect(final({})).toBeUndefined()
    expect(final({result: {outcome: 'away'}})).toBe('away')
    expect(
      final({home: {name: 'A', score: 9}, result: {outcome: 'no-result'}}),
    ).toBeUndefined()
    expect(final({away: {name: 'B', score: 1, winner: true}})).toBe('away')
    expect(getWinner(game('live', {home: {name: 'A', score: 3}}))).toBe(
      undefined,
    )
  })
})

describe('a result the score does not show', () => {
  const final = (h: number, a: number, more: Partial<Game> = {}) =>
    game('final', {
      sport: 'soccer',
      league: 'UCL',
      home: {name: 'Oregon St', abbreviation: 'ORST', score: h},
      away: {name: 'Stanford', abbreviation: 'STAN', score: a},
      ...more,
    })
  const decided = (h: number, a: number, result: Game['result'] | unknown) =>
    getDecision(final(h, a, {result: result as Game['result']}))

  it('says who won, and how', () => {
    const pens = {outcome: 'away', method: 'penalties'}
    expect(decided(1, 1, pens)).toBe('Stanford won on penalties')
    expect(getAltText(view(final(1, 1, {result: pens})))).toContain(
      'Final. Tied 1 to 1. Stanford won on penalties.',
    )
    expect(decided(0, 0, {outcome: 'home', method: 'forfeit'})).toBe(
      'Oregon St won by forfeit',
    )
    expect(decided(1, 1, {outcome: 'home', method: 'coin-toss'})).toBe(
      'Oregon St won',
    )
    expect(decided(2, 1, {outcome: 'void'})).toBe('Struck from the record')
    // cricket: the record's own line, for the side with fewer runs too
    const tied = 'Match tied (England won the Super Over)'
    expect(
      decided(150, 150, {outcome: 'away', method: 'super-over', text: tied}),
    ).toBe(tied)
    const dls = 'Stanford won by 12 runs (DLS method)'
    expect(decided(200, 180, {outcome: 'away', text: dls})).toBe(dls)
    expect(decided(384, 250, {outcome: 'draw', text: 'Match drawn'})).toBe(
      'Match drawn',
    )
  })

  it('says nothing when the score says it', () => {
    expect(getDecision(final(1, 1))).toBeUndefined()
    expect(getDecision(final(2, 1))).toBeUndefined()
    expect(decided(2, 1, {outcome: 'home', margin: 1})).toBeUndefined()
    expect(decided(1, 1, {outcome: 'draw'})).toBeUndefined()
    const line = 'India won by 9 wickets'
    expect(decided(314, 311, {outcome: 'home', text: line})).toBeUndefined()
    expect(
      getDecision({
        ...final(1, 1, {result: {outcome: 'home'}}),
        status: 'live',
      }),
    ).toBeUndefined()
  })

  it('calls an abandoned game that', () => {
    const result = {outcome: 'no-result', text: 'Abandoned'}
    const off = final(0, 2, {result, statusReason: 'Waterlogged pitch'})
    expect(getNoResult(off)).toBe('Abandoned')
    expect(getNoResult({...off, sport: 'cricket'})).toBe('No result')
    expect(getNoResult(final(0, 2))).toBeUndefined()
    expect(getDecision(off)).toBeUndefined()
    expect(getWinner(off)).toBeUndefined()
    const alt = getAltText(view(off))
    expect(alt).toContain(
      'Abandoned (Waterlogged pitch), no result. Oregon St 0, Stanford 2 when it stopped.',
    )
    expect(alt).not.toContain('Final')
  })

  it('takes any record', () => {
    for (const result of [null, 5, 'x', [], {outcome: {}}, {outcome: 'odd'}]) {
      expect(decided(2, 1, result)).toBeUndefined()
    }
    expect(decided(1, 1, {outcome: 'home', method: 'constructor'})).toBe(
      'Oregon St won',
    )
    expect(getStatusWord({status: 'interval', sport: 'constructor'})).toBe(
      'Break',
    )
  })
})
