import {describe, expect, it} from '@jest/globals'

import {
  isScorecardAttachment,
  parseScorecardUrl,
  SCORE_BOT_DID,
} from './scorecard'

const BOT = encodeURIComponent(SCORE_BOT_DID)

describe('parseScorecardUrl', () => {
  it('reads game links from the card site', () => {
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/g/${BOT}/nfl-401873038`,
      ),
    ).toEqual({rkey: 'nfl-401873038', highlight: []})
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/g/${BOT}/ncaam-401820001/s/eyJ0IjoxfQ.abc_-1`,
      ),
    ).toEqual({rkey: 'ncaam-401820001', highlight: []})
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/share/${SCORE_BOT_DID}/nba-123`,
      ),
    ).toEqual({rkey: 'nba-123', highlight: []})
  })

  it('reads leaderboard and standings links, with highlights', () => {
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/g/${BOT}/f1-600057448-qual/s/a.b?hl=Charles%20Leclerc`,
      ),
    ).toEqual({rkey: 'f1-600057448-qual', highlight: ['Charles Leclerc']})
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/g/${BOT}/f1-2026-drivers?hl=A|B`,
      ),
    ).toEqual({rkey: 'f1-2026-drivers', highlight: ['A', 'B']})
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/share/${BOT}/nascar-cup-2026-points`,
      ),
    ).toEqual({rkey: 'nascar-cup-2026-points', highlight: []})
  })

  it('leaves other links alone', () => {
    expect(parseScorecardUrl('https://example.com/g/x/nfl-1')).toBeUndefined()
    expect(
      parseScorecardUrl(`http://scores.professorbutts.com/g/${BOT}/nfl-1`),
    ).toBeUndefined()
    expect(
      parseScorecardUrl(
        'https://scores.professorbutts.com/g/did%3Aplc%3Aother/nfl-1',
      ),
    ).toBeUndefined()
    expect(
      parseScorecardUrl(
        `https://scores.professorbutts.com/img/${BOT}/nfl-1.png`,
      ),
    ).toBeUndefined()
    expect(parseScorecardUrl('not a url')).toBeUndefined()
  })
})

describe('isScorecardAttachment', () => {
  const good = {
    external: {
      uri: `https://scores.professorbutts.com/g/${BOT}/nfl-1/s/a.b`,
      title: 'CIN at ATL',
      description: 'Scoreboard card.',
    },
    imageUrl: `/scorecard-api/image/${BOT}/nfl-1/s/a.b.png`,
    scoreboard: {
      $type: 'com.professorbutts.sports.scoreboard',
      game: `at://${SCORE_BOT_DID}/com.professorbutts.sports.game/nfl-1`,
      snapshot: {status: 'scheduled', homeScore: 0, awayScore: 0},
      alt: 'Scoreboard card.',
    },
  }

  it('accepts what /prepare returns', () => {
    expect(isScorecardAttachment(good)).toBe(true)
  })

  it('rejects images from elsewhere and missing fields', () => {
    expect(
      isScorecardAttachment({...good, imageUrl: 'https://evil.example/x.png'}),
    ).toBe(false)
    expect(
      isScorecardAttachment({
        ...good,
        scoreboard: {...good.scoreboard, alt: undefined},
      }),
    ).toBe(false)
    expect(isScorecardAttachment(null)).toBe(false)
  })
})
