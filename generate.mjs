const input = Bun.argv[2];
if (!input) throw new Error('Usage: bun run generate.mjs path/to/plex-open-api.yaml');

const spec = Bun.YAML.parse(await Bun.file(input).text());
const clients = [
  {
    project: 'pms', output: 'Pms', className: 'PlexServerClient', namespace: 'OpenPlexApi.Pms',
    url: 'http://localhost:32400',
    routes: ['/identity', '/library/sections/all', '/library/sections/{sectionId}/all',
      '/library/metadata/{ids}', '/library/metadata/{id}/children', '/library/sections/{sectionId}/folder'],
    method: ['--include-path', '/**#GET'],
  },
  {
    project: 'cloud', output: 'Cloud', className: 'PlexCloudClient', namespace: 'OpenPlexApi.Cloud',
    url: 'https://plex.tv/api/v2', routes: ['/resources', '/user', '/users/signin'],
    method: [],
  },
];

for (const client of clients) {
  const paths = Object.fromEntries(client.routes.map(route => {
    if (!Object.hasOwn(spec.paths, route)) throw new Error(`Missing ${client.project} route: ${route}`);
    return [route, spec.paths[route]];
  }));
  const description = `obj/spec/${client.project}.json`;
  await Bun.write(description, JSON.stringify({ ...spec, servers: [{ url: client.url }], paths }));
  const result = Bun.spawnSync([
    'bunx', '--package', '@kiota-community/kiota-gen@1.0.3', 'kiota', 'generate',
    '--language', 'csharp', '--exclude-backward-compatible', '--clean-output',
    '--openapi', description, '--class-name', client.className, '--namespace-name', client.namespace,
    '--output', client.output, ...client.method,
  ], {
    stdout: 'inherit', stderr: 'inherit',
    env: { ...process.env, KIOTA_VERSION: 'v1.39.0', KIOTA_OFFLINE_ENABLED: 'true', KIOTA_CLI_TELEMETRY_OPTOUT: 'true' },
  });
  if (!result.success) throw new Error(`Kiota generation failed for ${client.project}`);
}
