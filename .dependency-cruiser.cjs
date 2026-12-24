// Layer contract from docs/LLD.md section 0.3.
const only = (name, from, to) => ({
  name,
  severity: 'error',
  from: { path: from },
  to: { path: to },
});

module.exports = {
  forbidden: [
    only(
      'domain-is-pure',
      '^src/domain',
      '^(src/(ports|services|adapters|app|ui)|modules|node_modules)',
    ),
    only('ports-know-domain-only', '^src/ports', '^src/(services|adapters|app|ui)'),
    only(
      'services-no-outer',
      '^src/services',
      '^(src/(adapters|app|ui)|modules|node_modules/(react|expo))',
    ),
    only('adapters-no-outer', '^src/adapters', '^src/(services|app|ui)'),
    only('ui-no-io', '^src/ui', '^(src/(adapters|ports|app)|modules)'),
    {
      name: 'native-one-door',
      severity: 'error',
      from: { pathNot: '^(src/adapters/native|modules)' },
      to: { path: '^modules/backlog-native' },
    },
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^modules/[^/]+/android/build/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
