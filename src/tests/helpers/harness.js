// Minimal test harness: runs a hook with a stand-in React and a scripted Supabase client,
// and renders a component to static HTML.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

const require = createRequire(import.meta.url);

const fakeReact = ['useState', 'useRef', 'useEffect', 'useCallback', 'useMemo']
  .map((name) => `export const ${name} = (...args) => globalThis.__HOOKS__.${name}(...args);`)
  .join('\n');

async function bundle(relativeToSrc, stubs) {
  const { outputFiles } = await esbuild.build({
    entryPoints: [fileURLToPath(new URL(`../../${relativeToSrc}`, import.meta.url))],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    packages: 'external',
    define: { 'import.meta.env': '{}' },
    logLevel: 'error',
    plugins: [{
      name: 'stubs',
      setup(build) {
        build.onResolve({ filter: /.*/ }, (args) => {
          const name = Object.keys(stubs).find((key) => args.path === key || args.path.endsWith(`/${key}`));
          return name ? { path: name, namespace: 'stub' } : undefined;
        });
        build.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: stubs[args.path] }));
      },
    }],
  });
  const module = { exports: {} };
  new Function('require', 'module', outputFiles[0].text)(require, module);
  return module.exports;
}

export async function loadHook(relativeToSrc) {
  const exports = await bundle(relativeToSrc, {
    react: fakeReact,
    supabaseClient: 'export const supabase = new Proxy({}, { get: (_t, key) => globalThis.__SUPABASE__[key] });',
  });
  return exports.default;
}

export async function renderPage(relativeToSrc, props) {
  const exports = await bundle(relativeToSrc, {
    ConfirmationContext: 'export const useConfirm = () => async () => true;',
    supabaseClient: 'export const supabase = new Proxy({}, { get: (_t, key) => globalThis.__SUPABASE__?.[key] });',
  });
  const { StaticRouter } = require('react-router');
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(StaticRouter, { location: '/' }, React.createElement(exports.default, props))
  );
}

export function mountHook(hook, initialProps) {
  const slots = [];
  let cursor = 0;
  let pending = [];
  let running = false;
  let dirty = false;
  let props = initialProps;
  const handle = { result: undefined, renders: [] };

  const changed = (before, after) =>
    !before || !after || before.length !== after.length || after.some((dep, i) => !Object.is(dep, before[i]));

  const memo = (factory, deps) => {
    const index = cursor++;
    if (!slots[index] || changed(slots[index].deps, deps)) slots[index] = { deps, value: factory() };
    return slots[index].value;
  };

  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) {
        const slot = { value: typeof initial === 'function' ? initial() : initial };
        slot.set = (next) => {
          const value = typeof next === 'function' ? next(slot.value) : next;
          if (!Object.is(value, slot.value)) {
            slot.value = value;
            render();
          }
        };
        slots[index] = slot;
      }
      return [slots[index].value, slots[index].set];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(fn, deps) {
      const index = cursor++;
      if (!slots[index] || changed(slots[index].deps, deps)) pending.push({ index, fn, deps });
    },
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
  };

  function render() {
    if (running) {
      dirty = true;
      return;
    }
    running = true;
    try {
      do {
        dirty = false;
        cursor = 0;
        pending = [];
        globalThis.__HOOKS__ = hooks;
        handle.result = hook(props);
        handle.renders.push({ props, result: handle.result });
        for (const { index, fn, deps } of pending) {
          slots[index]?.cleanup?.();
          slots[index] = { deps };
          slots[index].cleanup = fn();
        }
      } while (dirty);
    } finally {
      running = false;
    }
  }

  render();
  handle.rerender = (nextProps) => {
    props = nextProps;
    handle.renders.length = 0;
    render();
  };
  handle.unmount = () => slots.forEach((slot) => slot?.cleanup?.());
  return handle;
}

/**
 * `respond(query)` answers each request; return a promise from `deferred()` to hold it open.
 * `query` is { table, action, filters, payload, rpc }.
 */
export function createSupabase(respond) {
  const log = [];
  const run = (query) => {
    log.push(query);
    return Promise.resolve(respond(query) ?? { data: [], error: null });
  };
  const from = (table) => {
    const query = { table, action: 'select', filters: {}, payload: undefined };
    const builder = new Proxy({}, {
      get(_target, key) {
        if (key === 'then') return (resolve, reject) => run(query).then(resolve, reject);
        return (...args) => {
          if (['insert', 'update', 'delete', 'upsert'].includes(key)) {
            query.action = key;
            query.payload = args[0];
          }
          if (['eq', 'in', 'lt'].includes(key)) query.filters[args[0]] = args[1];
          return builder;
        };
      },
    });
    return builder;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    log,
    from,
    rpc: (rpc, payload) => run({ rpc, payload, filters: {} }),
    channel: () => channel,
    removeChannel: () => {},
    storage: {
      from: (bucket) => ({
        remove: (paths) => run({ table: bucket, action: 'storage.remove', payload: paths, filters: {} }),
        upload: (path, body, options) =>
          run({ table: bucket, action: 'storage.upload', payload: { path, body, options }, filters: {} }),
        download: (path) => run({ table: bucket, action: 'storage.download', payload: path, filters: {} }),
        createSignedUrls: async () => ({ data: [], error: null }),
        createSignedUrl: async () => ({ data: null, error: null }),
      }),
    },
  };
}

export function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

export function stubBrowser() {
  const target = { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' };
  globalThis.window ??= target;
  globalThis.document ??= target;
}
