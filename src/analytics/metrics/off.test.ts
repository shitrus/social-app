import {onAppStateChange} from '#/lib/appState'
import {features, init, refresh} from '#/analytics/features'
import {Features} from '#/analytics/features/types'
import {MetricsClient} from '#/analytics/metrics/client'
import * as env from '#/env'

jest.mock('#/lib/appState', () => ({onAppStateChange: jest.fn()}))

/** With the settings this fork is built with, so `#/env` isn't mocked. */
describe('usage statistics are off', () => {
  const fetch = jest.spyOn(globalThis, 'fetch')
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it('has no address to send anything to', () => {
    expect(env.METRICS_API_HOST).toBe('')
    expect(env.GROWTHBOOK_API_HOST).toBe('')
    expect(env.SENTRY_DSN).toBeFalsy()
  })

  it('keeps no events and starts no timer', () => {
    const client = new MetricsClient<{click: object}>()
    for (let i = 0; i < 1000; i++) client.track('click', {})
    client.flush()
    jest.advanceTimersByTime(60_000)
    expect(client['queue']).toHaveLength(0)
    expect(client['failedQueue']).toHaveLength(0)
    expect(jest.getTimerCount()).toBe(0)
    expect(onAppStateChange).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('has its feature flags without fetching them', async () => {
    await init
    await refresh({strategy: 'prefer-fresh-gates'})
    expect(features.isOn(Features.PostImageEnable)).toBe(true)
    expect(features.isOn(Features.GroupChatsDisable)).toBe(false)
    expect(features.isOn(Features.WebAppQrCardEnable)).toBe(false)
    expect(features.isOn(Features.PostViewCountsEnable)).toBe(false)
    await features.setAttributes({isBetaUser: true})
    expect(features.isOn(Features.PostViewCountsEnable)).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })
})
