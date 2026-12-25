var LKC_SHARED_TOKEN_VERIFIER_URL = 'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec';
var LKC_SHARED_TOKEN_CACHE_SECONDS = 600;

function isValidSharedGasToken_(token) {
  var value = String(token || '').trim();
  if (!value) return false;

  try {
    var digestBytes = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      value,
      Utilities.Charset.UTF_8
    );
    var digest = digestBytes.map(function(byte) {
      return ((byte + 256) % 256).toString(16).padStart(2, '0');
    }).join('');
    var cache = CacheService.getScriptCache();
    var cacheKey = 'lkc-shared-token-valid:' + digest;
    if (cache.get(cacheKey) === '1') return true;

    var response = UrlFetchApp.fetch(LKC_SHARED_TOKEN_VERIFIER_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        action: '__gas_gateway_verify_token',
        token: value
      }),
      muteHttpExceptions: true
    });
    var result = JSON.parse(response.getContentText() || '{}');
    if (result && result.authorized === true) {
      cache.put(cacheKey, '1', LKC_SHARED_TOKEN_CACHE_SECONDS);
      return true;
    }
  } catch (error) {
    console.warn('[LKC Gateway] Shared token verification unavailable');
  }

  return false;
}
