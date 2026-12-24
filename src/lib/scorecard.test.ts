import {LexError} from '@atproto/lex'
import {afterEach, describe, expect, it, jest} from '@jest/globals'
import {i18n} from '@lingui/core'

import {
  errorText,
  isScorecardAttachment,
  parseScorecardUrl,
  prepareScorecard,
  SCORE_BOT_DID,
  searchScorecards,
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

describe('errorText', () => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  afterEach(() => {
    jest.restoreAllMocks()
  })

  const OFFLINE =
    'Unable to connect. Please check your internet connection and try again.'
  const TROUBLE =
    'The server appears to be experiencing issues. Please try again in a few moments.'
  const OTHER = 'Something went wrong. Please try again.'

  /** What people read when the scorecard service answers a search like this. */
  async function searchError(answer: () => Response) {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve().then(answer))
    return errorText(await searchScorecards('bengals').catch((e: unknown) => e))
  }
  const answer = (status: number, error: string) => () =>
    new Response(JSON.stringify({error}), {
      status,
      headers: {'content-type': 'application/json'},
    })

  it('tells people when there is no connection', async () => {
    const text = await searchError(() => {
      throw new TypeError('Failed to fetch')
    })
    expect(text).toBe(OFFLINE)
  })

  it('tells people when they searched too often or have to sign in', async () => {
    expect(
      await searchError(
        answer(429, 'too many requests, try again in a minute'),
      ),
    ).toBe('Too many searches. Try again in a minute.')
    expect(await searchError(answer(401, 'sign in to use scorecards'))).toBe(
      'Sign in to use this.',
    )
  })

  it('never shows the words or codes of a service in trouble', async () => {
    expect(await searchError(answer(500, 'x is not a function'))).toBe(TROUBLE)
    const html = {headers: {'content-type': 'text/html'}}
    expect(
      await searchError(() => new Response('<html>', {status: 502, ...html})),
    ).toBe(TROUBLE)
    // The app's own page, when nothing answers at this address
    expect(await searchError(() => new Response('<html>', html))).toBe(TROUBLE)
  })

  it('takes errors of the own server too, as a check-in or ranking gets them', () => {
    expect(
      errorText(new Error('Unexpected fetchHandler() error: Failed to fetch')),
    ).toBe(OFFLINE)
    expect(errorText(new LexError('UpstreamFailure', 'pds down'))).toBe(TROUBLE)
    expect(errorText(new LexError('InvalidToken', 'Bad token scope'))).toMatch(
      /App Password/,
    )
    expect(
      errorText(new LexError('AccountDeactivated', 'Account is deactivated')),
    ).toBe('Account is deactivated')
  })

  it('has a sentence for everything else', () => {
    for (const e of [
      new LexError('InvalidRequest', 'Record/createdAt must be a datetime'),
      new LexError('InternalServerError'),
      new Error('Teams changed'),
      new TypeError("undefined is not an object (evaluating 'a.b')"),
      'sports-index 500',
      undefined,
    ]) {
      expect(errorText(e)).toBe(OTHER)
    }
  })
})

describe('prepareScorecard', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('can be cancelled', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('{}', {headers: {'content-type': 'application/json'}}),
      )
    const {signal} = new AbortController()
    await prepareScorecard({rkey: 'nba-1'}, undefined, signal)
    expect(fetch.mock.calls[0][1]?.signal).toBe(signal)
  })
})
