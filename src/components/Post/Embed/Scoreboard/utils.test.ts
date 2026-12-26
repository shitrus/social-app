import {describe, expect, it} from '@jest/globals'

import {getSides, getWinner} from './gameState'
import {type Game, type GameView} from './types'
import {
  applySnapshot,
  getAltText,
  getExtraTime,
  getHeading,
  getLastPlay,
  getLogoUri,
  getPhase,
  getRefreshInterval,
  getScoreboardAttachment,
  getSituationLabel,
  hasChangedSinceSnapshot,
  isColorLost,
  isRedZone,
} from './utils'

const GAME_URI =
  'at://did:plc:kh6nd4blegayjjicfmda2ra6/com.professorbutts.sports.game/nfl-2026-11-09-cin-pit'

const game: Game = {
  sport: 'football',
  league: 'NFL',
  startsAt: '2026-11-09T18:00:00Z',
  updatedAt: '2026-11-09T19:30:00Z',
  status: 'live',
  away: {name: 'Bengals', abbreviation: 'CIN', score: 17, record: '6-3'},
  home: {name: 'Steelers', abbreviation: 'PIT', score: 14, record: '5-4'},
  period: {number: 3, label: 'Q3'},
  clock: '4:32',
  situation: {possession: 'away', down: 3, distance: 7, yardLine: 'PIT 42'},
}

const snapshot = {
  capturedAt: '2026-11-09T19:00:00Z',
  status: 'live',
  homeScore: 7,
  awayScore: 10,
  period: {number: 2, label: 'Q2'},
  clock: '1:10',
}

describe('getScoreboardAttachment', () => {
  it('reads a valid attachment', () => {
    const a = getScoreboardAttachment({
      text: '',
      'com.professorbutts.sports.attachment': {game: GAME_URI, snapshot},
    })
    expect(a?.game).toBe(GAME_URI)
  })

  it('reads the new field name, preferring it over the old one', () => {
    const a = getScoreboardAttachment({
      'com.professorbutts.sports.scoreboard': {
        game: GAME_URI,
        snapshot: {...snapshot, homeScore: 1},
      },
      'com.professorbutts.sports.attachment': {game: GAME_URI, snapshot},
    })
    expect(a?.kind === 'game' && a.snapshot.homeScore).toBe(1)
  })

  it('ignores posts without one', () => {
    expect(getScoreboardAttachment({text: 'hi'})).toBeUndefined()
  })

  it('rejects other collections and bad snapshots', () => {
    expect(
      getScoreboardAttachment({
        'com.professorbutts.sports.attachment': {
          game: 'at://did:plc:abc/app.bsky.feed.post/123',
          snapshot,
        },
      }),
    ).toBeUndefined()
    expect(
      getScoreboardAttachment({
        'com.professorbutts.sports.attachment': {
          game: GAME_URI,
          snapshot: {status: 'live'},
        },
      }),
    ).toBeUndefined()
  })
})

describe('snapshot', () => {
  it('lays the posted score over the live game', () => {
    const v = applySnapshot(game, snapshot)
    expect(v.home.score).toBe(7)
    expect(v.away.score).toBe(10)
    expect(v.home.name).toBe('Steelers')
    expect(v.isSnapshot).toBe(true)
    expect(hasChangedSinceSnapshot(game, snapshot)).toBe(true)
  })

  it('reports no change when the game matches', () => {
    expect(
      hasChangedSinceSnapshot(game, {
        ...snapshot,
        homeScore: 14,
        awayScore: 17,
        period: game.period,
        clock: game.clock,
      }),
    ).toBe(false)
  })
})

describe('getAltText', () => {
  it('describes the whole live card', () => {
    expect(getAltText({...game, isSnapshot: false})).toBe(
      'Scoreboard. NFL. Bengals (6-3) at Steelers (5-4). Live. Bengals 17, Steelers 14. 3rd quarter, 4:32 left. Bengals ball, 3rd and 7 at the PIT 42. Live score.',
    )
  })

  it('describes a final', () => {
    expect(getAltText({...game, status: 'final', isSnapshot: true})).toContain(
      'Final. Bengals 17, Steelers 14. Score when posted.',
    )
  })
})

describe('baseball and hockey situations', () => {
  it('labels the count, outs and runners', () => {
    expect(
      getSituationLabel({
        ...game,
        sport: 'baseball',
        situation: {
          balls: 2,
          strikes: 1,
          outs: 1,
          onFirst: true,
          onThird: true,
        },
      }),
    ).toBe('2-1, 1 out, on 1st & 3rd')
  })
  it('labels a power play and empty net', () => {
    expect(
      getSituationLabel({
        ...game,
        sport: 'hockey',
        situation: {powerPlay: 'home', emptyNet: 'away'},
      }),
    ).toBe('Power play PIT, CIN empty net')
  })
})

describe('getRefreshInterval', () => {
  const now = Date.parse('2026-11-09T17:30:00Z')
  it('polls live games and games about to start', () => {
    expect(getRefreshInterval(game, now)).toBe(15_000)
    expect(getRefreshInterval({...game, status: 'scheduled'}, now)).toBe(30_000)
  })
  it('stops for finals', () => {
    expect(getRefreshInterval({...game, status: 'final'}, now)).toBe(false)
  })
  it('looks at a far-off game again when it is about to start', () => {
    const before = (minutes: number) =>
      getRefreshInterval(
        {...game, status: 'scheduled'},
        Date.parse(game.startsAt) - minutes * 60_000,
      )
    expect([24 * 60, 70, 60].map(before)).toEqual([
      15 * 60_000,
      10 * 60_000,
      30_000,
    ])
    expect(
      getRefreshInterval({...game, status: 'scheduled', startsAt: 'soon'}, now),
    ).toBe(false)
  })
})

describe('getLogoUri', () => {
  it('only allows https logo URLs', () => {
    const repo = {did: 'did:plc:x'}
    expect(
      getLogoUri({...game.home, logoUrl: 'http://evil.test/a.png'}, repo),
    ).toBeUndefined()
    expect(
      getLogoUri({...game.home, logoUrl: 'https://a.espncdn.com/x.png'}, repo),
    ).toBe('https://a.espncdn.com/x.png')
  })
})

describe('key moments', () => {
  const live: Game = {
    ...game,
    status: 'live',
    situation: {possession: 'home', down: 1, distance: 0, isRedZone: true},
    lastPlay: '  Shotgun  rush for 1 yard. ',
  }

  it('reads the red zone and last play while live', () => {
    expect(isRedZone(live)).toBe(true)
    expect(getLastPlay(live)).toBe('Shotgun rush for 1 yard.')
    const alt = getAltText({...live, isSnapshot: false})
    expect(alt).toContain('In the red zone.')
    expect(alt).toContain('Last play: Shotgun rush for 1 yard.')
  })

  it('ignores them when not live or missing', () => {
    expect(isRedZone({...live, status: 'final'})).toBe(false)
    expect(getLastPlay({...live, status: 'final'})).toBeUndefined()
    expect(getLastPlay({...live, lastPlay: undefined})).toBeUndefined()
    expect(
      getLastPlay({...live, lastPlay: 5 as unknown as string}),
    ).toBeUndefined()
    expect(isRedZone({...live, situation: undefined})).toBe(false)
  })

  it('freezes the last play in a snapshot', () => {
    const v = applySnapshot(live, {...snapshot, lastPlay: 'Then'})
    expect(v.lastPlay).toBe('Then')
    expect(applySnapshot(live, snapshot).lastPlay).toBeUndefined()
  })
})

describe('rugby', () => {
  const base = {
    $type: 'com.professorbutts.sports.game',
    sport: 'rugby',
    league: 'Nations Championship',
    startsAt: '2026-11-07T16:40:00Z',
    updatedAt: '2026-11-07T17:40:00Z',
    status: 'live',
    period: {number: 2, label: 'H2'},
    clock: "58'",
    home: {name: 'Scotland', abbreviation: 'SCO', score: 21},
    away: {name: 'New Zealand', abbreviation: 'NZL', score: 43},
    situation: {homeSinBin: 1, homeRedCards: 1},
  } as Game
  it('labels the sin bin and red cards', () => {
    const label = getSituationLabel(base)
    expect(label).toContain('SCO 1 in sin bin')
    expect(label).toContain('\u{1F7E5}')
  })
  it('says the minute, not time left', () => {
    const alt = getAltText({...base, isSnapshot: false})
    expect(alt).toContain('minute 58')
    expect(alt).not.toContain("58' left")
    expect(alt).toContain('Scotland have a player in the sin bin.')
  })
})

describe('nba', () => {
  const base = {
    $type: 'com.professorbutts.sports.game',
    sport: 'basketball',
    league: 'NBA',
    startsAt: '2026-11-07T22:00:00Z',
    updatedAt: '2026-11-07T23:00:00Z',
    status: 'live',
    period: {number: 3, label: 'Q3'},
    clock: '8:12',
    home: {name: 'Pacers', abbreviation: 'IND', score: 41},
    away: {name: 'Nuggets', abbreviation: 'DEN', score: 64},
    situation: {
      homeTimeouts: 4,
      awayTimeouts: 5,
      homeFouls: 5,
      awayFouls: 2,
      bonus: 'away',
    },
  } as Game
  it('labels timeouts, fouls and the bonus', () => {
    expect(getSituationLabel(base)).toBe(
      'DEN bonus · DEN 5 TO, 2 fouls · IND 4 TO, 5 fouls',
    )
  })
  it('says them in the alt text', () => {
    const alt = getAltText({...base, isSnapshot: false})
    expect(alt).toContain('Nuggets 5 timeouts left, Pacers 4 timeouts left.')
    expect(alt).toContain('Nuggets in the bonus.')
  })
})

describe('soccer', () => {
  /** epl-401879204 */
  const arsenal: Game = {
    sport: 'soccer',
    league: 'EPL',
    season: '2026-27',
    startsAt: '2026-12-20T16:30:00.000Z',
    updatedAt: '2026-12-21T04:27:09.912Z',
    status: 'final',
    away: {name: 'Man Utd', abbreviation: 'MAN', score: 2, record: '2-5-9'},
    home: {name: 'Arsenal', abbreviation: 'ARS', score: 3, record: '11-4-1'},
  }
  const alt = (more: Partial<Game> = {}) =>
    getAltText({...arsenal, ...more, isSnapshot: false})

  it('has the home team first', () => {
    expect(getSides(arsenal)).toEqual(['home', 'away'])
    expect(getSides(game)).toEqual(['away', 'home'])
    expect(alt()).toBe(
      'Scoreboard. EPL, 2026-27. Arsenal (11-4-1) v Man Utd (2-5-9). Final. Arsenal 3, Man Utd 2. Final score.',
    )
    // also when it lost
    expect(alt({home: {...arsenal.home, score: 1}})).toContain(
      'Arsenal 1, Man Utd 2.',
    )
  })

  it('says how it went on after its time', () => {
    const end = (label: string): Partial<Game> => ({
      home: {...arsenal.home, score: 2},
      period: {number: 5, label},
      result: {outcome: 'home', method: 'penalties'},
    })
    expect(getExtraTime({...arsenal, ...end('Pens 4-2')})).toBe('Pens 4-2')
    expect(alt(end('Pens 4-2'))).toContain(
      'Final, penalties 4-2. Tied 2 to 2. Arsenal won on penalties.',
    )
    expect(alt({period: {number: 4, label: 'AET'}})).toContain(
      'Final after extra time. Arsenal 3',
    )
    expect(getExtraTime({...arsenal, period: {number: 2}})).toBeUndefined()
  })

  it("has the home team's penalties first, and none without a winner", () => {
    const pens = (more: Partial<Game>) =>
      getExtraTime({
        ...arsenal,
        home: {...arsenal.home, score: 2},
        period: {number: 5, label: 'Pens 4-2'},
        ...more,
      })
    const result = {outcome: 'away', method: 'penalties'}
    expect(pens({result})).toBe('Pens 2-4')
    expect(pens({})).toBe('Pens')
  })

  it('takes no result from a note or a score over two legs', () => {
    const tie = {
      ...arsenal,
      season: 'Semifinals · Agg 5-4',
      title: 'Arsenal advance 5-4 on aggregate',
    }
    expect(getHeading(tie)).toBe('EPL · Semifinals · Agg 5-4')
    const posted = applySnapshot(tie, {
      ...snapshot,
      period: {number: 1, label: 'H1'},
    })
    expect(getHeading(posted)).toBe('EPL · Semifinals')
    expect(getAltText(posted)).not.toMatch(/Agg|advance|11-4-1|Live/)
  })
})

describe('the posted view', () => {
  it('has nothing the record learned later', () => {
    const over: Game = {
      ...game,
      status: 'final',
      home: {...game.home, score: 10, winner: true},
      result: {outcome: 'home', text: 'Steelers won in a shootout'},
    }
    // the score of that moment decides who is in front, not today's result
    const posted = applySnapshot(over, {...snapshot, status: 'final'})
    expect(getWinner(posted)).toBe('away')
    expect(posted.home.record).toBeUndefined()
    expect(posted.away.record).toBeUndefined()
    expect(getAltText(posted)).not.toMatch(/\(|shootout/)
  })

  it('has a start only when the post named it', () => {
    const before = {
      capturedAt: '2026-11-08T19:00:00Z',
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
    }
    const moved: Game = {
      ...game,
      status: 'postponed',
      startTimeTbd: true,
      startDay: '2027-01-05',
      home: {...game.home, score: 0},
      away: {...game.away, score: 0},
    }
    const posted = applySnapshot(moved, before, 'Starts November 8 at 1:00 PM.')
    expect(posted).toMatchObject({startsAt: '', startDay: undefined})
    expect(getAltText(posted)).toContain('Bengals at Steelers. Scheduled.')
    expect(getAltText(posted)).not.toMatch(/January|set/)
    for (const words of ['November 9 at 1:00 PM ET', 'Nov 9, 1:00\u202fPM'])
      expect(applySnapshot(game, before, words).startsAt).toBe(game.startsAt)
    expect(applySnapshot(game, before).startsAt).toBe('')
  })
})

describe('names of games', () => {
  const named = (more: Partial<Game>) =>
    getHeading({...game, league: 'NCAAF', ...more})
  const CFP = 'College Football Playoff'

  it('says which bowl, playoff game or final', () => {
    expect(named({round: 'bowl', title: 'Frisco Bowl'})).toBe('Frisco Bowl')
    expect(
      named({title: `${CFP} National Championship Presented by AT&T`}),
    ).toBe('CFP National Championship')
    expect(named({title: `${CFP} First Round Game`})).toBe('CFP First Round')
    expect(
      named({
        title: `${CFP} Quarterfinal at the Rose Bowl Presented by Prudential`,
      }),
    ).toBe('CFP Quarterfinal · Rose Bowl')
    expect(named({title: 'FCS Championship - Second Round'})).toBe(
      'NCAAF · FCS Championship - Second Round',
    )
    expect(
      getAltText({
        ...game,
        league: 'NCAAF',
        season: '2026 Bowl Season',
        title: 'Frisco Bowl',
        isSnapshot: false,
      }),
    ).toContain('NCAAF, 2026 Bowl Season, Frisco Bowl.')
  })

  it('says nothing twice, and no name that is none', () => {
    const nfl = {league: 'NFL', round: 'wildcard'}
    expect(named(nfl)).toBe('NFL · Wild Card')
    expect(named({...nfl, title: 'AFC Wild Card Playoffs'})).toBe(
      'NFL · AFC Wild Card Playoffs',
    )
    expect(named({league: 'NFL', title: 'NFL Mexico City Game'})).toBe(
      'NFL Mexico City Game',
    )
    expect(named({league: 'NFL', title: 'Flex Game: 1/9 or 1/10'})).toBe('NFL')
    expect(named({league: 'MLB', title: 'ALDS - Game 3', gameNumber: 2})).toBe(
      'MLB · ALDS - Game 3',
    )
  })
})

describe('getPhase', () => {
  it('calls only a game that is on live', () => {
    const phase = (status: string, more: Partial<Game> = {}) =>
      getPhase({...game, status, ...more})
    const nothing = {
      period: undefined,
      home: {name: 'A', score: 0},
      away: {name: 'B', score: 0},
    }
    expect(['live', 'halftime', 'interval'].map(s => phase(s))).toEqual([
      'live',
      'live',
      // overnight at stumps nothing is live
      'held',
    ])
    expect(phase('final')).toBe('final')
    expect(phase('final', {result: {outcome: 'no-result'}})).toBe('stopped')
    expect(phase('suspended')).toBe('held')
    expect(phase('odd-word')).toBe('held')
    for (const s of ['scheduled', 'delayed'])
      expect(phase(s, nothing)).toBe('waiting')
    // at 0-0 the record can't tell whether play had begun
    for (const s of ['postponed', 'canceled']) {
      expect(phase(s, nothing)).toBe(s)
      expect(
        getAltText({...game, status: s, ...nothing, isSnapshot: false}),
      ).not.toMatch(/Not (started|played)/)
    }
  })

  it('has no score for a forfeit without a point', () => {
    const forfeit = (score: number): GameView => ({
      ...game,
      status: 'final',
      period: undefined,
      result: {outcome: 'home', method: 'forfeit'},
      home: {...game.home, score},
      away: {...game.away, score: 0},
      isSnapshot: false,
    })
    expect(getPhase(forfeit(0))).toBe('off')
    expect(getAltText(forfeit(0))).toMatch(/won by forfeit\..*No score\.$/)
    expect(getAltText(forfeit(0))).not.toMatch(/Tied|0/)
    expect(getPhase(forfeit(1))).toBe('final')
  })
})

describe('isColorLost', () => {
  it('finds dark teams on dark themes and white ones on the light theme', () => {
    const on = (background: string) =>
      ['#000000', '#0A2343', '#FFFFFF', '#FB4F14'].map(c =>
        isColorLost(c, background),
      )
    expect(on('#000000')).toEqual([true, true, false, false])
    expect(on('#151D28')).toEqual([true, true, false, false])
    expect(on('#FFFFFF')).toEqual([false, false, true, false])
  })
})
