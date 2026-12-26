import {describe, expect, it} from '@jest/globals'

import {
  applyLeaderboardSnapshot,
  formatTableDate,
  getBoardPhase,
  getEntrantDetail,
  getEntrantNote,
  getEntrantScore,
  getFlagPill,
  getLeaderboardAltText,
  getLeaderboardRefreshInterval,
  getNext,
  getPlaceWidth,
  getProgressLabel,
  getTableDate,
  hasLeaderboardChanged,
  isStartingGrid,
  matchHighlight,
  pickRows,
  standingsToLeaderboard,
} from './leaderboard'
import {type Leaderboard, type LeaderboardView} from './types'
import {getScoreboardAttachment} from './utils'

const URI =
  'at://did:plc:kh6nd4blegayjjicfmda2ra6/com.professorbutts.sports.leaderboard/pga-2026-wwt'

const board: Leaderboard = {
  sport: 'golf',
  league: 'PGA',
  name: 'World Wide Technology Championship',
  startsAt: '2026-11-05T12:00:00Z',
  updatedAt: '2026-11-06T20:00:00Z',
  status: 'live',
  progress: {
    $type: 'com.professorbutts.sports.defs#golfProgress',
    round: 2,
    cutLine: '-3',
  },
  standings: [
    {name: 'Player One', positionLabel: '1', toPar: -12, thru: '14'},
    {name: 'Player Two', positionLabel: 'T2', toPar: -10, thru: 'F'},
    {name: 'Player Three', positionLabel: 'T2', toPar: -10, thru: '12'},
    {name: 'Player Four', positionLabel: '4', toPar: -9, thru: '9'},
  ],
}

describe('leaderboard attachment', () => {
  it('reads a leaderboard post', () => {
    const a = getScoreboardAttachment({
      'com.professorbutts.sports.scoreboard': {
        game: URI,
        snapshot: {
          $type: 'com.professorbutts.sports.defs#leaderboardSnapshot',
          capturedAt: '2026-11-06T19:00:00Z',
          status: 'live',
          standings: board.standings,
        },
        highlight: ['Player Four'],
      },
    })
    expect(a?.kind).toBe('leaderboard')
    expect(a?.kind === 'leaderboard' && a.highlight).toEqual(['Player Four'])
  })
})

describe('pickRows', () => {
  it('shows the top three', () => {
    expect(pickRows(board.standings, []).map(r => r.entrant.name)).toEqual([
      'Player One',
      'Player Two',
      'Player Three',
    ])
  })
  it('pins a highlighted entrant below the top three', () => {
    expect(
      pickRows(board.standings, ['player four']).map(r => r.entrant.name),
    ).toEqual(['Player One', 'Player Two', 'Player Four'])
  })
})

describe('getPlaceWidth', () => {
  it('has room for the widest place in every row', () => {
    const width = (label: string) =>
      getPlaceWidth(
        pickRows(
          [board.standings[0], {name: 'Chris Kirk', positionLabel: label}],
          [],
        ),
      )
    expect(['2', 'T2', '18', 'T12', 'T105'].map(width)).toEqual([
      26, 26, 26, 32, 40,
    ])
  })
})

describe('getLeaderboardRefreshInterval', () => {
  it('looks again when it is about to start', () => {
    const every = (now: string) =>
      getLeaderboardRefreshInterval(
        {...board, status: 'scheduled'},
        Date.parse(now),
      )
    expect(every('2026-11-05T11:30:00Z')).toBe(60_000)
    expect(every('2026-11-05T10:55:00Z')).toBe(5 * 60_000)
    expect(every('2026-11-03T12:00:00Z')).toBe(15 * 60_000)
  })
})

describe('standings', () => {
  const constructors: Leaderboard = standingsToLeaderboard({
    sport: 'motorsport',
    league: 'F1',
    name: "Constructors' Championship",
    season: '2026',
    afterEvent: 'Mexico City GP',
    updatedAt: '2026-11-02T00:00:00Z',
    standings: [
      {name: 'Mercedes', position: 1, score: '600 pts'},
      {name: 'Ferrari', position: 2, score: '520 pts'},
      {name: 'Red Bull', position: 3, score: '480 pts'},
      {
        name: 'McLaren',
        position: 4,
        score: '450 pts',
        members: [
          {name: 'Lando Norris', position: 5, score: '240 pts'},
          {name: 'Oscar Piastri', position: 7, score: '210 pts'},
        ],
      },
    ],
  })
  it('shows a highlighted constructor with its drivers', () => {
    const rows = pickRows(constructors.standings, ['McLaren'])
    expect(rows.map(r => [r.entrant.name, r.position, r.member])).toEqual([
      ['McLaren', '4', false],
      ['Lando Norris', '5', true],
      ['Oscar Piastri', '7', true],
    ])
  })
  it('describes standings', () => {
    expect(
      getLeaderboardAltText(
        {
          ...constructors,
          updatedAt: new Date().toISOString(),
          isSnapshot: false,
        },
        ['McLaren'],
      ),
    ).toBe(
      "Leaderboard. F1, 2026, 2026 Constructors' Championship. Standings after Mexico City GP. 4: McLaren, 450 pts. Driver Lando Norris, P5, 240 pts. Driver Oscar Piastri, P7, 210 pts. Current standings.",
    )
  })
})

describe('progress and alt text', () => {
  it('labels golf and racing progress', () => {
    expect(getProgressLabel(board.progress)).toBe('Round 2 · Cut -3')
    expect(
      getProgressLabel({lap: 187, totalLaps: 267, stage: 3, flag: 'yellow'}),
    ).toBe('Stage 3 · Lap 187/267 · Yellow flag')
  })
  it('describes the card fully', () => {
    expect(getLeaderboardAltText({...board, isSnapshot: false})).toBe(
      'Leaderboard. PGA, World Wide Technology Championship. Live, Round 2 · Cut -3. 1: Player One, -12, Thru 14. T2: Player Two, -10, F. T2: Player Three, -10, Thru 12. Live standings.',
    )
  })
  it('notices a changed top of the board', () => {
    const snap = {
      capturedAt: '',
      status: 'live',
      standings: board.standings,
      progress: board.progress,
    }
    expect(hasLeaderboardChanged(board, snap)).toBe(false)
    expect(
      hasLeaderboardChanged(
        {...board, standings: [board.standings[1], board.standings[0]]},
        snap,
      ),
    ).toBe(true)
  })
})

describe('race control', () => {
  const base = {
    sport: 'motorsport',
    league: 'NASCAR',
    name: 'Cup Series at Martinsville',
    startsAt: '2026-11-01T18:00:00Z',
    updatedAt: '2026-11-01T19:00:00Z',
    status: 'live',
    progress: {
      session: 'race',
      lap: 216,
      totalLaps: 500,
      stage: 2,
      flag: 'yellow',
      cautions: 4,
    },
    standings: [
      {name: 'William Byron', position: 1, number: '24'},
      {
        name: 'Christopher Bell',
        position: 10,
        number: '20',
        note: 'Speeding penalty, lap 198',
      },
    ],
    isSnapshot: false,
  } as unknown as LeaderboardView

  it('shows the flag while live, and the cautions', () => {
    expect(getFlagPill(base)?.label).toBe('CAUTION')
    expect(getFlagPill({...base, isSnapshot: true})).toBeUndefined()
    expect(getFlagPill({...base, status: 'final'})).toBeUndefined()
    expect(getProgressLabel(base.progress)).toContain('4 cautions')
  })

  it('puts notes in the alt text and ignores bad ones', () => {
    expect(getLeaderboardAltText(base, ['Christopher Bell'])).toContain(
      'Speeding penalty, lap 198',
    )
    expect(getEntrantNote({name: 'x', note: '  '})).toBeUndefined()
    expect(
      getEntrantNote({name: 'x', note: 5 as unknown as string}),
    ).toBeUndefined()
  })
})

describe('a status nobody told us about', () => {
  const status = (s: string): LeaderboardView => ({
    ...board,
    status: s,
    isSnapshot: false,
  })
  it('is said as it is, and is not the end of the event', () => {
    expect(getLeaderboardAltText(status('red-flagged'))).toContain(
      'Red flagged, Round 2',
    )
    expect(getLeaderboardAltText(status('delayed'))).toContain('Delayed, Round')
    expect(getLeaderboardRefreshInterval(status('delayed'))).toBe(60_000)
  })
  it('leaves the known ones as they were', () => {
    expect(getLeaderboardAltText(status('live'))).toContain('Live, Round 2')
    expect(getLeaderboardAltText(status('suspended'))).toContain('Suspended,')
    expect(getLeaderboardRefreshInterval(status('final'))).toBe(false)
    expect(getLeaderboardRefreshInterval(status('standings'))).toBe(false)
  })
})

describe('tables', () => {
  /** bund-2026-table on December 21, and as a post of November 9 has it. */
  const bundesliga: Leaderboard = standingsToLeaderboard({
    sport: 'soccer',
    league: 'Bundesliga',
    name: 'German Bundesliga',
    season: '2026-27',
    afterEvent: 'Matchday 14',
    next: {name: 'Matchday 15', startsAt: '2027-01-08T19:30:00.000Z'},
    updatedAt: '2026-12-21T16:48:42.749Z',
    standings: [
      ['Bayer Leverkusen', 'B04', 'P14 W10 D1 L3', 'GD +16 · 31 pts', 31],
      ['Borussia Dortmund', 'DOR', 'P14 W9 D3 L2', 'GD +10 · 30 pts', 30],
      ['Bayern Munich', 'MUN', 'P14 W8 D5 L1', 'GD +21 · 29 pts', 29],
      ['SC Freiburg', 'SCF', 'P14 W8 D3 L3', 'GD +8 · 27 pts', 27],
    ].map(([name, shortName, score, detail, points], i) => ({
      name: String(name),
      shortName: String(shortName),
      score: String(score),
      detail: String(detail),
      points: Number(points),
      position: i + 1,
    })),
  })
  const snap = {
    capturedAt: '2026-11-09T13:57:17.115Z',
    status: 'standings',
    standings: [{name: 'Freiburg', shortName: 'SCF', score: 'P9 W6 D1 L2'}],
  }

  it('is current for a week, then of its own date', () => {
    const on = (iso: string) => {
      const d = getTableDate(bundesliga, Date.parse(iso))
      return d && formatTableDate(d, 'short', Date.parse(iso))
    }
    expect(on('2026-12-28T16:00:00Z')).toBeUndefined()
    expect(on('2026-12-28T17:00:00Z')).toBe('Dec 21')
    expect(on('2027-02-01T12:00:00Z')).toBe('Dec 21, 2026')
    expect(getTableDate(board, Date.parse('2027-02-01T12:00:00Z'))).toBe(
      undefined,
    )
  })

  it('names what comes next only while it is to come', () => {
    const next = (iso: string, startsAt = bundesliga.next?.startsAt) =>
      getNext(
        {...bundesliga, next: {name: 'Matchday 15', startsAt}},
        Date.parse(iso),
      )?.name
    expect(next('2027-01-08T19:00:00Z')).toBe('Matchday 15')
    expect(next('2027-01-08T20:00:00Z')).toBeUndefined()
    // without a time it is as old as the table
    expect(next('2026-12-22T00:00:00Z', '')).toBe('Matchday 15')
    expect(next('2027-01-08T00:00:00Z', '')).toBeUndefined()
  })

  it('leaves the lines of today out of a posted table', () => {
    const posted = applyLeaderboardSnapshot(bundesliga, snap)
    expect(getLeaderboardAltText(posted)).not.toMatch(/Matchday/)
    expect(getLeaderboardAltText(posted)).toContain('Standings when posted.')
  })

  it('has not changed when only a name is written in another way', () => {
    const leader = {...bundesliga.standings[0], name: 'Leverkusen'}
    const posted = (e: typeof leader) => ({
      ...snap,
      standings: [e, ...bundesliga.standings.slice(1)],
    })
    expect(hasLeaderboardChanged(bundesliga, posted(leader))).toBe(false)
    expect(
      hasLeaderboardChanged(bundesliga, posted({...leader, shortName: 'BVB'})),
    ).toBe(true)
    expect(
      hasLeaderboardChanged(bundesliga, posted({...leader, score: 'P13'})),
    ).toBe(true)
  })

  it('keeps the highlighted team when its name was changed', () => {
    const match = (b: Leaderboard, names: string[]) =>
      matchHighlight(b, names, snap.standings)
    expect(match(bundesliga, ['Freiburg'])).toEqual(['SC Freiburg'])
    expect(
      pickRows(bundesliga.standings, match(bundesliga, ['Freiburg'])).map(
        r => r.entrant.name,
      ),
    ).toEqual(['Bayer Leverkusen', 'Borussia Dortmund', 'SC Freiburg'])
    expect(match(bundesliga, ['Bayern Munich'])).toEqual(['Bayern Munich'])
    // a code two rows share, or a tournament, tells nothing
    const twice = {...bundesliga.standings[0], shortName: 'SCF'}
    expect(
      match({...bundesliga, standings: [...bundesliga.standings, twice]}, [
        'Freiburg',
      ]),
    ).toEqual(['Freiburg'])
    expect(match({...bundesliga, status: 'live'}, ['Freiburg'])).toEqual([
      'Freiburg',
    ])
  })

  it('has the points as the main figure in soccer', () => {
    const [first] = bundesliga.standings
    expect(getEntrantScore(first)).toBe('31 pts')
    expect(getEntrantDetail(first)).toBe('P14 W10 D1 L3 · GD +16')
    const rugby = {
      name: 'France',
      score: '17 pts',
      detail: 'W3 D0 L1 BP5',
      points: 17,
    }
    expect(getEntrantScore(rugby)).toBe('17 pts')
    expect(getEntrantDetail(rugby)).toBe('W3 D0 L1 BP5')
  })
})

describe('race weekends', () => {
  const session = (
    name: string,
    more: Partial<LeaderboardView> = {},
  ): LeaderboardView => ({
    sport: 'motorsport',
    league: 'F1',
    name: 'Qatar Airways Qatar Grand Prix',
    startsAt: '2026-11-29T16:00:00.000Z',
    updatedAt: '2026-11-29T17:48:45.555Z',
    status: 'final',
    progress: {session: name},
    standings: [{name: 'George Russell', position: 1}],
    isSnapshot: false,
    ...more,
  })
  it('names the session', () => {
    expect(getLeaderboardAltText(session('qualifying'))).toContain(
      'Final, Qualifying.',
    )
    expect(getLeaderboardAltText(session('race'))).toContain('Final, Race.')
    expect(getLeaderboardAltText(session('race'))).toMatch(/Final results\.$/)
    expect(getProgressLabel({session: 'practice'}, 'f1-600057448-fp2')).toBe(
      'Practice 2',
    )
  })
  it('says that it is the grid before a race, and only then', () => {
    const before = {status: 'scheduled'}
    expect(isStartingGrid(session('race', before))).toBe(true)
    expect(isStartingGrid(session('qualifying', before))).toBe(false)
    expect(isStartingGrid(session('race', {...before, standings: []}))).toBe(
      false,
    )
    expect(isStartingGrid(session('race'))).toBe(false)
    expect(getLeaderboardAltText(session('race', before))).toContain(
      'Not started, Race. Starting grid. 1: George Russell.',
    )
  })
  it('knows a race called off before it began from one stopped', () => {
    // or says nothing when the record can't tell
    for (const status of ['postponed', 'canceled'])
      expect(getBoardPhase(session('qualifying', {status}))).toBe(status)
    const lap = {status: 'postponed', progress: {session: 'race', lap: 12}}
    expect(getBoardPhase(session('race', lap))).toBe('stopped')
    expect(getBoardPhase(session('race', {status: 'suspended'}))).toBe('held')
  })
  it('takes round 1 of a golf tournament for no sign that it began', () => {
    const golf = (toPar: number, round = 1): Leaderboard => ({
      ...board,
      status: 'canceled',
      progress: {round},
      standings: [{name: 'Player One', toPar}],
    })
    expect(getBoardPhase(golf(0))).toBe('canceled')
    expect(getBoardPhase({...golf(0), standings: []})).toBe('canceled')
    expect(getBoardPhase(golf(-2))).toBe('stopped')
    expect(getBoardPhase(golf(0, 2))).toBe('stopped')
  })
  it('leaves a start out of a posted view that the post did not name', () => {
    const race = session('race', {status: 'postponed'})
    const start = (words?: string) =>
      applyLeaderboardSnapshot(
        race,
        {
          capturedAt: '2026-11-28T12:00:00.000Z',
          status: 'scheduled',
          standings: [],
        },
        words,
      ).startsAt
    expect(start('Race. Starts Nov 29, 11:00 AM.')).toBe(race.startsAt)
    expect(start('Race. Starts Nov 28, 11:00 AM.')).toBe('')
    expect(start()).toBe('')
  })
})
