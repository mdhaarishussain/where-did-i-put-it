#!/usr/bin/env -S node --no-warnings
// wdip: the command the OpenClaw agent runs for Where Did I Put It.
// Every command prints one JSON object, so the agent can read the result and reply in plain words.
// Exit code 0 = done, 1 = a message for the person (ok: false), 2 = something broke.

import { Store, UserError, homeDir } from './store.mjs';

const COMMANDS = {
  save: 'save --item NAME --place PLACE [--photo PATH] [--note TEXT] [--alias WORD]... [--by NAME]',
  find: 'find QUESTION            e.g. find "where is my passport"',
  in: 'in PLACE                 e.g. in "loft"  (everything kept there)',
  move: 'move --item NAME --place PLACE [--photo PATH] [--by NAME]',
  lend: 'lend --item NAME --to PERSON [--days 14] [--by NAME]',
  returned: 'returned --item NAME [--place PLACE]',
  due: 'due [--mark]             overdue lends, for the daily reminder job',
  rename: 'rename --item NAME --to NEW_NAME',
  alias: 'alias --item NAME --alias WORD [--alias WORD]...',
  history: 'history --item NAME',
  undo: 'undo                     reverse the last change',
  list: 'list',
  stats: 'stats',
  export: 'export                   everything as JSON (photos stay in the photos folder)',
  forget: 'forget --item NAME --confirm',
  serve: 'serve [--port 4747]      read-only gallery on this computer only',
};

function parse(argv) {
  const [cmd, ...rest] = argv;
  const opts = { _: [], alias: [] };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      let [key, inline] = a.slice(2).split(/=(.*)/s);
      let value = inline;
      if (value === undefined) {
        const next = rest[i + 1];
        value = next === undefined || next.startsWith('--') ? true : (i++, next);
      }
      if (key === 'alias') opts.alias.push(value);
      else opts[key] = value;
    } else opts._.push(a);
  }
  return { cmd: cmd?.toLowerCase(), opts };
}

const str = (v) => (typeof v === 'string' ? v : undefined);

function out(obj, code = 0) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  process.exitCode = code;
}

export function ago(iso, now = Date.now()) {
  const days = Math.floor((now - Date.parse(iso)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

function describe(item, now) {
  if (!item) return null;
  return {
    name: item.name,
    place: item.place,
    room: item.room || undefined,
    photo: item.photo,
    notes: item.notes || undefined,
    savedBy: item.savedBy || undefined,
    lastUpdated: item.updatedAt,
    lastUpdatedAgo: ago(item.updatedAt, now),
    lentTo: item.lentTo ? { ...item.lentTo, lentAgo: ago(item.lentTo.lentAt, now), overdue: Boolean(item.lentTo.dueAt && Date.parse(item.lentTo.dueAt) <= now) } : undefined,
  };
}

async function main() {
  const { cmd, opts } = parse(process.argv.slice(2));
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    return out({ ok: true, home: homeDir(), commands: COMMANDS });
  }
  if (cmd === 'serve') {
    const { serve } = await import('./serve.mjs');
    return serve({ port: Number(opts.port) || 4747 });
  }

  let store;
  try {
    store = new Store();
    const now = store.now().getTime();
    const d = (i) => describe(i, now);
    const query = () => (opts._.join(' ') || str(opts.item) || '').trim();
    switch (cmd) {
      case 'save': {
        const r = store.save({ name: opts.item, place: opts.place, photo: str(opts.photo), notes: str(opts.note) ?? '', aliases: opts.alias, by: str(opts.by) ?? '' });
        return out({ ok: true, action: r.updated ? 'moved' : 'saved', item: d(r.item), previousPlace: r.previousPlace });
      }
      case 'find':
      case 'where': {
        const q = query();
        if (!q) throw new UserError('What are you looking for?');
        const hits = store.find(q, { limit: Number(opts.limit) || 3 });
        if (hits.length === 0) return out({ ok: true, found: false, query: q, message: `Nothing saved matches "${q}".` });
        const close = hits.length > 1 && hits[1].score >= hits[0].score * 0.8;
        const weak = hits[0].matchedOn !== 'name';
        return out({ ok: true, found: true, query: q, best: d(hits[0].item), matchedOn: hits[0].matchedOn, unsure: close || weak || undefined, alsoPossible: hits.slice(1).map((h) => ({ name: h.item.name, place: h.item.place })) });
      }
      case 'in': {
        const q = query() || str(opts.place) || '';
        if (!q) throw new UserError('Which place do you mean?');
        const hits = store.inPlace(q);
        return out({ ok: true, place: q, count: hits.length, items: hits.map((h) => ({ name: h.item.name, place: h.item.place, photo: h.item.photo })) });
      }
      case 'move': {
        const r = store.move({ name: opts.item, place: opts.place, photo: str(opts.photo), by: str(opts.by) ?? '' });
        return out({ ok: true, action: 'moved', item: d(r.item), previousPlace: r.previousPlace });
      }
      case 'lend': {
        const r = store.lend({ name: opts.item, to: opts.to, days: opts.days, by: str(opts.by) ?? '' });
        return out({ ok: true, action: 'lent', item: d(r.item) });
      }
      case 'returned':
      case 'return': {
        const r = store.returned({ name: opts.item, place: opts.place, by: str(opts.by) ?? '' });
        return out({ ok: true, action: 'returned', from: r.from, item: d(r.item) });
      }
      case 'due':
        return out({ ok: true, overdue: store.due({ markReminded: Boolean(opts.mark) }) });
      case 'rename': {
        const r = store.rename({ name: opts.item, to: opts.to });
        return out({ ok: true, action: 'renamed', from: r.from, item: d(r.item) });
      }
      case 'alias': {
        const item = store.resolve(opts.item);
        const words = opts.alias.filter((a) => typeof a === 'string');
        if (!words.length) throw new UserError('What other name should I know it by?');
        store.addAliases(item.id, words);
        return out({ ok: true, action: 'aliased', item: d(store.get(item.id)), aliases: store.get(item.id).aliases });
      }
      case 'history': {
        const item = store.resolve(query());
        return out({ ok: true, item: item.name, places: store.history(item.id).map((h) => ({ ...h, ago: ago(h.at, now) })) });
      }
      case 'undo':
        return out({ ok: true, ...store.undo() });
      case 'list': {
        const all = store.all();
        return out({ ok: true, count: all.length, items: all.map(d) });
      }
      case 'stats':
        return out({ ok: true, ...store.stats() });
      case 'export':
        return out({ ok: true, ...store.export() });
      case 'forget': {
        if (!opts.confirm) throw new UserError('Forgetting deletes the item and its history for good. Run again with --confirm once the person has said yes.');
        return out({ ok: true, ...store.forget(opts.item) });
      }
      default:
        throw new UserError(`Unknown command "${cmd}". Try: ${Object.keys(COMMANDS).join(', ')}.`);
    }
  } catch (e) {
    if (e instanceof UserError) return out({ ok: false, message: e.message, code: e.code }, 1);
    return out({ ok: false, error: true, message: `Something went wrong on my side: ${e.message}` }, 2);
  } finally {
    store?.close();
  }
}

main();
