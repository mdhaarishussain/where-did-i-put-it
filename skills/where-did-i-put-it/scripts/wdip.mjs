#!/usr/bin/env -S node --no-warnings
// wdip: the command the OpenClaw agent runs for Where Did I Put It.
// Every command prints one JSON object, so the agent can read the result and reply in plain words.
//
//   wdip save --item "passport" --place "blue file, top shelf, bedroom cupboard" [--photo PATH] [--note TEXT] [--alias WORD]... [--by NAME]
//   wdip find "where's my passport"
//   wdip move --item "passport" --place "office drawer" [--photo PATH] [--by NAME]
//   wdip lend --item "drill" --to "Ravi" [--days 14] [--by NAME]
//   wdip returned --item "drill" [--place "tool box"]
//   wdip due [--mark]          lends past their due date (for the daily reminder job)
//   wdip history --item "passport"
//   wdip list
//   wdip forget --item "old phone" --confirm
//   wdip serve [--port 4747]   open the read-only gallery on this computer only

import { Store, UserError, homeDir } from './store.mjs';

function parse(argv) {
  const [cmd, ...rest] = argv;
  const opts = { _: [], alias: [] };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = rest[i + 1];
      const value = next === undefined || next.startsWith('--') ? true : (i++, next);
      if (key === 'alias') opts.alias.push(value);
      else opts[key] = value;
    } else opts._.push(a);
  }
  return { cmd, opts };
}

function out(obj, code = 0) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  process.exitCode = code;
}

function describe(item) {
  if (!item) return null;
  return {
    name: item.name,
    place: item.place,
    photo: item.photo,
    notes: item.notes || undefined,
    savedBy: item.savedBy || undefined,
    lastUpdated: item.updatedAt,
    lentTo: item.lentTo || undefined,
  };
}

async function main() {
  const { cmd, opts } = parse(process.argv.slice(2));
  if (!cmd || cmd === 'help' || cmd === '--help') {
    return out({ ok: true, usage: 'save | find | move | lend | returned | due | history | list | forget | serve', home: homeDir() });
  }
  if (cmd === 'serve') {
    const { serve } = await import('./serve.mjs');
    return serve({ port: Number(opts.port) || 4747 });
  }

  const store = new Store();
  try {
    switch (cmd) {
      case 'save': {
        const r = store.save({
          name: opts.item,
          place: opts.place,
          photo: opts.photo,
          notes: typeof opts.note === 'string' ? opts.note : '',
          aliases: opts.alias.filter((a) => typeof a === 'string'),
          by: typeof opts.by === 'string' ? opts.by : '',
        });
        return out({ ok: true, action: r.updated ? 'moved' : 'saved', item: describe(r.item), previousPlace: r.previousPlace });
      }
      case 'find': {
        const q = opts._.join(' ') || opts.item;
        const hits = store.find(q, { limit: Number(opts.limit) || 3 });
        if (hits.length === 0) return out({ ok: true, found: false, query: q, message: `Nothing saved matches "${q}".` });
        return out({
          ok: true,
          found: true,
          query: q,
          best: describe(hits[0].item),
          alsoPossible: hits.slice(1).map((h) => ({ name: h.item.name, place: h.item.place })),
        });
      }
      case 'move': {
        const r = store.move({ name: opts.item, place: opts.place, photo: opts.photo, by: opts.by || '' });
        return out({ ok: true, action: 'moved', item: describe(r.item), previousPlace: r.previousPlace });
      }
      case 'lend': {
        const r = store.lend({ name: opts.item, to: opts.to, days: opts.days ?? 14, by: opts.by || '' });
        return out({ ok: true, action: 'lent', item: describe(r.item) });
      }
      case 'returned': {
        const r = store.returned({ name: opts.item, place: opts.place });
        return out({ ok: true, action: 'returned', from: r.from, item: describe(r.item) });
      }
      case 'due':
        return out({ ok: true, overdue: store.due({ markReminded: Boolean(opts.mark) }) });
      case 'history': {
        const item = store.resolve(opts.item || opts._.join(' '));
        return out({ ok: true, item: item.name, places: store.history(item.id) });
      }
      case 'list':
        return out({ ok: true, count: store.all().length, items: store.all().map(describe) });
      case 'forget': {
        if (!opts.confirm) throw new UserError('Forgetting deletes the item and its history. Run again with --confirm.');
        return out({ ok: true, ...store.forget(opts.item) });
      }
      default:
        throw new UserError(`Unknown command "${cmd}".`);
    }
  } catch (e) {
    if (e instanceof UserError) return out({ ok: false, message: e.message }, 1);
    throw e;
  } finally {
    store.close();
  }
}

main();
