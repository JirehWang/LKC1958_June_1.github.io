const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadFirebaseSync(fetchImpl) {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'scratch_gas_sunday', 'FirebaseSync.js'),
    'utf8'
  );
  const cacheValues = new Map([['FB_ACCESS_TOKEN', 'cached-token']]);
  const context = {
    console,
    Date,
    JSON,
    LockService: {
      getScriptLock: () => ({
        waitLock() {},
        tryLock: () => true,
        releaseLock() {}
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: key => cacheValues.get(key) || null,
        put: (key, value) => cacheValues.set(key, value),
        remove: key => cacheValues.delete(key)
      })
    },
    UrlFetchApp: { fetch: fetchImpl },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => cacheValues.get(`property:${key}`) || null,
        setProperty: (key, value) => cacheValues.set(`property:${key}`, value),
        getProperties: () => Object.fromEntries(
          Array.from(cacheValues.entries())
            .filter(([key]) => key.startsWith('property:'))
            .map(([key, value]) => [key.slice('property:'.length), value])
        ),
        deleteProperty: key => cacheValues.delete(`property:${key}`)
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF_8' },
      base64Encode: value => Buffer.from(value, 'utf8').toString('base64')
    }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  context.__cacheValues = cacheValues;
  return context;
}

test('firebaseInvalidate removes multiple topics with one RTDB PATCH request', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });

  const result = context.firebaseInvalidate(['getGroups', 'getStats', 'getGroups']);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.method, 'patch');
  assert.deepEqual(JSON.parse(calls[0].options.payload), {
    getGroups: null,
    getStats: null
  });
  assert.equal(result.invalidatedCount, 2);
  assert.equal(result.mode, 'batch');
});

test('firebaseInvalidate falls back to individual deletes when batch request fails', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    if (options.method === 'patch') {
      return { getResponseCode: () => 500, getContentText: () => 'failure' };
    }
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });

  const result = context.firebaseInvalidate(['getGroups', 'getStats']);

  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(call => call.options.method), ['patch', 'delete', 'delete']);
  assert.equal(result.invalidatedCount, 2);
  assert.equal(result.mode, 'fallback');
});

test('firebaseCacheWriteThrough skips non-allowlisted PII topics without writing to RTDB', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });

  for (const topic of ['getGroups', 'getAllMembers', 'getAllGroupMembers', 'getStats']) {
    const result = context.firebaseCacheWriteThrough(topic, {}, {
      status: 'success', data: [{ name: '不應寫入 RTDB' }]
    });
    assert.equal(result.ok, true);
    assert.equal(result.skipped, true);
  }
  assert.equal(calls.length, 0);
});

test('successful getAttendanceSortIndex write-through creates a schemaVersion 2 entry with 90-day TTL', () => {
  const calls = [];
  const before = Date.now();
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });

  const payload = {
    status: 'success',
    data: { entries: [{ memberKey: 'm1', rank: 1, attendanceCount: 10 }] }
  };
  const result = context.firebaseCacheWriteThrough('getAttendanceSortIndex', {}, payload);

  assert.equal(result.ok, true);
  assert.equal(result.cacheRefreshPending, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.method, 'put');
  assert.match(calls[0].url, /\/cache\/getAttendanceSortIndex\/_default\.json$/);
  const entry = JSON.parse(calls[0].options.payload);
  assert.equal(entry.schemaVersion, 2);
  assert.equal(entry.generation, 1);
  assert.ok(entry.expiresAt >= before + (90 * 24 * 60 * 60 * 1000) - 5000);
  assert.deepEqual(entry.value.data.entries, [{ memberKey: 'm1', rank: 1, attendanceCount: 10 }]);
});

test('getDistrictsAndClusters write-through stores de-identified getPublicClusters without passcodes', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });

  const result = context.firebaseCacheWriteThrough('getDistrictsAndClusters', {}, {
    success: true,
    districts: [{ uuid: 'd1', name: '第一牧區' }],
    clusters: [{ uuid: 'c1', name: '喜樂小組群', districtUuid: 'd1', districtName: '第一牧區' }],
    groups: [{ name: '測試組', code: 'SECRET_CODE_123' }]
  });

  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/cache\/getPublicClusters\/_default\.json$/);
  const entry = JSON.parse(calls[0].options.payload);
  assert.equal(entry.value.groups, undefined);
  assert.doesNotMatch(calls[0].options.payload, /SECRET_CODE_123/);
  assert.deepEqual(entry.value.districts, [{ uuid: 'd1', name: '第一牧區' }]);
  assert.deepEqual(entry.value.clusters, [{ uuid: 'c1', name: '喜樂小組群', districtUuid: 'd1', districtName: '第一牧區' }]);
});

test('a slow pre-mutation read cannot publish over a newer generation', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  });
  const staleSnapshotRevision = context.firebaseCaptureCacheRevision('getAttendanceSortIndex');

  context.firebaseInvalidate(['getAttendanceSortIndex']);
  const stale = context.firebaseCacheWriteThrough('getAttendanceSortIndex', {}, {
    status: 'success', data: { entries: [{ memberKey: 'old', rank: 1, attendanceCount: 1 }] }
  }, staleSnapshotRevision);

  assert.equal(stale.ok, true);
  assert.equal(stale.stale, true);
  assert.equal(stale.cacheRefreshPending, true);
  assert.equal(calls.length, 1, 'stale payload must not issue an RTDB PUT');
  assert.equal(calls[0].options.method, 'patch');
  assert.match(
    context.__cacheValues.get('property:FB_CACHE_REFRESH_PENDING_getAttendanceSortIndex'),
    /stale source revision/
  );

  const latest = context.firebaseCacheWriteThrough('getAttendanceSortIndex', {}, {
    status: 'success', data: { entries: [{ memberKey: 'new', rank: 1, attendanceCount: 5 }] }
  }, context.firebaseCaptureCacheRevision('getAttendanceSortIndex'));
  assert.equal(latest.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.method, 'put');
  assert.deepEqual(JSON.parse(calls[1].options.payload).value.data.entries, [{ memberKey: 'new', rank: 1, attendanceCount: 5 }]);
  assert.equal(context.__cacheValues.has('property:FB_CACHE_REFRESH_PENDING_getAttendanceSortIndex'), false);
});

test('Firebase write-back failure is recorded and does not throw or perform a second read', () => {
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    return { getResponseCode: () => 500, getContentText: () => 'unavailable' };
  });

  const result = context.firebaseCacheWriteThrough('getAttendanceSortIndex', {}, {
    status: 'success', data: { entries: [] }
  });

  assert.equal(result.ok, false);
  assert.equal(result.cacheRefreshPending, true);
  assert.equal(calls.length, 1);
});

test('reconciliation retries only allowlisted failed topics and ignores expired or non-allowlisted markers', () => {
  let shouldFail = true;
  const calls = [];
  const context = loadFirebaseSync((url, options) => {
    calls.push({ url, options });
    const failed = shouldFail;
    shouldFail = false;
    return {
      getResponseCode: () => failed ? 500 : 200,
      getContentText: () => failed ? 'unavailable' : '{}'
    };
  });

  context.firebaseCacheWriteThrough('getAttendanceSortIndex', {}, { status: 'success', data: { entries: [] } });
  context.__cacheValues.set('property:FB_CACHE_REFRESH_PENDING_getGroups', JSON.stringify({
    topic: 'getGroups', updatedAt: Date.now(), error: 'non-allowlisted'
  }));
  context.__cacheValues.set('property:FB_CACHE_REFRESH_PENDING_expired', JSON.stringify({
    topic: 'getAttendanceSortIndex', updatedAt: Date.now() - (8 * 24 * 60 * 60 * 1000), error: 'old'
  }));

  const result = context.firebaseReconcilePendingTopics();

  assert.equal(result.attempted, 1);
  assert.equal(result.repaired, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.method, 'patch');
  assert.deepEqual(JSON.parse(calls[1].options.payload), { getAttendanceSortIndex: null });
});
