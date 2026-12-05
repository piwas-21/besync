/**
 * Packages that nothing imports directly but that Nest loads at runtime by name
 * (loadPackage). Dropping one as "unused" would break boot, so guard them here.
 */
describe('runtime-only dependencies', () => {
  it('@fastify/static is installed (SwaggerModule.setup serves its UI through FastifyAdapter.useStaticAssets)', () => {
    expect(() => require.resolve('@fastify/static')).not.toThrow();
  });

  it('@fastify/static is declared in package.json dependencies', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require('../../package.json') as { dependencies: Record<string, string> };
    expect(pkg.dependencies['@fastify/static']).toBeDefined();
  });
});
