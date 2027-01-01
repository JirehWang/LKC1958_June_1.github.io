const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {plan,cutoff} = require('../scripts/sync-worship-songs.js');

test('Taipei rolling year includes the boundary, leap day and future rows, never cold rows', () => {
  assert.equal(cutoff(new Date('2026-12-31T16:00:00Z')), '2026-01-01');
  assert.equal(cutoff(new Date('2028-02-29T05:00:00Z')), '2027-02-28');
  const rows = ['2025-12-31','2026-01-01','2027-03-01'].map(date => ({date,songs:'A'}));
  assert.deepEqual(plan(rows,[],'2026-01-01').writes.map(r=>r.day),['2026-01-01','2027-03-01']);
});

test('mirror keeps other services, clears explicit blanks, skips ambiguous matches and is idempotent', () => {
  const row = {date:'2027-01-03',meeting_name:'華語',songs:'',song_links:'https://example.org/a\nhttps://example.org/b'};
  const entry = {day:row.date,name:'華語',songs:'A',links:''};
  const other = {...entry,name:'台語'};
  const preview = entries => plan([row],entries,'2026-01-01');
  assert.deepEqual(preview([other,entry]).writes[0].changes,{songs:'',links:row.song_links});
  assert.deepEqual(preview([other]).conflicts,[row.date]);
  assert.equal(preview([other,{...entry,songs:'',links:row.song_links}]).writes.length,0);
});

function load(file) {
  const ctx = vm.createContext({window:{}, URL, document:{readyState:'loading',addEventListener(){}}});
  const src = fs.readFileSync(path.join(__dirname,'../apps/LKC_worship',file),'utf8');
  vm.runInContext(src.replace('window.WorshipSupabaseService = WorshipSupabaseService;',
    'window.pick = worshipNamedEvent; window.events = worshipCalendarEvents;'),ctx);
  return ctx;
}

test('board pairs by position, shares a single URL and ignores unsafe schemes', () => {
  const ctx = load('script.js');
  const links = songLinks => Array.from(ctx.worshipSongItems({敬拜曲目:'A、B、C',songLinks}),x=>x.href);
  const a = 'https://example.org/a', b = 'https://example.org/b';
  assert.deepEqual(links(a),[a,a,a]);
  assert.deepEqual(links(a+'\n'+b),[a,b,'']);
  assert.deepEqual(links('javascript:alert(1)'),['','','']);
});

test('calendar excludes committee meetings, keeps sermon and uses only worship title events', () => {
  const {events,pick} = load('worship-supabase.js').window;
  const types = [{type_id:'m',name:'會議'},{type_id:'x',name:'小會',parent_type_id:'m'},
    {type_id:'n',name:'聚會名稱'},{type_id:'s',name:'講道資訊'},{type_id:'c',parent_type_id:'s',name:'華語'}];
  const rows = [{type_id:'x',title:'小會'},{type_id:'c',title:'講道'},{type_id:'n',title:'主日禮拜'}];
  assert.deepEqual(Array.from(events(types,rows),e=>e.type_id),['c','n']);
  assert.equal(pick(types,rows,{},'小會').title,'主日禮拜');
  assert.equal(pick(types,rows.slice(0,2),{},'小會'),null);
});
