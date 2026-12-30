const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const servicePath = path.join(
  __dirname,
  '..',
  'apps',
  'LKC_MasterSchedule',
  'calendar-supabase.js'
);
const serviceSource = fs.readFileSync(servicePath, 'utf8');

function createSupabaseHarness({ tables = {}, writeErrors = {} } = {}) {
  const ops = [];

  function clone(val) {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }

  function makeBuilder(table) {
    let mode = 'select';
    let payload = null;
    const filters = [];

    const builder = {
      select() {
        return builder;
      },
      order() {
        return builder;
      },
      gte() {
        return builder;
      },
      lte() {
        return builder;
      },
      in(col, vals) {
        const set = new Set(vals || []);
        filters.push(row => set.has(row[col]));
        return builder;
      },
      eq(col, val) {
        filters.push(row => row[col] === val);
        return builder;
      },
      single() {
        const rows = (tables[table] || []).filter(r => filters.every(fn => fn(r)));
        return Promise.resolve({ data: rows[0] ? clone(rows[0]) : null, error: null });
      },
      insert(data) {
        mode = 'insert';
        payload = clone(data);
        ops.push({ table, op: 'insert', payload });
        return builder;
      },
      upsert(data) {
        mode = 'upsert';
        payload = clone(data);
        ops.push({ table, op: 'upsert', payload });
        return builder;
      },
      update(data) {
        mode = 'update';
        payload = clone(data);
        ops.push({ table, op: 'update', payload });
        return builder;
      },
      delete() {
        mode = 'delete';
        ops.push({ table, op: 'delete' });
        return builder;
      },
      then(resolve, reject) {
        if (mode !== 'select' && writeErrors[table]) {
          return Promise.resolve({ data: null, error: writeErrors[table] }).then(resolve, reject);
        }
        const rows = (tables[table] || []).filter(r => filters.every(fn => fn(r)));
        return Promise.resolve({ data: clone(rows), error: null }).then(resolve, reject);
      }
    };
    return builder;
  }

  const fakeClient = {
    from(table) {
      return makeBuilder(table);
    }
  };

  const windowObj = {
    _SUPABASE_CONFIG: { url: 'https://example.supabase.co', anonKey: 'test-key' },
    supabase: {
      createClient() {
        return fakeClient;
      }
    }
  };

  const sandbox = {
    window: windowObj,
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Set,
    Map,
    String,
    Number,
    Boolean,
    Promise
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(serviceSource, sandbox);

  return { service: windowObj.CalendarSupabaseService, ops };
}

test('cal_getTypes and cal_getEvents resolve 3-state show_on_board inheritance', async () => {
  const { service } = createSupabaseHarness({
    tables: {
      calendar_types: [
        { type_id: 'root_mtg', parent_type_id: '', name: '會議', show_on_board: false },
        { type_id: 'sub_elder', parent_type_id: 'root_mtg', name: '長執會', show_on_board: null },
        { type_id: 'sub_special', parent_type_id: 'root_mtg', name: '年度會員大會', show_on_board: true },
        { type_id: 'root_prayer', parent_type_id: '', name: '晚間禱告會', show_on_board: null }
      ],
      calendar_fields: [],
      calendar_event_values: [],
      calendar_events: [
        { event_id: 'ev1', type_id: 'sub_elder', date: '2027-01-05', title: '長執會', show_on_board: null },
        { event_id: 'ev2', type_id: 'sub_elder', date: '2027-01-06', title: '公開長執會', show_on_board: true },
        { event_id: 'ev3', type_id: 'sub_special', date: '2027-01-07', title: '會員大會', show_on_board: null },
        { event_id: 'ev4', type_id: 'root_prayer', date: '2027-01-08', title: '禱告會', show_on_board: false }
      ]
    }
  });

  const typesRes = await service.cal_getTypes();
  const typesById = Object.fromEntries(typesRes.data.flat.map(t => [t.typeId, t]));
  assert.equal(typesById.root_mtg.showOnBoard, false);
  assert.equal(typesById.root_mtg.effectiveShowOnBoard, false);
  assert.equal(typesById.root_mtg.boardVisibilitySource, 'type');

  assert.equal(typesById.sub_elder.showOnBoard, null);
  assert.equal(typesById.sub_elder.effectiveShowOnBoard, false);
  assert.equal(typesById.sub_elder.boardVisibilitySource, 'parent');

  assert.equal(typesById.sub_special.showOnBoard, true);
  assert.equal(typesById.sub_special.effectiveShowOnBoard, true);
  assert.equal(typesById.sub_special.boardVisibilitySource, 'type');

  assert.equal(typesById.root_prayer.showOnBoard, null);
  assert.equal(typesById.root_prayer.effectiveShowOnBoard, true);
  assert.equal(typesById.root_prayer.boardVisibilitySource, 'default');

  const eventsRes = await service.cal_getEvents({ startDate: '2027-01-01', endDate: '2027-01-31' });
  const evById = Object.fromEntries(eventsRes.data.map(e => [e.eventId, e]));
  assert.equal(evById.ev1.showOnBoard, null);
  assert.equal(evById.ev1.effectiveShowOnBoard, false);
  assert.equal(evById.ev1.boardVisibilitySource, 'parent');

  assert.equal(evById.ev2.showOnBoard, true);
  assert.equal(evById.ev2.effectiveShowOnBoard, true);
  assert.equal(evById.ev2.typeEffectiveShowOnBoard, false);
  assert.equal(evById.ev2.boardVisibilitySource, 'event');

  assert.equal(evById.ev3.showOnBoard, null);
  assert.equal(evById.ev3.effectiveShowOnBoard, true);
  assert.equal(evById.ev3.boardVisibilitySource, 'type');

  assert.equal(evById.ev4.showOnBoard, false);
  assert.equal(evById.ev4.effectiveShowOnBoard, false);
  assert.equal(evById.ev4.boardVisibilitySource, 'event');
});

test('selective writes omit show_on_board when unchanged and write null on explicit reset', async () => {
  const { service, ops } = createSupabaseHarness({ tables: {} });

  // Omitted during eventDrop-style update -> show_on_board untouched
  await service.cal_updateEvent({ eventId: 'ev1', date: '2027-01-12', title: '改期' });
  assert.equal(Object.prototype.hasOwnProperty.call(ops[0].payload, 'show_on_board'), false);

  // Explicit false -> writes false
  await service.cal_updateEvent({ eventId: 'ev1', showOnBoard: false });
  assert.equal(ops[1].payload.show_on_board, false);

  // Explicit null (reset to inherit) -> writes null
  await service.cal_updateEvent({ eventId: 'ev1', showOnBoard: null });
  assert.equal(Object.prototype.hasOwnProperty.call(ops[2].payload, 'show_on_board'), true);
  assert.equal(ops[2].payload.show_on_board, null);

  // Batch with mixed specified/unspecified keeps keys aligned
  await service.cal_addEventsBatch({
    events: [
      { typeId: 'sub_elder', date: '2027-01-10', title: 'A', showOnBoard: false },
      { typeId: 'sub_elder', date: '2027-01-17', title: 'B' }
    ]
  });
  const batchRows = ops[3].payload;
  assert.equal(batchRows[0].show_on_board, false);
  assert.equal(Object.prototype.hasOwnProperty.call(batchRows[1], 'show_on_board'), true);
  assert.equal(batchRows[1].show_on_board, null);

  // Unspecified type update leaves show_on_board out
  await service.cal_updateType({ typeId: 'sub_elder', name: '長執會' });
  assert.equal(Object.prototype.hasOwnProperty.call(ops[4].payload, 'show_on_board'), false);
});

test('missing show_on_board column produces clear migration guidance error on write', async () => {
  const { service } = createSupabaseHarness({
    writeErrors: {
      calendar_types: { code: 'PGRST204', message: "Could not find the 'show_on_board' column of 'calendar_types' in the schema cache" },
      calendar_events: { code: '42703', message: 'column calendar_events.show_on_board does not exist' }
    }
  });

  await assert.rejects(
    () => service.cal_updateType({ typeId: 'sub_elder', showOnBoard: false }),
    /supabase\/calendar_board_visibility\.sql/
  );
  await assert.rejects(
    () => service.cal_updateEvent({ eventId: 'ev1', showOnBoard: true }),
    /supabase\/calendar_board_visibility\.sql/
  );
});
