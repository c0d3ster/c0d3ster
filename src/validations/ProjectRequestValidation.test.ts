import { describe, expect, it } from 'vitest'

import { ProjectFeature } from '@/graphql/generated/graphql'

import { projectFeatureGroups } from './ProjectRequestValidation'

describe('projectFeatureGroups', () => {
  it('offers every feature exactly once', () => {
    const grouped = projectFeatureGroups.flatMap(({ features }) => features)

    expect(grouped.toSorted()).toEqual(Object.values(ProjectFeature).toSorted())
  })
})
