const assert = require('node:assert/strict');
const test = require('node:test');
const ModernDialog = require('../modern-dialog.js');

function createMockDocument() {
  const styles = [];
  const bodyChildren = [];

  function makeElement(tag) {
    const attrs = {};
    const listeners = {};
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      type: '',
      textContent: '',
      open: false,
      parentNode: null,
      children,
      focused: false,
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k]; },
      appendChild(child) {
        child.parentNode = el;
        children.push(child);
        if (el === doc.body) bodyChildren.push(child);
        if (el === doc.head && child.tagName === 'STYLE') styles.push(child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        const bIdx = bodyChildren.indexOf(child);
        if (bIdx >= 0) bodyChildren.splice(bIdx, 1);
        child.parentNode = null;
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      dispatchEvent(type, eventObj = {}) {
        eventObj.preventDefault = eventObj.preventDefault || (() => {});
        for (const fn of listeners[type] || []) fn(eventObj);
      },
      showModal() { el.open = true; },
      close() { el.open = false; },
      focus() { el.focused = true; }
    };
    return el;
  }

  const doc = {
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: makeElement,
    getElementById(id) {
      return styles.find(s => s.id === id) || null;
    },
    _styles: styles,
    _bodyChildren: bodyChildren
  };
  return doc;
}

test('ModernDialog.alert injects modern CSS (@starting-style, allow-discrete, reduced-motion) once and resolves on confirm click', async () => {
  const doc = createMockDocument();
  const promise = ModernDialog.alert('儲存成功', { document: doc, title: '提示' });

  assert.equal(doc._styles.length, 1);
  assert.match(doc._styles[0].textContent, /@starting-style/);
  assert.match(doc._styles[0].textContent, /allow-discrete/);
  assert.match(doc._styles[0].textContent, /prefers-reduced-motion/);

  const dialog = doc._bodyChildren[0];
  assert.equal(dialog.tagName, 'DIALOG');
  assert.equal(dialog.open, true);
  assert.equal(dialog.getAttribute('closedby'), 'any');

  const actions = dialog.children[2];
  assert.equal(actions.children.length, 1);
  const okBtn = actions.children[0];
  assert.equal(okBtn.focused, true);

  okBtn.dispatchEvent('click');
  const result = await promise;
  assert.equal(result, true);
  assert.equal(dialog.open, false);
  assert.equal(doc._bodyChildren.length, 0);
});

test('ModernDialog.confirm resolves true on confirm, false on cancel/Esc/backdrop click', async () => {
  const doc = createMockDocument();

  // Case 1: Cancel button
  const p1 = ModernDialog.confirm('確定清除？', { document: doc });
  let dialog = doc._bodyChildren[0];
  let actions = dialog.children[2];
  assert.equal(actions.children.length, 2);
  actions.children[0].dispatchEvent('click');
  assert.equal(await p1, false);

  // Case 2: Confirm button
  const p2 = ModernDialog.confirm('確定清除？', { document: doc, danger: true });
  dialog = doc._bodyChildren[0];
  actions = dialog.children[2];
  assert.match(actions.children[1].className, /lkc-md-btn-danger/);
  actions.children[1].dispatchEvent('click');
  assert.equal(await p2, true);

  // Case 3: Esc (cancel event)
  const p3 = ModernDialog.confirm('確定清除？', { document: doc });
  dialog = doc._bodyChildren[0];
  dialog.dispatchEvent('cancel');
  assert.equal(await p3, false);

  // Case 4: Backdrop click (target === dialog)
  const p4 = ModernDialog.confirm('確定清除？', { document: doc });
  dialog = doc._bodyChildren[0];
  dialog.dispatchEvent('click', { target: dialog });
  assert.equal(await p4, false);

  // Stylesheet still injected only once
  assert.equal(doc._styles.length, 1);
});
