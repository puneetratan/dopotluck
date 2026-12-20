/**
 * What counts toward the runtime version (runtimeVersion policy "fingerprint"). Builds only
 * receive over-the-air updates with the same runtime version, so leave out what never reaches
 * the native app: package.json scripts (test and tooling commands).
 * @type {import('expo/fingerprint').Config}
 */
const { SourceSkips } = require('expo/fingerprint');

module.exports = {
  sourceSkips: SourceSkips.PackageJsonScriptsAll,
};
