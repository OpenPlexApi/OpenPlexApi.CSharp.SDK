import { readdir, rename, rm } from 'node:fs/promises';

const input = Bun.argv[2];
if (!input) throw new Error('Usage: bun run generate.mjs path/to/plex-open-api.yaml');

const spec = Bun.YAML.parse(await Bun.file(input).text());
const servicePrefixes = new Map([
  ['https://plex.tv', '/plex'],
  ['https://plex.tv/api', '/plex/api'],
  ['https://plex.tv/api/v2', '/plex/api/v2'],
  ['https://clients.plex.tv/api/v2', '/plex/clientIdentity'],
  ['https://discover.provider.plex.tv', '/plex/discover'],
]);
const methods = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const paths = {};
let operationCount = 0;
for (const [path, item] of Object.entries(spec.paths)) {
  const { servers, ...shared } = Object.fromEntries(Object.entries(item).filter(([key]) => !methods.includes(key)));
  for (const method of methods) {
    const operation = item[method];
    if (!operation) continue;
    const { servers: destinations = servers, ...definition } = operation;
    const prefix = destinations ? servicePrefixes.get(destinations[0]?.url) : '/plexMediaServer';
    if (!prefix || (destinations && destinations.length !== 1)) {
      throw new Error(`Unsupported server for ${method.toUpperCase()} ${path}`);
    }
    const generatedPath = prefix + (path === '/' ? '' : path);
    const generatedItem = paths[generatedPath] ??= { ...shared };
    if (generatedItem[method]) throw new Error(`Conflicting ${method.toUpperCase()} ${generatedPath}`);
    generatedItem[method] = definition;
    operationCount++;
  }
}

const description = 'obj/spec/openplex.json';
await Bun.write(description, JSON.stringify({ ...spec, servers: [{ url: 'http://localhost:32400' }], paths }));
const output = 'Sdk';
const result = Bun.spawnSync([
  'bunx', '--package', '@kiota-community/kiota-gen@1.0.3', 'kiota', 'generate',
  '--language', 'csharp', '--exclude-backward-compatible', '--clean-output',
  '--openapi', description, '--class-name', 'OpenPlexClient', '--namespace-name', 'OpenPlexApi',
  '--output', output,
], {
  stdout: 'inherit', stderr: 'inherit',
  env: { ...process.env, KIOTA_VERSION: 'v1.39.0', KIOTA_OFFLINE_ENABLED: 'true', KIOTA_CLI_TELEMETRY_OPTOUT: 'true' },
});
if (!result.success) throw new Error('Kiota generation failed');

// Kiota uses the root server for every operation. Restore wire destinations in
// its URI templates while keeping the two public service groups in the SDK.
const template = /"\{\+baseurl\}\/(plexMediaServer|plex\/clientIdentity|plex\/discover|plex)(?=\/|"|\?|\{)/g;
const bases = {
  plexMediaServer: '{+baseurl}',
  'plex/clientIdentity': 'https://clients.plex.tv/api/v2',
  'plex/discover': 'https://discover.provider.plex.tv',
  plex: 'https://plex.tv',
};
const files = [];
const counts = new Map();
const declaration = /^    public (?:(?:partial|abstract|sealed|static) )*(?:class|enum|interface|struct) (\w+)\b/m;
for (const file of await readdir(output, { recursive: true })) {
  if (!file.endsWith('.cs')) continue;
  const path = `${output}/${file}`;
  const source = await Bun.file(path).text();
  const namespace = /^namespace (OpenPlexApi(?:\.\w+)*)$/m.exec(source)?.[1];
  const name = declaration.exec(source)?.[1];
  if (!namespace || !name) throw new Error(`Unexpected Kiota declaration in ${file}`);
  files.push({ path, source, namespace, name });
  counts.set(name, (counts.get(name) ?? 0) + 1);
}
const names = new Map();
const usedNames = new Set();
for (const { namespace, name } of files) {
  const flatName = name === 'PlexMediaServerRequestBuilder' ? 'PlexMediaServerClient'
    : name === 'PlexRequestBuilder' ? 'PlexServicesClient'
    : counts.get(name) > 1 ? namespace.split('.').slice(1).join('') + name : name;
  if (usedNames.has(flatName)) throw new Error(`Duplicate SDK type: ${flatName}`);
  usedNames.add(flatName);
  names.set(`${namespace}.${name}`, flatName);
}

let generatedCount = 0;
for (const { path, source, namespace, name } of files) {
  generatedCount += [...source.matchAll(/new RequestInformation\(Method\./g)].length;
  const routed = source.replace(template, (match, prefix, offset) => {
    const tail = source[offset + match.length];
    return `"${bases[prefix]}${tail === '/' ? '' : '/'}`;
  });
  const flatName = names.get(`${namespace}.${name}`);
  let flat = routed.replace(/^using OpenPlexApi(?:\.\w+)*;\r?\n/gm, '')
    .replace(/^namespace OpenPlexApi(?:\.\w+)*$/m, 'namespace OpenPlexApi')
    .replace(/\bglobal::(OpenPlexApi(?:\.\w+)+)/g, (reference, qualified) => {
      let candidate = qualified;
      while (candidate !== 'OpenPlexApi') {
        const target = names.get(candidate);
        if (target) return `global::OpenPlexApi.${target}${qualified.slice(candidate.length)}`;
        candidate = candidate.slice(0, candidate.lastIndexOf('.'));
      }
      throw new Error(`Unresolved SDK reference ${reference} in ${path}`);
    });
  if (flatName !== name) {
    flat = flat.replace(declaration, match => match.slice(0, -name.length) + flatName)
      .replace(new RegExp(`^( +public )${name}(?=\\()`, 'gm'), `$1${flatName}`);
  }
  if (name === 'OpenPlexClient') {
    flat = flat.replace(/(PlexServicesClient )Plex\b/, '$1Services')
      .replace(/(PlexMediaServerClient )PlexMediaServer\b/, '$1MediaServer')
      .replace('The plex property', 'The Plex services client')
      .replace('The plexMediaServer property', 'The Plex Media Server client');
  }
  await Bun.write(path, flat);
  if (flatName !== name) await rename(path, `${path.slice(0, path.lastIndexOf('/') + 1)}${flatName}.cs`);
}
if (generatedCount !== operationCount) {
  throw new Error(`Kiota generated ${generatedCount} request methods for ${operationCount} operations`);
}
await rm(`${output}/.kiota.log`, { force: true });
await rm(`${output}/kiota-lock.json`, { force: true });
console.log(`Generated ${generatedCount} operations in one SDK.`);
