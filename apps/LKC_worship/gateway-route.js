(function (root) {
  'use strict';

  var gatewayBaseUrl = 'https://script.google.com/macros/s/AKfycbySKQ7JF7b1S_H7L2oPZJKOttGnEO_ZeAc8uTSd7xCCyRPa5SbL1e791BM0T0lJg33q/exec';

  root.GAS_GATEWAY_BASE_URL = gatewayBaseUrl;
  root.getGASProxyUrl = function (routeKey) {
    return gatewayBaseUrl + '?target=' + encodeURIComponent(routeKey);
  };
  root.GAS_URL = root.getGASProxyUrl('LKC_worship');
  root.AUTH_TOKEN = '';
})(window);

