import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  // Files to exclude from Knip analysis
  ignore: [
    'tests/**/*.ts',
    'src/apiClients/**/*.ts', // Ignore API clients - used by GraphQL codegen
    'src/graphql/**/*.ts', // Ignore GraphQL files - used by codegen
    'scripts/clean-generated.ts', // Run by codegen's afterAllFileWrite hook, which knip can't see
    'src/libs/featurePricing.ts', // Admin-only reference data, consumed by InvoiceService (not yet built)
  ],
  // Dependencies to ignore during analysis
  ignoreDependencies: [
    '@types/testing-library__jest-dom', // Used in test setup for custom matchers
    'conventional-changelog-conventionalcommits',
  ],
  // Binaries to ignore during analysis
  ignoreBinaries: [],
  compilers: {
    css: (text: string) => [...text.matchAll(/(?<=@)import[^;]+/g)].join('\n'),
  },
}

export default config
