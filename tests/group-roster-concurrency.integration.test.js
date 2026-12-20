const test = require('node:test');
const assert = require('node:assert/strict');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const execFileAsync = promisify(execFile);

async function sql(statement) {
  const result = await execFileAsync('docker', ['exec', 'codex-lkc-group-test', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-At', '-c', statement]);
  return result.stdout.trim();
}

test('concurrent roster replacements never produce a mixed roster', async () => {
  const rosterA = JSON.stringify([{uid:'A1',name:'A1'}, {uid:'A2',name:'A2'}]);
  const rosterB = JSON.stringify([{uid:'B1',name:'B1'}, {uid:'B2',name:'B2'}]);
  await Promise.all([
    sql(`SELECT public.lkc_replace_group_members_v1('A組', '${rosterA}'::jsonb, false)`),
    sql(`SELECT public.lkc_replace_group_members_v1('A組', '${rosterB}'::jsonb, false)`)
  ]);
  const actual = await sql("SELECT string_agg(uid, ',' ORDER BY uid) FROM public.group_members WHERE group_name='A組'");
  assert.ok(actual === 'A1,A2' || actual === 'B1,B2', `mixed roster: ${actual}`);
});
