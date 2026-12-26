import {type Client} from '@atproto/lex'
import {afterEach, expect, it, jest} from '@jest/globals'
import {i18n} from '@lingui/core'

import {cleanError} from '#/lib/strings/errors'
import {ScorecardsFeedAPI} from './scorecards'

i18n.loadAndActivate({locale: 'en', messages: {}})

const g = globalThis as {location?: unknown}
const {location} = g
afterEach(() => {
  g.location = location
  jest.restoreAllMocks()
})

it('fails with a sentence for the Scorecards tab, not with a status code', async () => {
  g.location = {origin: 'https://app.test'}
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('oops', {status: 500}))
  const feed = new ScorecardsFeedAPI({
    client: {} as Client,
    feedParams: {actor: 'did:plc:ann'},
  })

  const error = await feed
    .fetch({cursor: undefined, limit: 30})
    .catch((e: unknown) => e)
  // What the tab does with an error
  expect(cleanError(error)).toBe(
    'The server appears to be experiencing issues. Please try again in a few moments.',
  )
})
