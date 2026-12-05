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
const operations = new Map();
const routeKey = (method, path) => `${method.toUpperCase()} ${path.replace(/\{[^}]+\}/g, '{}')}`;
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
    const success = Object.entries(definition.responses ?? {}).filter(([status]) => /^2\d\d$/.test(status));
    const media = [...new Set(success.flatMap(([, response]) => Object.keys(response.content ?? {})))];
    const raw = media.length === 1 && ['application/xml', 'text/xml', 'text/event-stream'].includes(media[0]);
    if (raw) {
      // Kiota otherwise discards some XML bodies. Keep the original media type on the wire.
      definition.responses = Object.fromEntries(Object.entries(definition.responses).map(([status, response]) => {
        if (!response.content?.[media[0]] || !/^2\d\d$/.test(status)) return [status, response];
        // Kiota treats a raw 201 as bodyless. The generated adapter accepts any 2xx.
        if (status === '201' && definition.responses['200']) throw new Error(`Conflicting raw success statuses for ${method.toUpperCase()} ${path}`);
        return [status === '201' ? '200' : status,
          { ...response, content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } }];
      }));
    }
    const key = routeKey(method, generatedPath);
    if (operations.has(key)) throw new Error(`Ambiguous SDK route: ${key}`);
    operations.set(key, { destination: (destinations?.[0].url ?? '{+baseurl}') + path, accept: raw ? media[0] : null });
    generatedItem[method] = definition;
  }
}

const description = 'obj/spec/openplex.json';
await Bun.write(description, JSON.stringify({ ...spec, servers: [{ url: 'http://localhost:32400' }], paths }));
const output = 'Sdk';
const tracked = Bun.spawnSync(['git', 'ls-files', '-z', '--', output]);
if (!tracked.success) throw new Error('Could not read the checked-in SDK type baseline');
const previousTypes = tracked.stdout.toString().split('\0').filter(file => file.endsWith('.cs'));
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
const nextFiles = new Set(files.map(({ path, namespace, name }) =>
  `${path.slice(0, path.lastIndexOf('/') + 1)}${names.get(`${namespace}.${name}`)}.cs`));
const removedTypes = previousTypes.filter(path => !nextFiles.has(path));
if (removedTypes.length) throw new Error(`Public SDK types moved or removed; review before updating the checked-in baseline:\n${removedTypes.join('\n')}`);

const seen = new Set();
// Query expansions are not part of the route key. Preserve path expansions and trailing slashes.
const routePart = value => value.split(/\{[?&]|\?/)[0];
for (const { path, source, namespace, name } of files) {
  const defaultTemplate = /: base\(requestAdapter, "([^"\n]+)"/.exec(source)?.[1];
  const operationStart = /new RequestInformation\(Method\.(\w+), (UrlTemplate|"[^"\n]+"), PathParameters\);/g;
  const starts = [...source.matchAll(operationStart)];
  let adjusted = source;
  for (let index = starts.length - 1; index >= 0; index--) {
    const start = starts[index];
    const original = start[2] === 'UrlTemplate' ? defaultTemplate : start[2].slice(1, -1);
    const key = routeKey(start[1], routePart(original).replace(/^\{\+baseurl\}/, ''));
    const expected = operations.get(key);
    if (!expected || seen.has(key)) throw new Error(`Unexpected or duplicate SDK route: ${key} in ${path}`);
    seen.add(key);
    const wire = (`"${original}"`).replace(template, (match, prefix, offset, text) =>
      `"${bases[prefix]}${text[offset + match.length] === '/' ? '' : '/'}`).slice(1, -1);
    if (routeKey(start[1], routePart(wire).replace(/^\{\+baseurl\}/, 'PMS')) !==
        routeKey(start[1], expected.destination.replace(/^\{\+baseurl\}/, 'PMS'))) {
      throw new Error(`Wrong wire destination for ${key}: ${wire}`);
    }
    if (expected.accept) {
      const end = adjusted.indexOf('return requestInfo;', start.index);
      const block = adjusted.slice(start.index, end);
      const accept = /TryAdd\("Accept", "([^"\n]*\bapplication\/octet-stream\b[^"\n]*)"\)/;
      if (end < 0 || !accept.test(block)) throw new Error(`Missing raw response negotiation for ${key}`);
      adjusted = adjusted.slice(0, start.index) + block.replace(accept, (line, value) =>
        line.replace(value, value.replace('application/octet-stream', expected.accept))) + adjusted.slice(end);
    }
  }
  const routed = adjusted.replace(template, (match, prefix, offset) => {
    return `"${bases[prefix]}${adjusted[offset + match.length] === '/' ? '' : '/'}`;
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
if (seen.size !== operations.size) {
  throw new Error(`Missing SDK routes: ${[...operations.keys()].filter(key => !seen.has(key)).join(', ')}`);
}
await rm(`${output}/.kiota.log`, { force: true });
await rm(`${output}/kiota-lock.json`, { force: true });
console.log(`Verified ${seen.size} generated methods and destinations against the spec.`);
