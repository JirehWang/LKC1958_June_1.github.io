(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModernDialog = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STYLE_ID = 'lkc-modern-dialog-styles';

  function injectStyles(doc) {
    if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
    var style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      'dialog.lkc-modern-dialog {',
      '  border: 1px solid rgba(15, 23, 42, 0.12);',
      '  border-radius: 16px;',
      '  padding: 20px 22px 18px;',
      '  max-width: min(420px, calc(100vw - 32px));',
      '  width: 100%;',
      '  background: #ffffff;',
      '  color: #1e293b;',
      '  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.22);',
      '  font-family: "Microsoft JhengHei", system-ui, -apple-system, sans-serif;',
      '  overscroll-behavior: contain;',
      '  opacity: 0;',
      '  transform: translateY(8px) scale(0.98);',
      '  transition: opacity 0.18s ease, transform 0.18s ease, display 0.18s allow-discrete, overlay 0.18s allow-discrete;',
      '}',
      'dialog.lkc-modern-dialog[open] {',
      '  opacity: 1;',
      '  transform: translateY(0) scale(1);',
      '}',
      '@starting-style {',
      '  dialog.lkc-modern-dialog[open] {',
      '    opacity: 0;',
      '    transform: translateY(8px) scale(0.98);',
      '  }',
      '}',
      'dialog.lkc-modern-dialog::backdrop {',
      '  background: rgba(15, 23, 42, 0.45);',
      '  backdrop-filter: blur(2px);',
      '  opacity: 0;',
      '  transition: opacity 0.18s ease, display 0.18s allow-discrete, overlay 0.18s allow-discrete;',
      '}',
      'dialog.lkc-modern-dialog[open]::backdrop {',
      '  opacity: 1;',
      '}',
      '@starting-style {',
      '  dialog.lkc-modern-dialog[open]::backdrop {',
      '    opacity: 0;',
      '  }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  dialog.lkc-modern-dialog, dialog.lkc-modern-dialog::backdrop {',
      '    transition: none;',
      '  }',
      '}',
      '.lkc-md-title { margin: 0 0 8px; font-size: 1.05rem; font-weight: 700; color: #0f172a; }',
      '.lkc-md-body { margin: 0; font-size: 0.95rem; line-height: 1.6; color: #334155; white-space: pre-line; word-break: break-word; }',
      '.lkc-md-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }',
      '.lkc-md-btn { touch-action: manipulation; border-radius: 10px; padding: 9px 18px; font-size: 0.92rem; font-weight: 600; cursor: pointer; border: 1px solid transparent; }',
      '.lkc-md-btn:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }',
      '.lkc-md-btn-cancel { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }',
      '.lkc-md-btn-confirm { background: #2563eb; color: #ffffff; }',
      '.lkc-md-btn-danger { background: #dc2626; color: #ffffff; }'
    ].join('\n');
    doc.head.appendChild(style);
  }

  function openDialog(mode, message, options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body || typeof doc.createElement !== 'function') {
      if (mode === 'confirm' && typeof confirm === 'function') return Promise.resolve(confirm(String(message)));
      if (typeof alert === 'function') alert(String(message));
      return Promise.resolve(true);
    }

    injectStyles(doc);

    var dialog = doc.createElement('dialog');
    dialog.className = 'lkc-modern-dialog';
    dialog.setAttribute('closedby', opts.closedby || 'any');

    var titleText = opts.title || (mode === 'confirm' ? '請確認' : '系統提示');
    var heading = doc.createElement('h3');
    heading.className = 'lkc-md-title';
    heading.textContent = titleText;
    dialog.appendChild(heading);

    var body = doc.createElement('p');
    body.className = 'lkc-md-body';
    body.textContent = String(message == null ? '' : message);
    dialog.appendChild(body);

    var actions = doc.createElement('div');
    actions.className = 'lkc-md-actions';

    var settled = false;
    return new Promise(function (resolve) {
      function finish(result) {
        if (settled) return;
        settled = true;
        if (dialog.open && typeof dialog.close === 'function') {
          dialog.close();
        }
        if (dialog.parentNode) {
          dialog.parentNode.removeChild(dialog);
        }
        resolve(result);
      }

      if (mode === 'confirm') {
        var cancelBtn = doc.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'lkc-md-btn lkc-md-btn-cancel';
        cancelBtn.textContent = opts.cancelText || '取消';
        cancelBtn.addEventListener('click', function () { finish(false); });
        actions.appendChild(cancelBtn);
      }

      var okBtn = doc.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'lkc-md-btn ' + (opts.danger ? 'lkc-md-btn-danger' : 'lkc-md-btn-confirm');
      okBtn.textContent = opts.confirmText || '確定';
      okBtn.addEventListener('click', function () { finish(true); });
      actions.appendChild(okBtn);

      dialog.appendChild(actions);

      dialog.addEventListener('cancel', function (e) {
        e.preventDefault();
        finish(mode === 'confirm' ? false : true);
      });

      dialog.addEventListener('click', function (e) {
        if (e.target === dialog) {
          finish(mode === 'confirm' ? false : true);
        }
      });

      doc.body.appendChild(dialog);
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      if (typeof okBtn.focus === 'function') {
        okBtn.focus();
      }
    });
  }

  return {
    alert: function (message, options) {
      return openDialog('alert', message, options);
    },
    confirm: function (message, options) {
      return openDialog('confirm', message, options);
    }
  };
});
