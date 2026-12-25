(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LKCHelpBot = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STYLE_ID = 'lkc-help-bot-styles';
  var ROOT_ID = 'lkc-help-bot-root';

  var SYSTEM_THEMES = {
    LKC_SundayserviceAttendance: {
      accent: '#0e7490',
      accentBright: '#0891b2',
      accentDeep: '#0f3a48',
      surfaceSoft: '#f1f8fa',
      spot: '#22d3ee'
    },
    LKC_Group: {
      accent: '#5c674f',
      accentBright: '#7b856b',
      accentDeep: '#3e4635',
      surfaceSoft: '#f3f5f0',
      spot: '#e2bf5a'
    },
    LKC_MinistrySchedule: {
      accent: '#059669',
      accentBright: '#10b981',
      accentDeep: '#065f46',
      surfaceSoft: '#ecfdf5',
      spot: '#34d399'
    },
    LKC_SundayBulletin: {
      accent: '#2c5f8a',
      accentBright: '#3b78ab',
      accentDeep: '#1a3f5c',
      surfaceSoft: '#eef5fb',
      spot: '#60a5fa'
    },
    LKC_WorshipPPT: {
      accent: '#243b63',
      accentBright: '#355487',
      accentDeep: '#192b4a',
      surfaceSoft: '#f1f4f9',
      spot: '#c8a863'
    },
    LKC_MasterSchedule: {
      accent: '#4f46e5',
      accentBright: '#6366f1',
      accentDeep: '#3730a3',
      surfaceSoft: '#eef2ff',
      spot: '#818cf8'
    },
    LKC_NewFamily: {
      accent: '#43a047',
      accentBright: '#66bb6a',
      accentDeep: '#2e7d32',
      surfaceSoft: '#edf5ea',
      spot: '#81c784'
    },
    LKC_worship: {
      accent: '#006030',
      accentBright: '#0b7a42',
      accentDeep: '#004522',
      surfaceSoft: '#eaf5ee',
      spot: '#3b9ed4'
    },
    LKC_worship_admin: {
      accent: '#006030',
      accentBright: '#0b7a42',
      accentDeep: '#004522',
      surfaceSoft: '#eaf5ee',
      spot: '#3b9ed4'
    },
    LKC_SpiritualGifts: {
      accent: '#1e6b58',
      accentBright: '#3a8c77',
      accentDeep: '#064e3b',
      surfaceSoft: '#e7f0ec',
      spot: '#d4a63a'
    },
    LKC_SpiritualGifts_Directory: {
      accent: '#1e6b58',
      accentBright: '#3a8c77',
      accentDeep: '#064e3b',
      surfaceSoft: '#e7f0ec',
      spot: '#d4a63a'
    },
    LKC_VideoSync: {
      accent: '#0f766e',
      accentBright: '#0d9488',
      accentDeep: '#0b5b55',
      surfaceSoft: '#e6f7f5',
      spot: '#2dd4bf'
    },
    LKC_VideoSync_Host: {
      accent: '#0f766e',
      accentBright: '#0d9488',
      accentDeep: '#0b5b55',
      surfaceSoft: '#e6f7f5',
      spot: '#2dd4bf'
    },
    LKC_ppt_generator: {
      accent: '#0f172a',
      accentBright: '#1e293b',
      accentDeep: '#070a13',
      surfaceSoft: '#ecfdf5',
      spot: '#10b981'
    }
  };

  function resolveTheme(systemKey, themeOverride) {
    var base = SYSTEM_THEMES[systemKey] || SYSTEM_THEMES.LKC_SundayserviceAttendance;
    if (!themeOverride || typeof themeOverride !== 'object') return base;
    return {
      accent: themeOverride.accent || base.accent,
      accentBright: themeOverride.accentBright || base.accentBright,
      accentDeep: themeOverride.accentDeep || base.accentDeep,
      surfaceSoft: themeOverride.surfaceSoft || base.surfaceSoft,
      spot: themeOverride.spot || base.spot
    };
  }

  var ANGEL_SVG_PATH =
    '<svg viewBox="0 0 64 64" width="32" height="32" fill="none" aria-hidden="true">' +
      '<ellipse cx="32" cy="12.5" rx="11.5" ry="3.6" stroke="#fde047" stroke-width="3.2"/>' +
      '<path d="M22 36c-7.5-7.5-15.5-7.5-16.5-1.5-.8 4.8 3.2 10.5 11.5 11.5 2.4.3 4.5-.5 5.8-1.8" fill="rgba(255,255,255,0.92)" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M42 36c7.5-7.5 15.5-7.5 16.5-1.5.8 4.8-3.2 10.5-11.5 11.5-2.4.3-4.5-.5-5.8-1.8" fill="rgba(255,255,255,0.92)" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M20 52c0-7 5.2-11.5 12-11.5s12 4.5 12 11.5c0 1.4-1 2.5-2.4 2.5H22.4c-1.4 0-2.4-1.1-2.4-2.5Z" fill="#fffdf8"/>' +
      '<circle cx="32" cy="30.5" r="11.5" fill="#fffdf8"/>' +
      '<path d="M21 28.5c1.6-6.2 6.2-9.5 11-9.5s9.4 3.3 11 9.5c-2.6-2.4-6.4-3.8-11-3.8s-8.4 1.4-11 3.8Z" fill="#fef08a"/>' +
      '<circle cx="27.8" cy="31.2" r="1.8" fill="#0f3a48"/>' +
      '<circle cx="36.2" cy="31.2" r="1.8" fill="#0f3a48"/>' +
      '<circle cx="24.2" cy="34.2" r="2.1" fill="#fda4af" opacity="0.62"/>' +
      '<circle cx="39.8" cy="34.2" r="2.1" fill="#fda4af" opacity="0.62"/>' +
      '<path d="M28.8 35.4c1 1.3 2.1 1.9 3.2 1.9s2.2-.6 3.2-1.9" stroke="#0f3a48" stroke-width="1.9" stroke-linecap="round"/>' +
    '</svg>';

  /**
   * Pure helper: split plain text into safe plain / **bold** tokens (no HTML parsing).
   */
  function parseRichTextSegments(text) {
    var input = String(text == null ? '' : text);
    var segments = [];
    var re = /\*\*([^*]+)\*\*/g;
    var lastIndex = 0;
    var match;
    while ((match = re.exec(input)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ bold: false, text: input.slice(lastIndex, match.index) });
      }
      segments.push({ bold: true, text: match[1] });
      lastIndex = re.lastIndex;
    }
    if (lastIndex < input.length) {
      segments.push({ bold: false, text: input.slice(lastIndex) });
    }
    return segments;
  }

  /**
   * Pure helper: compute bounding union rect for one or more DOMRect-like objects.
   */
  function computeUnionRect(rects) {
    if (!Array.isArray(rects) || rects.length === 0) return null;
    var left = Infinity;
    var top = Infinity;
    var right = -Infinity;
    var bottom = -Infinity;
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (!r || r.width <= 0 || r.height <= 0) continue;
      if (r.left < left) left = r.left;
      if (r.top < top) top = r.top;
      if (r.left + r.width > right) right = r.left + r.width;
      if (r.top + r.height > bottom) bottom = r.top + r.height;
    }
    if (!isFinite(left) || !isFinite(top) || !isFinite(right) || !isFinite(bottom)) return null;
    return {
      left: left,
      top: top,
      width: right - left,
      height: bottom - top
    };
  }

  /**
   * Pure helper: decide whether tour card should dock at top or bottom so it never covers target.
   */
  function computeTourPlacement(targetRect, viewportHeight, isMobile) {
    if (!targetRect || !viewportHeight) return 'bottom';
    var centerY = targetRect.top + targetRect.height / 2;
    if (centerY < viewportHeight * 0.5) {
      return 'bottom';
    }
    return 'top';
  }

  /**
   * Pure helper: validate a help-data JSON object for contract/tests.
   */
  function validateHelpData(data) {
    var errors = [];
    if (!data || typeof data !== 'object') {
      return ['Help data must be an object'];
    }
    if (!data.system || typeof data.system !== 'string') {
      errors.push('Missing string field: system');
    }
    if (!data.title || typeof data.title !== 'string') {
      errors.push('Missing string field: title');
    }
    if (!Array.isArray(data.views) || data.views.length === 0) {
      errors.push('views must be a non-empty array');
      return errors;
    }

    var allTaskIds = {};
    var viewIds = {};

    data.views.forEach(function (view, vIdx) {
      if (!view.id) errors.push('views[' + vIdx + '] missing id');
      else if (viewIds[view.id]) errors.push('Duplicate view id: ' + view.id);
      viewIds[view.id] = true;

      if (!view.title) errors.push('view ' + (view.id || vIdx) + ' missing title');
      if (!Array.isArray(view.tasks) || view.tasks.length === 0) {
        errors.push('view ' + (view.id || vIdx) + ' tasks must be non-empty');
        return;
      }

      view.tasks.forEach(function (task, tIdx) {
        if (!task.id) {
          errors.push('view ' + view.id + ' tasks[' + tIdx + '] missing id');
          return;
        }
        var qualified = view.id + ':' + task.id;
        if (allTaskIds[task.id]) {
          errors.push('Duplicate task id across data: ' + task.id + ' (' + qualified + ')');
        }
        allTaskIds[task.id] = { viewId: view.id, task: task };

        if (!task.label) errors.push('task ' + task.id + ' missing label');
        if (!task.summary) errors.push('task ' + task.id + ' missing summary');
        if (!Array.isArray(task.steps) || task.steps.length === 0) {
          errors.push('task ' + task.id + ' must have non-empty steps array');
        } else {
          task.steps.forEach(function (step, sIdx) {
            if (typeof step === 'string') {
              if (!step.trim()) errors.push('task ' + task.id + ' step[' + sIdx + '] is empty');
            } else if (step && typeof step === 'object') {
              if (!step.text || typeof step.text !== 'string') {
                errors.push('task ' + task.id + ' step[' + sIdx + '] missing text');
              }
            } else {
              errors.push('task ' + task.id + ' step[' + sIdx + '] invalid type');
            }
          });
        }
      });
    });

    // Validate related task links
    Object.keys(allTaskIds).forEach(function (taskId) {
      var task = allTaskIds[taskId].task;
      if (Array.isArray(task.next)) {
        task.next.forEach(function (nextId) {
          if (!allTaskIds[nextId]) {
            errors.push('task ' + taskId + ' references unknown next task: ' + nextId);
          }
        });
      }
    });

    return errors;
  }

  function injectStyles(doc) {
    if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
    var style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      ':root {',
      '  --lkc-hb-accent: #0e7490;',
      '  --lkc-hb-accent-bright: #0891b2;',
      '  --lkc-hb-accent-deep: #0f3a48;',
      '  --lkc-hb-surface: #ffffff;',
      '  --lkc-hb-surface-soft: #f1f8fa;',
      '  --lkc-hb-spot: #22d3ee;',
      '  --lkc-hb-ink: #0f2a35;',
      '  --lkc-hb-muted: #4b6773;',
      '  --lkc-hb-border: rgba(15, 42, 53, 0.12);',
      '  --lkc-hb-warn-bg: #fffbeb;',
      '  --lkc-hb-warn-border: #f59e0b;',
      '  --lkc-hb-warn-ink: #92400e;',
      '  --lkc-hb-bottom: 18px;',
      '  --lkc-hb-right: 18px;',
      '  --lkc-hb-z: 1400;',
      '}',
      '#' + ROOT_ID + ' {',
      '  font-family: "Microsoft JhengHei", "Noto Sans TC", system-ui, -apple-system, sans-serif;',
      '  color: var(--lkc-hb-ink);',
      '  box-sizing: border-box;',
      '}',
      '#' + ROOT_ID + ' *, #' + ROOT_ID + ' *::before, #' + ROOT_ID + ' *::after {',
      '  box-sizing: border-box;',
      '}',
      '.lkc-hb-fab {',
      '  position: fixed;',
      '  right: max(var(--lkc-hb-right), env(safe-area-inset-right));',
      '  bottom: max(var(--lkc-hb-bottom), env(safe-area-inset-bottom));',
      '  z-index: var(--lkc-hb-z);',
      '  width: 56px;',
      '  height: 56px;',
      '  padding: 0;',
      '  border-radius: 999px;',
      '  border: 2px solid rgba(255, 255, 255, 0.85);',
      '  background: linear-gradient(145deg, var(--lkc-hb-accent-bright), var(--lkc-hb-accent-deep));',
      '  color: #ffffff;',
      '  box-shadow: 0 10px 24px color-mix(in srgb, var(--lkc-hb-accent-deep) 40%, transparent), 0 2px 6px rgba(15, 23, 42, 0.16);',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  cursor: pointer;',
      '  touch-action: manipulation;',
      '  -webkit-tap-highlight-color: transparent;',
      '  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, opacity 180ms ease;',
      '}',
      '.lkc-hb-fab:hover {',
      '  transform: translateY(-2px) scale(1.05);',
      '  box-shadow: 0 14px 28px color-mix(in srgb, var(--lkc-hb-accent-deep) 48%, transparent);',
      '}',
      '.lkc-hb-fab:active { transform: scale(0.95); }',
      '.lkc-hb-fab:focus-visible {',
      '  outline: 3px solid var(--lkc-hb-spot);',
      '  outline-offset: 3px;',
      '}',
      '.lkc-hb-fab[hidden] { display: none !important; }',
      '.lkc-hb-fab svg {',
      '  width: 38px;',
      '  height: 38px;',
      '  display: block;',
      '}',
      '.lkc-hb-fab-badge {',
      '  position: absolute;',
      '  top: -4px;',
      '  right: -2px;',
      '  min-width: 18px;',
      '  height: 18px;',
      '  padding: 0 5px;',
      '  border-radius: 999px;',
      '  background: #fde047;',
      '  color: #0f2a35;',
      '  font-size: 11px;',
      '  font-weight: 800;',
      '  line-height: 18px;',
      '  text-align: center;',
      '  box-shadow: 0 2px 6px rgba(15, 42, 53, 0.25);',
      '}',
      '.lkc-hb-backdrop {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: calc(var(--lkc-hb-z) + 1);',
      '  background: rgba(15, 42, 53, 0.16);',
      '}',
      '@media (max-width: 640px) {',
      '  .lkc-hb-backdrop {',
      '    background: rgba(15, 42, 53, 0.36);',
      '    backdrop-filter: blur(2px);',
      '    -webkit-backdrop-filter: blur(2px);',
      '  }',
      '}',
      '.lkc-hb-backdrop[hidden] { display: none !important; }',
      '.lkc-hb-panel {',
      '  position: fixed;',
      '  right: max(18px, env(safe-area-inset-right));',
      '  bottom: calc(max(var(--lkc-hb-bottom), env(safe-area-inset-bottom)) + 66px);',
      '  z-index: calc(var(--lkc-hb-z) + 2);',
      '  width: min(376px, calc(100vw - 24px));',
      '  max-height: min(640px, calc(100dvh - 108px));',
      '  background: var(--lkc-hb-surface);',
      '  border: 1px solid var(--lkc-hb-border);',
      '  border-radius: 20px;',
      '  box-shadow: 0 24px 60px rgba(15, 42, 53, 0.26);',
      '  display: flex;',
      '  flex-direction: column;',
      '  overflow: hidden;',
      '  animation: lkcHbPanelIn 180ms cubic-bezier(0.22, 1, 0.36, 1) both;',
      '}',
      '.lkc-hb-panel[hidden] { display: none !important; }',
      '@keyframes lkcHbPanelIn {',
      '  from { opacity: 0; transform: translateY(12px) scale(0.98); }',
      '  to { opacity: 1; transform: translateY(0) scale(1); }',
      '}',
      '.lkc-hb-handle {',
      '  display: none;',
      '  width: 38px;',
      '  height: 4px;',
      '  border-radius: 999px;',
      '  background: rgba(255, 255, 255, 0.42);',
      '  margin: 0 auto 8px;',
      '  flex-shrink: 0;',
      '}',
      '.lkc-hb-header {',
      '  display: flex;',
      '  flex-direction: column;',
      '  padding: 12px 16px 13px;',
      '  background: linear-gradient(135deg, var(--lkc-hb-accent), var(--lkc-hb-accent-deep));',
      '  color: #ffffff;',
      '  flex-shrink: 0;',
      '}',
      '.lkc-hb-header-row {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  width: 100%;',
      '}',
      '.lkc-hb-header-main {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 10px;',
      '  min-width: 0;',
      '}',
      '.lkc-hb-avatar {',
      '  width: 36px;',
      '  height: 36px;',
      '  border-radius: 11px;',
      '  background: rgba(255, 255, 255, 0.16);',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  flex-shrink: 0;',
      '}',
      '#' + ROOT_ID + ' .lkc-hb-title {',
      '  margin: 0;',
      '  font-size: 0.98rem;',
      '  font-weight: 700;',
      '  line-height: 1.25;',
      '  color: #ffffff !important;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '#' + ROOT_ID + ' .lkc-hb-subtitle {',
      '  margin: 2px 0 0;',
      '  font-size: 0.74rem;',
      '  color: rgba(255, 255, 255, 0.86) !important;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.lkc-hb-close {',
      '  width: 34px;',
      '  height: 34px;',
      '  border: 0;',
      '  border-radius: 10px;',
      '  background: rgba(255, 255, 255, 0.16);',
      '  color: #ffffff;',
      '  font-size: 1.25rem;',
      '  line-height: 1;',
      '  cursor: pointer;',
      '  flex-shrink: 0;',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-close:hover { background: rgba(255, 255, 255, 0.28); }',
      '.lkc-hb-body {',
      '  padding: 14px 16px 18px;',
      '  overflow-y: auto;',
      '  overscroll-behavior: contain;',
      '  -webkit-overflow-scrolling: touch;',
      '  flex: 1;',
      '  background: #f8fbfc;',
      '}',
      '.lkc-hb-section-label {',
      '  margin: 0 0 10px;',
      '  font-size: 0.82rem;',
      '  font-weight: 700;',
      '  color: var(--lkc-hb-muted);',
      '}',
      '.lkc-hb-view-bar {',
      '  display: flex;',
      '  flex-wrap: wrap;',
      '  gap: 6px;',
      '  padding-bottom: 10px;',
      '  margin-bottom: 10px;',
      '  border-bottom: 1px solid var(--lkc-hb-border);',
      '}',
      '.lkc-hb-pill {',
      '  border: 1px solid var(--lkc-hb-border);',
      '  background: #ffffff;',
      '  color: var(--lkc-hb-muted);',
      '  border-radius: 999px;',
      '  padding: 6px 12px;',
      '  font-size: 0.78rem;',
      '  font-weight: 700;',
      '  white-space: nowrap;',
      '  cursor: pointer;',
      '  flex-shrink: 0;',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-pill.is-active {',
      '  background: var(--lkc-hb-accent);',
      '  border-color: var(--lkc-hb-accent);',
      '  color: #ffffff;',
      '}',
      '.lkc-hb-task-list {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 8px;',
      '}',
      '.lkc-hb-task-btn {',
      '  width: 100%;',
      '  min-height: 48px;',
      '  padding: 11px 14px;',
      '  border-radius: 14px;',
      '  border: 1px solid var(--lkc-hb-border);',
      '  background: #ffffff;',
      '  color: var(--lkc-hb-ink);',
      '  text-align: left;',
      '  font-size: 0.92rem;',
      '  font-weight: 600;',
      '  line-height: 1.38;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  cursor: pointer;',
      '  box-shadow: 0 2px 6px rgba(15, 42, 53, 0.04);',
      '  touch-action: manipulation;',
      '  transition: border-color 140ms ease, background-color 140ms ease, transform 100ms ease;',
      '}',
      '.lkc-hb-task-btn:hover {',
      '  border-color: var(--lkc-hb-accent-bright);',
      '  background: var(--lkc-hb-surface-soft);',
      '}',
      '.lkc-hb-task-btn:active { transform: scale(0.985); }',
      '.lkc-hb-task-arrow {',
      '  color: var(--lkc-hb-accent);',
      '  font-size: 1rem;',
      '  flex-shrink: 0;',
      '}',
      '.lkc-hb-answer-q {',
      '  display: inline-block;',
      '  margin: 0 0 10px;',
      '  padding: 7px 12px;',
      '  border-radius: 14px 14px 4px 14px;',
      '  background: var(--lkc-hb-accent);',
      '  color: #ffffff;',
      '  font-size: 0.88rem;',
      '  font-weight: 700;',
      '  line-height: 1.4;',
      '}',
      '.lkc-hb-answer-card {',
      '  background: #ffffff;',
      '  border: 1px solid var(--lkc-hb-border);',
      '  border-radius: 16px;',
      '  padding: 14px;',
      '  box-shadow: 0 4px 14px rgba(15, 42, 53, 0.06);',
      '}',
      '.lkc-hb-summary {',
      '  margin: 0 0 12px;',
      '  font-size: 0.92rem;',
      '  line-height: 1.55;',
      '  color: var(--lkc-hb-ink);',
      '}',
      '.lkc-hb-tour-cta {',
      '  width: 100%;',
      '  min-height: 46px;',
      '  margin-bottom: 12px;',
      '  border: 0;',
      '  border-radius: 12px;',
      '  background: linear-gradient(135deg, var(--lkc-hb-accent-bright), var(--lkc-hb-accent));',
      '  color: #ffffff;',
      '  font-size: 0.92rem;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '  box-shadow: 0 6px 16px rgba(15, 42, 53, 0.2);',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-tour-cta:active { transform: scale(0.985); }',
      '.lkc-hb-steps {',
      '  margin: 0;',
      '  padding: 0;',
      '  list-style: none;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 8px;',
      '}',
      '.lkc-hb-step-item {',
      '  display: flex;',
      '  align-items: flex-start;',
      '  gap: 9px;',
      '  font-size: 0.88rem;',
      '  line-height: 1.5;',
      '  color: #243b45;',
      '}',
      '.lkc-hb-step-num {',
      '  width: 22px;',
      '  height: 22px;',
      '  border-radius: 999px;',
      '  background: var(--lkc-hb-surface-soft);',
      '  color: var(--lkc-hb-accent);',
      '  border: 1px solid color-mix(in srgb, var(--lkc-hb-accent) 26%, transparent);',
      '  font-size: 0.76rem;',
      '  font-weight: 800;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  flex-shrink: 0;',
      '  margin-top: 1px;',
      '}',
      '.lkc-hb-legend {',
      '  margin: 12px 0 0;',
      '  padding: 0;',
      '  list-style: none;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 6px;',
      '}',
      '.lkc-hb-legend-item {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 8px;',
      '  font-size: 0.84rem;',
      '  line-height: 1.4;',
      '  padding: 6px 9px;',
      '  border-radius: 10px;',
      '  background: #f8fafc;',
      '  border: 1px solid rgba(15, 42, 53, 0.08);',
      '}',
      '.lkc-hb-swatch {',
      '  width: 16px;',
      '  height: 16px;',
      '  border-radius: 5px;',
      '  border: 1px solid rgba(15, 42, 53, 0.16);',
      '  flex-shrink: 0;',
      '}',
      '.lkc-hb-note {',
      '  margin: 12px 0 0;',
      '  padding: 10px 12px;',
      '  border-radius: 12px;',
      '  background: var(--lkc-hb-warn-bg);',
      '  border-left: 3.5px solid var(--lkc-hb-warn-border);',
      '  color: var(--lkc-hb-warn-ink);',
      '  font-size: 0.82rem;',
      '  line-height: 1.5;',
      '}',
      '.lkc-hb-next {',
      '  margin-top: 14px;',
      '}',
      '.lkc-hb-next-title {',
      '  margin: 0 0 8px;',
      '  font-size: 0.78rem;',
      '  font-weight: 700;',
      '  color: var(--lkc-hb-muted);',
      '}',
      '.lkc-hb-chips {',
      '  display: flex;',
      '  flex-wrap: wrap;',
      '  gap: 7px;',
      '}',
      '.lkc-hb-chip {',
      '  border: 1px solid color-mix(in srgb, var(--lkc-hb-accent) 30%, transparent);',
      '  background: #ffffff;',
      '  color: var(--lkc-hb-accent);',
      '  border-radius: 999px;',
      '  padding: 7px 12px;',
      '  font-size: 0.8rem;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-chip:hover { background: var(--lkc-hb-surface-soft); }',
      '.lkc-hb-back-row {',
      '  margin-top: 14px;',
      '  display: flex;',
      '  gap: 8px;',
      '}',
      '.lkc-hb-back-btn {',
      '  min-height: 40px;',
      '  padding: 7px 14px;',
      '  border-radius: 10px;',
      '  border: 1px solid var(--lkc-hb-border);',
      '  background: #ffffff;',
      '  color: var(--lkc-hb-muted);',
      '  font-size: 0.84rem;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-state-msg {',
      '  padding: 20px 10px;',
      '  text-align: center;',
      '  font-size: 0.9rem;',
      '  color: var(--lkc-hb-muted);',
      '  line-height: 1.55;',
      '}',
      '/* Spotlight tour layer */',
      '.lkc-hb-tour-shield {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 10040;',
      '  background: transparent;',
      '}',
      '.lkc-hb-tour-shield.is-dimmed {',
      '  background: rgba(15, 42, 53, 0.54);',
      '}',
      '.lkc-hb-tour-shield[hidden] { display: none !important; }',
      '.lkc-hb-spot-ring {',
      '  position: fixed;',
      '  z-index: 10041;',
      '  pointer-events: none;',
      '  border-radius: 14px;',
      '  border: 3px solid var(--lkc-hb-spot);',
      '  box-shadow: 0 0 0 9999px rgba(15, 42, 53, 0.56), 0 0 22px color-mix(in srgb, var(--lkc-hb-spot) 68%, transparent);',
      '  transition: top 220ms cubic-bezier(0.22, 1, 0.36, 1), left 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1), height 220ms cubic-bezier(0.22, 1, 0.36, 1);',
      '}',
      '.lkc-hb-spot-ring[hidden] { display: none !important; }',
      '.lkc-hb-tour-card {',
      '  position: fixed;',
      '  left: 50%;',
      '  transform: translateX(-50%);',
      '  z-index: 10042;',
      '  width: min(400px, calc(100vw - 24px));',
      '  background: #ffffff;',
      '  border: 1px solid rgba(15, 42, 53, 0.14);',
      '  border-radius: 18px;',
      '  padding: 14px 16px;',
      '  box-shadow: 0 20px 50px rgba(15, 42, 53, 0.34);',
      '}',
      '.lkc-hb-tour-card.dock-bottom {',
      '  bottom: max(14px, env(safe-area-inset-bottom));',
      '  top: auto;',
      '}',
      '.lkc-hb-tour-card.dock-top {',
      '  top: max(14px, env(safe-area-inset-top));',
      '  bottom: auto;',
      '}',
      '.lkc-hb-tour-card.dock-center {',
      '  top: 50%;',
      '  bottom: auto;',
      '  transform: translate(-50%, -50%);',
      '}',
      '.lkc-hb-tour-card[hidden] { display: none !important; }',
      '.lkc-hb-tour-meta {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 8px;',
      '  margin-bottom: 8px;',
      '}',
      '.lkc-hb-tour-progress {',
      '  display: inline-block;',
      '  padding: 3px 10px;',
      '  border-radius: 999px;',
      '  background: var(--lkc-hb-surface-soft);',
      '  color: var(--lkc-hb-accent);',
      '  font-size: 0.78rem;',
      '  font-weight: 800;',
      '}',
      '#' + ROOT_ID + ' .lkc-hb-tour-title {',
      '  margin: 0 0 6px;',
      '  font-size: 0.96rem;',
      '  font-weight: 700;',
      '  color: var(--lkc-hb-ink) !important;',
      '}',
      '.lkc-hb-tour-text {',
      '  margin: 0;',
      '  font-size: 0.9rem;',
      '  line-height: 1.55;',
      '  color: #243b45;',
      '}',
      '.lkc-hb-tour-fallback {',
      '  margin: 8px 0 0;',
      '  padding: 7px 10px;',
      '  border-radius: 10px;',
      '  background: #f1f5f9;',
      '  color: #475569;',
      '  font-size: 0.78rem;',
      '  line-height: 1.45;',
      '}',
      '.lkc-hb-tour-actions {',
      '  margin-top: 12px;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 8px;',
      '}',
      '.lkc-hb-tour-btn-group {',
      '  display: flex;',
      '  gap: 8px;',
      '}',
      '.lkc-hb-tour-btn {',
      '  min-height: 40px;',
      '  padding: 7px 14px;',
      '  border-radius: 10px;',
      '  border: 1px solid var(--lkc-hb-border);',
      '  background: #f8fafc;',
      '  color: var(--lkc-hb-ink);',
      '  font-size: 0.86rem;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '  touch-action: manipulation;',
      '}',
      '.lkc-hb-tour-btn:disabled { opacity: 0.45; cursor: not-allowed; }',
      '.lkc-hb-tour-btn-primary {',
      '  border-color: var(--lkc-hb-accent);',
      '  background: var(--lkc-hb-accent);',
      '  color: #ffffff;',
      '}',
      '.lkc-hb-tour-btn-ghost {',
      '  background: transparent;',
      '  border-color: transparent;',
      '  color: var(--lkc-hb-muted);',
      '  padding-left: 8px;',
      '  padding-right: 8px;',
      '}',
      '@media (max-width: 640px) {',
      '  .lkc-hb-panel {',
      '    left: 0;',
      '    right: 0;',
      '    bottom: 0;',
      '    width: 100%;',
      '    max-height: 78dvh;',
      '    border-radius: 22px 22px 0 0;',
      '    padding-bottom: env(safe-area-inset-bottom);',
      '  }',
      '  .lkc-hb-handle { display: block; }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  .lkc-hb-fab, .lkc-hb-panel, .lkc-hb-spot-ring, .lkc-hb-task-btn {',
      '    transition: none !important;',
      '    animation: none !important;',
      '  }',
      '}'
    ].join('\n');
    doc.head.appendChild(style);
  }

  function appendRichText(doc, parent, text) {
    var segments = parseRichTextSegments(text);
    segments.forEach(function (seg) {
      if (seg.bold) {
        var strong = doc.createElement('strong');
        strong.textContent = seg.text;
        parent.appendChild(strong);
      } else {
        parent.appendChild(doc.createTextNode(seg.text));
      }
    });
  }

  function isElementVisible(el, win) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden) return false;
    var style = win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    if (style) {
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
    }
    if (typeof el.getBoundingClientRect === 'function') {
      var rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }
    return true;
  }

  function queryVisible(doc, win, selector) {
    if (!selector || typeof doc.querySelectorAll !== 'function') return null;
    var list;
    try {
      list = doc.querySelectorAll(selector);
    } catch (e) {
      return null;
    }
    for (var i = 0; i < list.length; i++) {
      if (isElementVisible(list[i], win)) return list[i];
    }
    return null;
  }

  function resolveHelpSrc(scriptEl, systemKey) {
    if (scriptEl && scriptEl.getAttribute) {
      var explicit = scriptEl.getAttribute('data-help-src');
      if (explicit) return explicit;
      var scriptSrc = scriptEl.getAttribute('src') || '';
      if (scriptSrc && systemKey) {
        return scriptSrc.replace(/help-bot\.js(?:\?.*)?$/i, 'help-data/' + encodeURIComponent(systemKey) + '.json');
      }
    }
    return systemKey ? 'help-data/' + encodeURIComponent(systemKey) + '.json' : '';
  }

  function createController(options) {
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body) return null;

    var scriptEl = opts.scriptEl || null;
    var systemKey = opts.system || (scriptEl && scriptEl.getAttribute('data-help-system')) || (win && win._GAS_KEY) || '';
    var helpSrc = opts.src || resolveHelpSrc(scriptEl, systemKey);

    var state = {
      data: opts.data || null,
      loading: false,
      error: '',
      isOpen: false,
      activeViewId: '',
      selectedRole: 'all',
      selectedTaskId: '',
      tour: null, // { task, stepIndex, targetEl }
      hiddenByRule: false
    };

    var els = {};
    var rafId = null;
    var settleTimer = null;
    var observerTimer = null;
    var observer = null;

    function applyTheme(targetEl, themeOverride) {
      if (!targetEl || !targetEl.style || typeof targetEl.style.setProperty !== 'function') return;
      var t = resolveTheme(systemKey, themeOverride);
      targetEl.style.setProperty('--lkc-hb-accent', t.accent);
      targetEl.style.setProperty('--lkc-hb-accent-bright', t.accentBright);
      targetEl.style.setProperty('--lkc-hb-accent-deep', t.accentDeep);
      targetEl.style.setProperty('--lkc-hb-surface-soft', t.surfaceSoft);
      targetEl.style.setProperty('--lkc-hb-spot', t.spot);
    }

    function buildUI() {
      if (doc.getElementById(ROOT_ID)) return;
      injectStyles(doc);

      var root = doc.createElement('div');
      root.id = ROOT_ID;
      applyTheme(root, state.data && state.data.theme);

      // Floating robot button
      var fab = doc.createElement('button');
      fab.type = 'button';
      fab.className = 'lkc-hb-fab';
      fab.setAttribute('aria-label', '開啟操作小天使');
      fab.setAttribute('title', '操作小天使');
      fab.innerHTML = ANGEL_SVG_PATH;
      var badge = doc.createElement('span');
      badge.className = 'lkc-hb-fab-badge';
      badge.textContent = '?';
      fab.appendChild(badge);
      fab.addEventListener('click', function () {
        if (state.isOpen) closePanel();
        else openPanel();
      });

      // Panel backdrop
      var backdrop = doc.createElement('div');
      backdrop.className = 'lkc-hb-backdrop';
      backdrop.hidden = true;
      backdrop.addEventListener('click', closePanel);

      // Panel
      var panel = doc.createElement('section');
      panel.className = 'lkc-hb-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'false');
      panel.setAttribute('aria-label', '操作小天使');
      panel.hidden = true;

      var handle = doc.createElement('div');
      handle.className = 'lkc-hb-handle';
      handle.setAttribute('aria-hidden', 'true');

      var header = doc.createElement('div');
      header.className = 'lkc-hb-header';
      header.appendChild(handle);

      var headerRow = doc.createElement('div');
      headerRow.className = 'lkc-hb-header-row';

      var headerMain = doc.createElement('div');
      headerMain.className = 'lkc-hb-header-main';

      var avatar = doc.createElement('div');
      avatar.className = 'lkc-hb-avatar';
      avatar.innerHTML = ANGEL_SVG_PATH;
      headerMain.appendChild(avatar);

      var titleWrap = doc.createElement('div');
      titleWrap.style.minWidth = '0';
      var title = doc.createElement('h2');
      title.className = 'lkc-hb-title';
      title.textContent = '操作小天使';
      var subtitle = doc.createElement('p');
      subtitle.className = 'lkc-hb-subtitle';
      subtitle.textContent = '點選想做的事，我帶你看畫面';
      titleWrap.appendChild(title);
      titleWrap.appendChild(subtitle);
      headerMain.appendChild(titleWrap);

      var closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'lkc-hb-close';
      closeBtn.setAttribute('aria-label', '關閉操作小天使');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', closePanel);

      headerRow.appendChild(headerMain);
      headerRow.appendChild(closeBtn);
      header.appendChild(headerRow);
      panel.appendChild(header);

      var body = doc.createElement('div');
      body.className = 'lkc-hb-body';
      panel.appendChild(body);

      // Spotlight tour overlay elements
      var shield = doc.createElement('div');
      shield.className = 'lkc-hb-tour-shield';
      shield.hidden = true;
      shield.addEventListener('click', stopTour);

      var spotRing = doc.createElement('div');
      spotRing.className = 'lkc-hb-spot-ring';
      spotRing.hidden = true;

      var tourCard = doc.createElement('div');
      tourCard.className = 'lkc-hb-tour-card dock-bottom';
      tourCard.setAttribute('role', 'dialog');
      tourCard.setAttribute('aria-live', 'polite');
      tourCard.hidden = true;

      root.appendChild(fab);
      root.appendChild(backdrop);
      root.appendChild(panel);
      root.appendChild(shield);
      root.appendChild(spotRing);
      root.appendChild(tourCard);
      doc.body.appendChild(root);

      els = {
        root: root,
        fab: fab,
        backdrop: backdrop,
        panel: panel,
        title: title,
        subtitle: subtitle,
        body: body,
        shield: shield,
        spotRing: spotRing,
        tourCard: tourCard
      };

      if (doc.addEventListener) {
        doc.addEventListener('keydown', onKeyDown);
        doc.addEventListener('fullscreenchange', syncVisibility);
        doc.addEventListener('webkitfullscreenchange', syncVisibility);
        doc.addEventListener('mozfullscreenchange', syncVisibility);
        doc.addEventListener('MSFullscreenChange', syncVisibility);
      }
      if (win && win.addEventListener) {
        win.addEventListener('resize', scheduleTourReposition, { passive: true });
        win.addEventListener('scroll', scheduleTourReposition, true);
        win.addEventListener('popstate', scheduleVisibilityCheck);
      }
      startObserver();
      syncVisibility();
    }

    function onKeyDown(e) {
      if (!e) return;
      if (e.key === 'Escape') {
        if (state.tour) {
          e.preventDefault();
          stopTour();
        } else if (state.isOpen) {
          e.preventDefault();
          closePanel();
        }
      } else if (state.tour) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          nextTourStep();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          prevTourStep();
        }
      }
    }

    function startObserver() {
      if (typeof MutationObserver !== 'function' || !doc.body) return;
      observer = new MutationObserver(scheduleVisibilityCheck);
      observer.observe(doc.body, {
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden'],
        subtree: true
      });
    }

    function scheduleVisibilityCheck() {
      if (observerTimer) return;
      observerTimer = setTimeout(function () {
        observerTimer = null;
        syncVisibility();
      }, 120);
    }

    function detectHiddenByRule() {
      var data = state.data;
      if (!data || !Array.isArray(data.hideOnVisibleSelectors)) return false;
      for (var i = 0; i < data.hideOnVisibleSelectors.length; i++) {
        if (queryVisible(doc, win, data.hideOnVisibleSelectors[i])) {
          return true;
        }
      }
      return false;
    }

    function detectActiveViewId() {
      var data = state.data;
      if (!data || !Array.isArray(data.views) || !data.views.length) return '';
      var pathname = '';
      try {
        pathname = (win && win.location && win.location.pathname) ? String(win.location.pathname).toLowerCase() : '';
      } catch (e) {
        pathname = '';
      }
      var i, view, match;
      // 1. Prefer explicit pathname match for multi-page apps
      if (pathname) {
        for (i = 0; i < data.views.length; i++) {
          view = data.views[i];
          match = view.match || {};
          if (match.pathnameIncludes) {
            var needle = String(match.pathnameIncludes).toLowerCase();
            if (pathname.indexOf(needle) !== -1) {
              return view.id;
            }
            if (needle === 'index.html' && /\/$/.test(pathname)) {
              return view.id;
            }
          }
        }
      }
      // 2. Fallback to visible SPA container matching
      for (i = 0; i < data.views.length; i++) {
        view = data.views[i];
        match = view.match || {};
        if (match.visibleSelector && queryVisible(doc, win, match.visibleSelector)) {
          return view.id;
        }
      }
      return data.views[0].id;
    }

    function isFullscreenActive() {
      return Boolean(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement ||
        queryVisible(doc, win, '.is-pseudo-fullscreen') ||
        (doc.body && doc.body.classList && doc.body.classList.contains('is-fs-locked'))
      );
    }

    function syncVisibility() {
      if (!els.fab) return;
      // Built-in guard for AGM viewer page and fullscreen presentation mode
      var builtinHide = Boolean(queryVisible(doc, win, '#page-AGM_VIEWER') || isFullscreenActive());
      var hidden = Boolean(builtinHide || detectHiddenByRule());
      state.hiddenByRule = hidden;
      els.fab.hidden = hidden;
      if (hidden) {
        if (state.isOpen) closePanel();
        if (state.tour) stopTour();
      }
    }

    function findTaskById(taskId) {
      if (!state.data || !Array.isArray(state.data.views)) return null;
      for (var i = 0; i < state.data.views.length; i++) {
        var view = state.data.views[i];
        for (var j = 0; j < view.tasks.length; j++) {
          if (view.tasks[j].id === taskId) {
            return { view: view, task: view.tasks[j] };
          }
        }
      }
      return null;
    }

    function isQrLockedMode() {
      return !!(doc.documentElement && doc.documentElement.classList && doc.documentElement.classList.contains('qr-entry-mode'));
    }

    function detectAutoRole(view) {
      if (!view || !Array.isArray(view.roles) || !view.roles.length) return 'all';
      for (var i = 0; i < view.roles.length; i++) {
        var r = view.roles[i];
        if (r.activeSelector && queryVisible(doc, win, r.activeSelector)) {
          return r.id;
        }
      }
      return 'all';
    }

    function getActiveView() {
      if (!state.data || !Array.isArray(state.data.views)) return null;
      for (var i = 0; i < state.data.views.length; i++) {
        if (state.data.views[i].id === state.activeViewId) return state.data.views[i];
      }
      return state.data.views[0] || null;
    }

    function applyLoadedData(json) {
      state.loading = false;
      state.data = json;
      if (els.root && json && json.theme) {
        applyTheme(els.root, json.theme);
      }
      state.activeViewId = detectActiveViewId();
      var v = getActiveView();
      state.selectedRole = detectAutoRole(v);
      syncVisibility();
      return json;
    }

    function ensureDataLoaded() {
      if (state.data) return Promise.resolve(state.data);
      if (win && win.LKC_HELP_DATA && systemKey && win.LKC_HELP_DATA[systemKey]) {
        return Promise.resolve(applyLoadedData(win.LKC_HELP_DATA[systemKey]));
      }
      if (!helpSrc) {
        state.error = '尚未設定說明資料路徑';
        return Promise.reject(new Error(state.error));
      }
      if (typeof fetch !== 'function') {
        state.error = '此瀏覽器不支援載入說明資料';
        return Promise.reject(new Error(state.error));
      }
      state.loading = true;
      state.error = '';
      renderPanel();
      return fetch(helpSrc, { cache: 'no-cache' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(applyLoadedData)
        .catch(function (err) {
          state.loading = false;
          state.error = '說明資料暫時無法載入（' + (err && err.message ? err.message : '網路錯誤') + '）';
          renderPanel();
          throw err;
        });
    }

    function openPanel() {
      if (state.hiddenByRule) return;
      if (state.tour) stopTour();
      state.isOpen = true;
      els.backdrop.hidden = false;
      els.panel.hidden = false;

      if (state.data) {
        var detected = detectActiveViewId();
        if (detected !== state.activeViewId) {
          state.activeViewId = detected;
          state.selectedTaskId = '';
        }
        state.selectedRole = detectAutoRole(getActiveView());
        renderPanel();
      } else {
        renderPanel();
        ensureDataLoaded()
          .then(function () {
            if (state.isOpen) renderPanel();
          })
          .catch(function () {});
      }
    }

    function closePanel() {
      state.isOpen = false;
      if (els.backdrop) els.backdrop.hidden = true;
      if (els.panel) els.panel.hidden = true;
    }

    function clearBody() {
      while (els.body.firstChild) {
        els.body.removeChild(els.body.firstChild);
      }
    }

    function renderPanel() {
      if (!els.body) return;
      clearBody();

      if (state.loading) {
        var loading = doc.createElement('div');
        loading.className = 'lkc-hb-state-msg';
        loading.textContent = '載入操作說明中…';
        els.body.appendChild(loading);
        return;
      }

      if (state.error) {
        var errBox = doc.createElement('div');
        errBox.className = 'lkc-hb-state-msg';
        var errText = doc.createElement('p');
        errText.textContent = state.error;
        errBox.appendChild(errText);
        var retry = doc.createElement('button');
        retry.type = 'button';
        retry.className = 'lkc-hb-back-btn';
        retry.textContent = '重新載入';
        retry.addEventListener('click', function () {
          ensureDataLoaded().then(renderPanel).catch(function () {});
        });
        errBox.appendChild(retry);
        els.body.appendChild(errBox);
        return;
      }

      if (!state.data) return;

      var view = getActiveView();
      els.title.textContent = state.data.title || '操作小幫手';
      els.subtitle.textContent = view ? '目前頁面：' + view.title : '點選想做的事';

      // If a task is selected, render answer view
      if (state.selectedTaskId) {
        var found = findTaskById(state.selectedTaskId);
        if (found) {
          renderAnswerView(found.view, found.task);
          return;
        }
        state.selectedTaskId = '';
      }

      // View switcher bar (hidden when active view sets match.isolateWhenActive,
      // and omits isolated guest-only views when another view is active)
      var hideViewBar = !!(view && view.match && view.match.isolateWhenActive);
      var switchableViews = state.data.views.filter(function (v) {
        return !(v.match && v.match.isolateWhenActive);
      });
      if (!hideViewBar && switchableViews.length > 1) {
        var viewBar = doc.createElement('div');
        viewBar.className = 'lkc-hb-view-bar';
        viewBar.setAttribute('aria-label', '切換頁面說明');
        switchableViews.forEach(function (v) {
          var pill = doc.createElement('button');
          pill.type = 'button';
          pill.className = 'lkc-hb-pill' + (view && v.id === view.id ? ' is-active' : '');
          pill.textContent = v.shortTitle || v.title;
          pill.addEventListener('click', function () {
            state.activeViewId = v.id;
            state.selectedTaskId = '';
            state.selectedRole = detectAutoRole(v);
            renderPanel();
          });
          viewBar.appendChild(pill);
        });
        els.body.appendChild(viewBar);
      }

      // Optional role/tab pills inside the view
      if (view && Array.isArray(view.roles) && view.roles.length > 0) {
        var roleBar = doc.createElement('div');
        roleBar.className = 'lkc-hb-chips';
        roleBar.style.marginBottom = '10px';
        var allBtn = doc.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'lkc-hb-pill' + (state.selectedRole === 'all' ? ' is-active' : '');
        allBtn.textContent = '全部';
        allBtn.addEventListener('click', function () {
          state.selectedRole = 'all';
          renderPanel();
        });
        roleBar.appendChild(allBtn);

        view.roles.forEach(function (r) {
          var rb = doc.createElement('button');
          rb.type = 'button';
          rb.className = 'lkc-hb-pill' + (state.selectedRole === r.id ? ' is-active' : '');
          rb.textContent = r.label;
          rb.addEventListener('click', function () {
            state.selectedRole = r.id;
            renderPanel();
          });
          roleBar.appendChild(rb);
        });
        els.body.appendChild(roleBar);
      }

      var label = doc.createElement('p');
      label.className = 'lkc-hb-section-label';
      label.textContent = '你想做什麼？（點一下看步驟）';
      els.body.appendChild(label);

      var list = doc.createElement('div');
      list.className = 'lkc-hb-task-list';

      var qrLocked = isQrLockedMode();
      var tasks = (view && Array.isArray(view.tasks) ? view.tasks : []).filter(function (t) {
        if (qrLocked && t.hideInQrLockMode) return false;
        if (state.selectedRole !== 'all' && t.role && t.role !== 'all' && t.role !== state.selectedRole) {
          return false;
        }
        return true;
      });

      tasks.forEach(function (task) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'lkc-hb-task-btn';
        var span = doc.createElement('span');
        span.textContent = task.label;
        var arrow = doc.createElement('span');
        arrow.className = 'lkc-hb-task-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '›';
        btn.appendChild(span);
        btn.appendChild(arrow);
        btn.addEventListener('click', function () {
          state.selectedTaskId = task.id;
          renderPanel();
          els.body.scrollTop = 0;
        });
        list.appendChild(btn);
      });

      els.body.appendChild(list);
    }

    function renderAnswerView(view, task) {
      var qBubble = doc.createElement('div');
      qBubble.className = 'lkc-hb-answer-q';
      qBubble.textContent = task.label;
      els.body.appendChild(qBubble);

      var card = doc.createElement('div');
      card.className = 'lkc-hb-answer-card';

      var summary = doc.createElement('p');
      summary.className = 'lkc-hb-summary';
      appendRichText(doc, summary, task.summary);
      card.appendChild(summary);

      // Show spotlight tour CTA if any step has a selector or selectors array
      var hasTour = Array.isArray(task.steps) && task.steps.some(function (s) {
        return s && typeof s === 'object' && (s.selector || (Array.isArray(s.selectors) && s.selectors.length > 0) || s.fallbackSelector);
      });
      if (hasTour) {
        var currentPageMatches = (detectActiveViewId() === view.id);
        var tourBtn = doc.createElement('button');
        tourBtn.type = 'button';
        tourBtn.className = 'lkc-hb-tour-cta';
        tourBtn.textContent = currentPageMatches
          ? '✨ 帶我在畫面上高亮指路'
          : '💡 目前不在「' + view.title + '」，請先切換至該頁';
        if (!currentPageMatches) {
          tourBtn.disabled = true;
          tourBtn.style.opacity = '0.62';
          tourBtn.style.boxShadow = 'none';
          tourBtn.style.cursor = 'not-allowed';
        } else {
          tourBtn.addEventListener('click', function () {
            startTour(task);
          });
        }
        card.appendChild(tourBtn);
      }

      // Steps
      var ol = doc.createElement('ol');
      ol.className = 'lkc-hb-steps';
      task.steps.forEach(function (step, idx) {
        var text = typeof step === 'string' ? step : step.text;
        var li = doc.createElement('li');
        li.className = 'lkc-hb-step-item';
        var num = doc.createElement('span');
        num.className = 'lkc-hb-step-num';
        num.textContent = String(idx + 1);
        var body = doc.createElement('span');
        appendRichText(doc, body, text);
        li.appendChild(num);
        li.appendChild(body);
        ol.appendChild(li);
      });
      card.appendChild(ol);

      // Optional color/status legend
      if (Array.isArray(task.legend) && task.legend.length > 0) {
        var ul = doc.createElement('ul');
        ul.className = 'lkc-hb-legend';
        task.legend.forEach(function (item) {
          var li = doc.createElement('li');
          li.className = 'lkc-hb-legend-item';
          var sw = doc.createElement('span');
          sw.className = 'lkc-hb-swatch';
          sw.style.background = item.color || '#ffffff';
          var tx = doc.createElement('span');
          appendRichText(doc, tx, item.text || '');
          li.appendChild(sw);
          li.appendChild(tx);
          ul.appendChild(li);
        });
        card.appendChild(ul);
      }

      // Optional warning note
      if (task.note) {
        var note = doc.createElement('div');
        note.className = 'lkc-hb-note';
        note.appendChild(doc.createTextNode('⚠️ '));
        appendRichText(doc, note, task.note);
        card.appendChild(note);
      }

      els.body.appendChild(card);

      // Related next questions
      if (Array.isArray(task.next) && task.next.length > 0) {
        var nextWrap = doc.createElement('div');
        nextWrap.className = 'lkc-hb-next';
        var nextTitle = doc.createElement('p');
        nextTitle.className = 'lkc-hb-next-title';
        nextTitle.textContent = '你可能還想問';
        nextWrap.appendChild(nextTitle);

        var chips = doc.createElement('div');
        chips.className = 'lkc-hb-chips';
        task.next.forEach(function (nextId) {
          var nextFound = findTaskById(nextId);
          if (!nextFound) return;
          var chip = doc.createElement('button');
          chip.type = 'button';
          chip.className = 'lkc-hb-chip';
          chip.textContent = nextFound.task.label;
          chip.addEventListener('click', function () {
            state.activeViewId = nextFound.view.id;
            state.selectedTaskId = nextFound.task.id;
            renderPanel();
            els.body.scrollTop = 0;
          });
          chips.appendChild(chip);
        });
        nextWrap.appendChild(chips);
        els.body.appendChild(nextWrap);
      }

      // Back button
      var backRow = doc.createElement('div');
      backRow.className = 'lkc-hb-back-row';
      var backBtn = doc.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'lkc-hb-back-btn';
      backBtn.textContent = '← 回問題清單';
      backBtn.addEventListener('click', function () {
        state.selectedTaskId = '';
        renderPanel();
      });
      backRow.appendChild(backBtn);
      els.body.appendChild(backRow);
    }

    function normalizeStep(step) {
      if (typeof step === 'string') return { text: step };
      return step;
    }

    function queryAllVisible(selector) {
      if (!selector || typeof doc.querySelectorAll !== 'function') return [];
      var list;
      try {
        list = doc.querySelectorAll(selector);
      } catch (e) {
        return [];
      }
      var result = [];
      for (var i = 0; i < list.length; i++) {
        if (isElementVisible(list[i], win)) result.push(list[i]);
      }
      return result;
    }

    function findTourTargets(stepObj) {
      if (!stepObj) return { els: [], usedFallback: false };
      if (Array.isArray(stepObj.selectors) && stepObj.selectors.length > 0) {
        var collected = [];
        for (var i = 0; i < stepObj.selectors.length; i++) {
          var matches = queryAllVisible(stepObj.selectors[i]);
          for (var j = 0; j < matches.length; j++) {
            if (collected.indexOf(matches[j]) === -1) collected.push(matches[j]);
          }
        }
        if (collected.length > 0) return { els: collected, usedFallback: false };
      }
      if (stepObj.selector) {
        var direct = queryVisible(doc, win, stepObj.selector);
        if (direct) return { els: [direct], usedFallback: false };
      }
      if (stepObj.fallbackSelector) {
        var fb = queryVisible(doc, win, stepObj.fallbackSelector);
        if (fb) return { els: [fb], usedFallback: true };
      }
      return { els: [], usedFallback: false };
    }

    function startTour(task) {
      closePanel();
      state.tour = {
        task: task,
        stepIndex: 0,
        targetEls: [],
        usedFallback: false
      };
      showTourStep(0);
    }

    function stopTour() {
      state.tour = null;
      if (rafId && win && win.cancelAnimationFrame) {
        win.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (els.shield) els.shield.hidden = true;
      if (els.spotRing) els.spotRing.hidden = true;
      if (els.tourCard) els.tourCard.hidden = true;
    }

    function prevTourStep() {
      if (!state.tour || state.tour.stepIndex <= 0) return;
      showTourStep(state.tour.stepIndex - 1);
    }

    function nextTourStep() {
      if (!state.tour) return;
      var total = state.tour.task.steps.length;
      if (state.tour.stepIndex + 1 >= total) {
        stopTour();
        return;
      }
      showTourStep(state.tour.stepIndex + 1);
    }

    function showTourStep(index) {
      if (!state.tour) return;
      var steps = state.tour.task.steps;
      var stepObj = normalizeStep(steps[index]);
      var found = findTourTargets(stepObj);
      state.tour.stepIndex = index;
      state.tour.targetEls = found.els;
      state.tour.usedFallback = found.usedFallback;

      if (found.els.length > 0 && typeof found.els[0].scrollIntoView === 'function') {
        var reduce = win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
        try {
          found.els[0].scrollIntoView({
            behavior: reduce ? 'auto' : 'smooth',
            block: 'center',
            inline: 'nearest'
          });
        } catch (e) {
          found.els[0].scrollIntoView();
        }
      }

      renderTourCard(stepObj, index, steps.length, found);
      positionTourOverlay();

      // Re-measure after smooth scroll finishes
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(function () {
        settleTimer = null;
        if (state.tour && state.tour.stepIndex === index) {
          positionTourOverlay();
        }
      }, 360);
    }

    function renderTourCard(stepObj, index, total, found) {
      var card = els.tourCard;
      while (card.firstChild) card.removeChild(card.firstChild);

      var meta = doc.createElement('div');
      meta.className = 'lkc-hb-tour-meta';
      var prog = doc.createElement('span');
      prog.className = 'lkc-hb-tour-progress';
      prog.textContent = '步驟 ' + (index + 1) + ' / ' + total;
      var quitBtn = doc.createElement('button');
      quitBtn.type = 'button';
      quitBtn.className = 'lkc-hb-tour-btn lkc-hb-tour-btn-ghost';
      quitBtn.textContent = '結束 ✕';
      quitBtn.addEventListener('click', stopTour);
      meta.appendChild(prog);
      meta.appendChild(quitBtn);
      card.appendChild(meta);

      var title = doc.createElement('div');
      title.className = 'lkc-hb-tour-title';
      title.textContent = stepObj.title || state.tour.task.label;
      card.appendChild(title);

      var text = doc.createElement('p');
      text.className = 'lkc-hb-tour-text';
      appendRichText(doc, text, stepObj.text);
      card.appendChild(text);

      var hasSelectorDef = Boolean(stepObj.selector || (Array.isArray(stepObj.selectors) && stepObj.selectors.length > 0));
      var hasVisibleTarget = found.els.length > 0;
      if (hasSelectorDef && !hasVisibleTarget) {
        var fbHint = doc.createElement('div');
        fbHint.className = 'lkc-hb-tour-fallback';
        fbHint.textContent = stepObj.hiddenHint || '目前畫面上尚未顯示此按鈕（可能在視窗內或此模式已隱藏），請先參考上方文字說明。';
        card.appendChild(fbHint);
      } else if (found.usedFallback && stepObj.fallbackHint) {
        var fbNote = doc.createElement('div');
        fbNote.className = 'lkc-hb-tour-fallback';
        fbNote.textContent = stepObj.fallbackHint;
        card.appendChild(fbNote);
      }

      if (stepObj.note) {
        var note = doc.createElement('div');
        note.className = 'lkc-hb-note';
        note.appendChild(doc.createTextNode('⚠️ '));
        appendRichText(doc, note, stepObj.note);
        card.appendChild(note);
      }

      var actions = doc.createElement('div');
      actions.className = 'lkc-hb-tour-actions';
      var leftHint = doc.createElement('span');
      leftHint.style.fontSize = '0.74rem';
      leftHint.style.color = '#64748b';
      leftHint.textContent = hasVisibleTarget ? '亮框為目標位置' : '文字導覽';

      var btnGroup = doc.createElement('div');
      btnGroup.className = 'lkc-hb-tour-btn-group';
      var prevBtn = doc.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'lkc-hb-tour-btn';
      prevBtn.textContent = '上一步';
      prevBtn.disabled = index === 0;
      prevBtn.addEventListener('click', prevTourStep);

      var nextBtn = doc.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'lkc-hb-tour-btn lkc-hb-tour-btn-primary';
      nextBtn.textContent = index + 1 >= total ? '完成' : '下一步';
      nextBtn.addEventListener('click', nextTourStep);

      btnGroup.appendChild(prevBtn);
      btnGroup.appendChild(nextBtn);
      actions.appendChild(leftHint);
      actions.appendChild(btnGroup);
      card.appendChild(actions);

      card.hidden = false;
      els.shield.hidden = false;
    }

    function scheduleTourReposition() {
      if (!state.tour) return;
      if (rafId) return;
      if (win && win.requestAnimationFrame) {
        rafId = win.requestAnimationFrame(function () {
          rafId = null;
          positionTourOverlay();
        });
      } else {
        positionTourOverlay();
      }
    }

    function positionTourOverlay() {
      if (!state.tour) return;
      var targets = (state.tour.targetEls || []).filter(function (el) {
        return isElementVisible(el, win);
      });
      var vw = (win && win.innerWidth) || 390;
      var vh = (win && win.innerHeight) || 844;
      var isMobile = vw <= 640;

      var rects = targets.map(function (el) { return el.getBoundingClientRect(); });
      var rect = computeUnionRect(rects);
      if (!rect) {
        els.spotRing.hidden = true;
        els.shield.classList.add('is-dimmed');
        els.tourCard.classList.remove('dock-top', 'dock-bottom');
        els.tourCard.classList.add('dock-center');
        return;
      }

      var pad = 6;
      var top = Math.max(4, rect.top - pad);
      var left = Math.max(4, rect.left - pad);
      var width = Math.min(vw - left - 4, rect.width + pad * 2);
      var height = Math.min(vh - top - 4, rect.height + pad * 2);

      var wasHidden = els.spotRing.hidden;
      if (wasHidden) {
        els.spotRing.style.transition = 'none';
      }
      els.shield.classList.remove('is-dimmed');
      els.spotRing.hidden = false;
      els.spotRing.style.top = top + 'px';
      els.spotRing.style.left = left + 'px';
      els.spotRing.style.width = Math.max(24, width) + 'px';
      els.spotRing.style.height = Math.max(24, height) + 'px';
      if (wasHidden) {
        void els.spotRing.offsetWidth;
        els.spotRing.style.transition = '';
      }

      var placement = computeTourPlacement(rect, vh, isMobile);
      els.tourCard.classList.remove('dock-top', 'dock-bottom', 'dock-center');
      els.tourCard.classList.add(placement === 'top' ? 'dock-top' : 'dock-bottom');
    }

    buildUI();

    return {
      open: openPanel,
      close: closePanel,
      startTour: function (taskId) {
        var found = findTaskById(taskId);
        if (found) startTour(found.task);
      },
      stopTour: stopTour,
      syncVisibility: syncVisibility,
      getState: function () {
        return {
          isOpen: state.isOpen,
          activeViewId: state.activeViewId,
          selectedTaskId: state.selectedTaskId,
          hiddenByRule: state.hiddenByRule,
          tourStepIndex: state.tour ? state.tour.stepIndex : -1
        };
      }
    };
  }

  function autoInit() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (window._lkcHelpBotInstance) return;
    var scriptEl = document.currentScript;
    if (!scriptEl) {
      var scripts = document.querySelectorAll('script[src*="help-bot.js"]');
      scriptEl = scripts.length ? scripts[scripts.length - 1] : null;
    }
    var run = function () {
      if (window._lkcHelpBotInstance) return;
      window._lkcHelpBotInstance = createController({ scriptEl: scriptEl });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
      run();
    }
  }

  autoInit();

  return {
    createController: createController,
    parseRichTextSegments: parseRichTextSegments,
    computeTourPlacement: computeTourPlacement,
    computeUnionRect: computeUnionRect,
    resolveTheme: resolveTheme,
    SYSTEM_THEMES: SYSTEM_THEMES,
    validateHelpData: validateHelpData,
    resolveHelpSrc: resolveHelpSrc
  };
});
