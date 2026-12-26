import {type FeatureApiResponse} from '@growthbook/growthbook'

import {Features} from '#/analytics/features/types'

const forBetaUsers = {
  defaultValue: false,
  rules: [{id: 'beta', condition: {isBetaUser: true}, force: true}],
}

/**
 * Used when no GrowthBook host is set, as in this fork: Bluesky's feature flags
 * come from the same host as its usage statistics. These are the flags that
 * were on for our visitors on 2026-12-26. Whatever isn't here is off, or has
 * the default its caller gives.
 */
export const FIXED_GATES: FeatureApiResponse = {
  dateUpdated: '2026-12-26T00:00:00Z',
  features: {
    [Features.PostImageEnable]: {defaultValue: true},
    [Features.TrendingExploreTopicsCountValue]: {defaultValue: 10},
    [Features.WebListVirtualizationEnable]: forBetaUsers,
    [Features.PostViewCountsEnable]: forBetaUsers,
  },
}
