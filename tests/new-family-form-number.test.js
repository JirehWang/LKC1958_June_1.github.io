const test = require('node:test');
const assert = require('node:assert/strict');

const { NewFamilySupabaseService } = require('../apps/LKC_NewFamily/new-family-supabase.js');

function createMockSupabase(existingFormNumbers = []) {
  const inserted = [];
  const client = {
    from: () => ({
      select: (col) => {
        if (col === 'form_number') {
          return {
            like: async (_field, prefixPattern) => {
              const prefix = prefixPattern.replace(/%$/, '');
              return {
                data: existingFormNumbers
                  .filter(fn => fn.startsWith(prefix))
                  .map(fn => ({ form_number: fn }))
              };
            }
          };
        }
        return {
          not: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: { row_number: 10 } })
              })
            })
          })
        };
      },
      upsert: async (record) => {
        inserted.push(record);
        return { error: null };
      }
    })
  };
  return { client, inserted };
}

test('submitNewFamily 表單號生成：聯合使用代碼 0', async () => {
  const { client, inserted } = createMockSupabase(['20261206001']);
  global.window = { _supabase: client };

  const res = await NewFamilySupabaseService.submitNewFamily({
    '姓名': '測試聯合',
    '聚會別': '聯合',
    '首次來訪日': '2026-12-06'
  });

  assert.equal(res.success, true);
  assert.equal(res.formNumber, '20261206002');
  assert.equal(inserted[0].form_number, '20261206002');
});

test('submitNewFamily 表單號生成：台語 1、華語 2、學青 3', async () => {
  const cases = [
    { name: '測試台語', service: '台語', expected: '20261206101' },
    { name: '測試華語', service: '華語', expected: '20261206201' },
    { name: '測試學青', service: '學青', expected: '20261206301' }
  ];

  for (const c of cases) {
    const { client } = createMockSupabase();
    global.window = { _supabase: client };

    const res = await NewFamilySupabaseService.submitNewFamily({
      '姓名': c.name,
      '聚會別': c.service,
      '首次來訪日': '2026-12-06'
    });

    assert.equal(res.formNumber, c.expected);
  }
});
