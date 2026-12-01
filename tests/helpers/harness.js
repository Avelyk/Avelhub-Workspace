import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * A tiny in-memory stand-in for the subset of the Supabase JS client used by
 * this site. It intentionally mirrors the chainable query builder so the real
 * page scripts run unchanged.
 */
export function createSupabaseMock(options = {}) {
  const hasSessionOption = Object.prototype.hasOwnProperty.call(options, 'session');
  const user = options.user ?? null;
  const activeSession = hasSessionOption ? options.session : user ? { user } : null;
  const activeUser = user ?? activeSession?.user ?? null;

  const db = JSON.parse(JSON.stringify(options.tables ?? {}));
  const rpcHandlers = options.rpc ?? {};
  const calls = {
    rpc: [],
    signInWithPassword: [],
    signUp: [],
    signOut: 0,
    uploads: [],
    queries: [],
  };

  let idCounter = 0;
  const nextId = (table) => `${table}-mock-${++idCounter}`;

  const matchesFilters = (row, filters) =>
    filters.every(([column, value]) => row[column] === value);

  function execute(table, state) {
    const rows = (db[table] ??= []);
    calls.queries.push({
      table,
      action: state.action,
      filters: state.filters.map(([column, value]) => ({ column, value })),
      payload: state.payload,
    });

    if (state.action === 'select') {
      let data = rows.filter((row) => matchesFilters(row, state.filters));

      for (const { column, ascending } of state.orders) {
        data = [...data].sort((a, b) => {
          if (a[column] === b[column]) return 0;
          const comparison = a[column] > b[column] ? 1 : -1;
          return ascending ? comparison : -comparison;
        });
      }

      if (state.mode === 'single' || state.mode === 'maybeSingle') {
        return { data: data[0] ?? null, error: null };
      }
      return { data: JSON.parse(JSON.stringify(data)), error: null };
    }

    if (state.action === 'insert') {
      const items = Array.isArray(state.payload) ? state.payload : [state.payload];
      const inserted = items.map((item) => {
        const row = { ...item };
        if (row.id == null) row.id = nextId(table);
        if (row.created_at == null) row.created_at = new Date().toISOString();
        rows.push(row);
        return row;
      });
      return { data: inserted, error: null };
    }

    if (state.action === 'update') {
      const updated = [];
      for (const row of rows) {
        if (matchesFilters(row, state.filters)) {
          Object.assign(row, state.payload);
          updated.push(row);
        }
      }
      return { data: updated, error: null };
    }

    if (state.action === 'delete') {
      const removed = [];
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        if (matchesFilters(rows[index], state.filters)) {
          removed.push(...rows.splice(index, 1));
        }
      }
      return { data: removed, error: null };
    }

    if (state.action === 'upsert') {
      const items = Array.isArray(state.payload) ? state.payload : [state.payload];
      const conflictColumns = state.options?.onConflict
        ?.split(',')
        .map((column) => column.trim())
        .filter(Boolean);

      const upserted = items.map((item) => {
        let existing;
        if (conflictColumns?.length) {
          existing = rows.find((row) =>
            conflictColumns.every((column) => row[column] === item[column]),
          );
        } else if (item.id != null) {
          existing = rows.find((row) => row.id === item.id);
        }

        if (existing) {
          Object.assign(existing, item);
          return existing;
        }

        const row = { ...item };
        if (row.id == null) row.id = nextId(table);
        if (row.created_at == null) row.created_at = new Date().toISOString();
        rows.push(row);
        return row;
      });
      return { data: upserted, error: null };
    }

    throw new Error(`Unsupported mock query action: ${state.action}`);
  }

  function from(table) {
    const state = {
      action: 'select',
      filters: [],
      orders: [],
      payload: undefined,
      options: undefined,
      mode: null,
    };

    const builder = {
      select() {
        return builder;
      },
      insert(payload) {
        state.action = 'insert';
        state.payload = payload;
        return builder;
      },
      update(payload) {
        state.action = 'update';
        state.payload = payload;
        return builder;
      },
      upsert(payload, upsertOptions) {
        state.action = 'upsert';
        state.payload = payload;
        state.options = upsertOptions;
        return builder;
      },
      delete() {
        state.action = 'delete';
        return builder;
      },
      eq(column, value) {
        state.filters.push([column, value]);
        return builder;
      },
      order(column, orderOptions = {}) {
        state.orders.push({ column, ascending: orderOptions.ascending !== false });
        return builder;
      },
      single() {
        state.mode = 'single';
        return builder;
      },
      maybeSingle() {
        state.mode = 'maybeSingle';
        return builder;
      },
      then(resolve, reject) {
        return Promise.resolve()
          .then(() => execute(table, state))
          .then(resolve, reject);
      },
      catch(onRejected) {
        return builder.then(undefined, onRejected);
      },
    };

    return builder;
  }

  async function rpc(name, args) {
    calls.rpc.push({ name, args });
    const handler = rpcHandlers[name];
    if (typeof handler === 'function') return handler(args);
    if (handler !== undefined) return handler;
    return { data: null, error: { message: `No mock for RPC ${name}` } };
  }

  const auth = {
    async getSession() {
      return { data: { session: activeSession }, error: null };
    },
    async getUser() {
      return { data: { user: activeUser }, error: null };
    },
    async signInWithPassword(credentials) {
      calls.signInWithPassword.push(credentials);
      if (options.signInResult) return options.signInResult;
      return { data: { user: activeUser, session: activeSession }, error: null };
    },
    async signUp(payload) {
      calls.signUp.push(payload);
      if (options.signUpResult) return options.signUpResult;
      return { data: { user: activeUser, session: activeSession }, error: null };
    },
    async signOut() {
      calls.signOut += 1;
      return { error: null };
    },
  };

  const storage = {
    from(bucket) {
      return {
        async upload(filePath, file) {
          calls.uploads.push({ bucket, filePath, file });
          return { data: { path: filePath }, error: null };
        },
        getPublicUrl(filePath) {
          return {
            data: {
              publicUrl: `https://mock.supabase.co/storage/v1/object/public/${bucket}/${filePath}`,
            },
          };
        },
      };
    },
  };

  function channel() {
    const instance = {
      on() {
        return instance;
      },
      subscribe() {
        return instance;
      },
      unsubscribe() {
        return instance;
      },
    };
    return instance;
  }

  return {
    db,
    calls,
    auth,
    storage,
    from,
    rpc,
    channel,
  };
}

const EXTERNAL_SCRIPT_TAG =
  /<script\b[^>]*\bsrc\s*=\s*["'][^"']*["'][^>]*>\s*<\/script>/gi;
const SCRIPT_TAG = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const SCRIPT_SRC = /\bsrc\s*=\s*["']([^"']+)["']/i;

/**
 * Resolve a `<script src>` to a file inside the repo. Returns null for network
 * scripts (absolute URLs or protocol-relative URLs).
 */
function resolveLocalScript(src, pagePath) {
  if (/^(?:[a-z]+:)?\/\//i.test(src)) return null;
  if (src.startsWith('/')) return path.join(ROOT, src.slice(1));
  return path.resolve(path.dirname(pagePath), src);
}

export async function flush(times = 8) {
  for (let index = 0; index < times; index += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/**
 * Load a real page from disk into jsdom, replace its network scripts with the
 * provided Supabase mock, and run the page's inline scripts plus every local
 * `<script src>` in document order.
 */
export async function loadPage(relativePath, options = {}) {
  const {
    supabase,
    url = `https://avelhub.test/${relativePath}`,
    settle = 8,
  } = options;

  const filePath = path.join(ROOT, relativePath);
  const html = fs.readFileSync(filePath, 'utf8');

  // Collect local scripts before stripping the tags; network scripts (the
  // Supabase CDN) are skipped and replaced by the mock below.
  const localScripts = [];
  SCRIPT_TAG.lastIndex = 0;
  let scriptMatch;
  while ((scriptMatch = SCRIPT_TAG.exec(html)) !== null) {
    const src = SCRIPT_SRC.exec(scriptMatch[1])?.[1];
    if (!src) continue;
    const resolved = resolveLocalScript(src, filePath);
    if (!resolved) continue;
    localScripts.push({ src, path: resolved });
  }

  const withoutExternalScripts = html.replace(EXTERNAL_SCRIPT_TAG, '');

  const inlineScripts = [];
  const inlineScriptTag = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = inlineScriptTag.exec(withoutExternalScripts)) !== null) {
    inlineScripts.push(match[1]);
  }

  const virtualConsole = new VirtualConsole();
  const pageErrors = [];
  virtualConsole.on('jsdomError', (error) => {
    pageErrors.push(error);
  });

  const dom = new JSDOM(withoutExternalScripts, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;

  window.__navigations = [];
  window.__navigate = (destination) => {
    window.__navigations.push(String(destination));
  };
  window.alert = () => {};
  window.confirm = () => true;

  if (supabase) {
    window.supabase = { createClient: () => supabase };
  }

  const evaluate = (code, label) => {
    const transformed = code.replace(
      /window\.location\.href\s*=\s*([^;\n]+);/g,
      (_, destination) => `window.__navigate(${destination});`,
    );
    try {
      window.eval(`${transformed}\n//# sourceURL=${label.replace(/\s+/g, '_')}`);
    } catch (error) {
      throw new Error(`Failed evaluating ${label}: ${error.stack ?? error.message}`);
    }
  };

  let contentLoaded = false;
  window.document.addEventListener('DOMContentLoaded', () => {
    contentLoaded = true;
  });

  inlineScripts.forEach((script, index) => {
    evaluate(script, `${relativePath} inline script #${index + 1}`);
  });

  localScripts.forEach(({ src, path: scriptPath }) => {
    evaluate(fs.readFileSync(scriptPath, 'utf8'), src);
  });

  if (!contentLoaded) {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 200);
      window.document.addEventListener(
        'DOMContentLoaded',
        () => {
          clearTimeout(timeout);
          resolve();
        },
        { once: true },
      );
    });
  }

  if (!contentLoaded) {
    window.document.dispatchEvent(
      new window.Event('DOMContentLoaded', { bubbles: true }),
    );
  }

  await flush(settle);

  if (pageErrors.length > 0) {
    throw new Error(
      `Unexpected page error(s):\n${pageErrors
        .map((error) => error.stack ?? error.message)
        .join('\n')}`,
    );
  }

  return { dom, window, document: window.document, supabase, errors: pageErrors };
}

export function submit(window, element) {
  element.dispatchEvent(
    new window.Event('submit', { bubbles: true, cancelable: true }),
  );
}

export function change(window, element) {
  element.dispatchEvent(new window.Event('change', { bubbles: true }));
}

export function click(window, element) {
  element.dispatchEvent(
    new window.MouseEvent('click', { bubbles: true, cancelable: true }),
  );
}
