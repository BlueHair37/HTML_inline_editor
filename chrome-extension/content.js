/* 인라인 요소 편집기 - content script (CSS 내장) */

(function () {
  if (window.__iceEditorLoaded) return;
  window.__iceEditorLoaded = true;

  // ====== CSS 인라인 주입 ======
  var style = document.createElement('style');
  style.textContent = `
    body.ice-edit-mode *:not(.ice-editor):not(.ice-editor *):hover {
      outline: 2px dashed #4f46e5 !important;
      outline-offset: 1px !important;
      cursor: pointer !important;
    }
    body.ice-edit-mode .ice-editing {
      outline: 2px solid #4f46e5 !important;
      outline-offset: 1px !important;
      background: rgba(79,70,229,0.08) !important;
    }
    .ice-badge {
      position: fixed; top: 12px; right: 12px;
      background: #1a1a2e; color: #fff;
      padding: 8px 16px; border-radius: 20px;
      font-size: 13px; font-family: -apple-system, "Malgun Gothic", sans-serif;
      z-index: 2147483646; box-shadow: 0 2px 10px rgba(0,0,0,0.3);
      display: flex; align-items: center; gap: 8px;
    }
    .ice-badge .dot {
      width: 8px; height: 8px; border-radius: 50%;
      background: #22c55e; animation: ice-pulse 1.5s infinite;
    }
    @keyframes ice-pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .ice-editor {
      position: fixed; background: #1a1a2e; color: #fff;
      border-radius: 8px; padding: 14px; min-width: 340px; max-width: 440px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.4); z-index: 2147483647;
      font-family: -apple-system, "Malgun Gothic", sans-serif;
    }
    .ice-editor * { box-sizing: border-box; }
    .ice-editor .ice-header {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #2d2d44;
    }
    .ice-editor .ice-tag { font-size: 12px; color: #8b8ba7; font-family: Consolas, monospace; }
    .ice-editor .ice-close {
      background: none; border: none; color: #8b8ba7; cursor: pointer;
      font-size: 18px; line-height: 1; padding: 0 4px;
    }
    .ice-editor .ice-close:hover { color: #fff; }
    .ice-editor label {
      display: block; font-size: 11px; color: #8b8ba7; margin: 10px 0 4px;
    }
    .ice-editor input[type="text"], .ice-editor textarea {
      width: 100%; background: #2d2d44; color: #fff;
      border: 1px solid #3d3d55; border-radius: 4px; padding: 8px;
      font-size: 13px; font-family: inherit; outline: none;
    }
    .ice-editor input:focus, .ice-editor textarea:focus { border-color: #4f46e5; }
    .ice-editor textarea { resize: vertical; min-height: 60px; }
    .ice-editor .ice-attr-row {
      display: flex; gap: 6px; margin-bottom: 6px;
    }
    .ice-editor .ice-attr-row input { flex: 1; }
    .ice-editor .ice-attr-del {
      background: #dc2626; border: none; color: #fff; border-radius: 4px;
      padding: 6px 8px; cursor: pointer; font-size: 12px; flex-shrink: 0;
    }
    .ice-editor .ice-actions { display: flex; gap: 8px; margin-top: 12px; }
    .ice-editor .ice-actions button {
      flex: 1; padding: 8px; border: none; border-radius: 4px; cursor: pointer; font-size: 13px;
    }
    .ice-editor .ice-btn-apply { background: #16a34a; color: #fff; }
    .ice-editor .ice-btn-add { background: #2d2d44; color: #8b8ba7; border: 1px solid #3d3d55 !important; }
    .ice-editor .ice-btn-add:hover { color: #fff; }
    .ice-editor .ice-btn-del { background: #dc2626; color: #fff; }
    .ice-editor .ice-info { margin-top: 8px; font-size: 11px; color: #8b8ba7; text-align: center; }
    .ice-toast {
      position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
      background: #1a1a2e; color: #fff; padding: 10px 24px; border-radius: 8px;
      font-size: 13px; font-family: -apple-system, "Malgun Gothic", sans-serif;
      z-index: 2147483647; box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      opacity: 0; transition: opacity 0.3s; pointer-events: none;
    }
    .ice-toast.show { opacity: 1; }
  `;
  (document.head || document.documentElement).appendChild(style);

  var editMode = false;
  var currentEditor = null;
  var currentElement = null;

  // ====== 메시지 리스너 ======
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (msg.type === 'ice-toggle') {
      setEditMode(msg.enabled);
      sendResponse({ ok: true, enabled: editMode });
    } else if (msg.type === 'ice-ping') {
      sendResponse({ ok: true });
    }
    return true;
  });

  // 초기 상태 복원
  try {
    chrome.storage.local.get(['iceEditMode'], function (result) {
      if (result && result.iceEditMode === true) setEditMode(true);
    });
  } catch (e) {}

  function setEditMode(on) {
    editMode = on;
    document.body.classList.toggle('ice-edit-mode', on);
    try { chrome.storage.local.set({ iceEditMode: on }); } catch (e) {}
    if (!on) closeEditor();

    if (on && !document.querySelector('.ice-badge')) {
      var badge = document.createElement('div');
      badge.className = 'ice-badge';
      badge.innerHTML = '<span class="dot"></span> 편집 모드 ON';
      document.body.appendChild(badge);
    }
    var b = document.querySelector('.ice-badge');
    if (b) b.style.display = on ? 'flex' : 'none';

    showToast(on ? '편집 모드 활성화' : '편집 모드 비활성화');
  }

  // ====== 클릭 처리 ======
  document.addEventListener('click', function (e) {
    if (!editMode) return;
    if (currentEditor && currentEditor.contains(e.target)) return;

    var target = e.target;
    if (!target || target === document.body || target === document.documentElement) return;
    if (target.classList && target.classList.contains('ice-badge')) return;
    if (target.closest && (target.closest('.ice-editor') || target.closest('.ice-badge'))) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (currentElement === target && currentEditor) { closeEditor(); return; }
    closeEditor();
    openEditor(target);
  }, true);

  document.addEventListener('mousedown', function (e) {
    if (currentEditor && !currentEditor.contains(e.target) && e.target !== currentElement) {
      closeEditor();
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeEditor();
  });

  // ====== 에디터 열기 ======
  function openEditor(element) {
    currentElement = element;
    element.classList.add('ice-editing');

    var rect = element.getBoundingClientRect();
    var tag = element.tagName.toLowerCase();
    var text = element.innerText || element.textContent || '';
    var isInput = tag === 'input' || tag === 'textarea';
    var isSelect = tag === 'select';
    var isImg = tag === 'img';

    var attrs = [];
    for (var i = 0; i < element.attributes.length; i++) {
      var a = element.attributes[i];
      if (a.name !== 'class') attrs.push({ name: a.name, value: a.value });
    }

    var editor = document.createElement('div');
    editor.className = 'ice-editor';
    currentEditor = editor;

    var h = '<div class="ice-header"><span class="ice-tag">&lt;' + tag + '&gt;</span><button class="ice-close">&times;</button></div>';

    if (isInput) {
      h += '<label>value</label><input type="text" class="ice-val" value="' + escAttr(element.value || '') + '">';
      if (tag === 'input') h += '<label>type</label><input type="text" class="ice-type" value="' + escAttr(element.type || 'text') + '">';
    } else if (isSelect) {
      h += '<label>선택된 값</label><input type="text" class="ice-val" value="' + escAttr(element.value || '') + '">';
    } else if (!isImg) {
      h += '<label>텍스트 내용</label><textarea class="ice-text">' + escHtml(text) + '</textarea>';
    }

    var skip = isInput ? ['value','type'] : (isSelect ? ['value'] : []);
    h += '<label>속성 (class 제외)</label><div class="ice-attrs">';
    attrs.forEach(function (a) {
      if (skip.indexOf(a.name) >= 0) return;
      h += '<div class="ice-attr-row"><input type="text" class="ice-an" value="' + escAttr(a.name) + '" placeholder="속성명"><input type="text" class="ice-av" value="' + escAttr(a.value) + '" placeholder="값"><button class="ice-attr-del">✕</button></div>';
    });
    h += '</div>';

    h += '<div class="ice-actions"><button class="ice-btn-add">+ 속성 추가</button><button class="ice-btn-apply">적용</button><button class="ice-btn-del">요소 삭제</button></div>';
    h += '<div class="ice-info">ESC로 닫기</div>';

    editor.innerHTML = h;
    document.body.appendChild(editor);

    // 위치
    var er = editor.getBoundingClientRect();
    var top = rect.bottom + window.scrollY + 8;
    var left = rect.left + window.scrollX;
    if (top + er.height > window.innerHeight + window.scrollY - 10) top = rect.top + window.scrollY - er.height - 8;
    if (top < window.scrollY + 10) top = window.scrollY + 10;
    if (left + er.width > window.innerWidth + window.scrollX - 10) left = window.innerWidth + window.scrollX - er.width - 10;
    if (left < window.scrollX + 10) left = window.scrollX + 10;
    editor.style.top = top + 'px';
    editor.style.left = left + 'px';

    // 이벤트
    editor.querySelector('.ice-close').onclick = closeEditor;
    editor.querySelector('.ice-btn-apply').onclick = function () { applyChanges(element); };
    editor.querySelector('.ice-btn-add').onclick = function () {
      var c = editor.querySelector('.ice-attrs');
      var r = document.createElement('div');
      r.className = 'ice-attr-row';
      r.innerHTML = '<input type="text" class="ice-an" placeholder="속성명"><input type="text" class="ice-av" placeholder="값"><button class="ice-attr-del">✕</button>';
      c.appendChild(r);
    };
    editor.querySelector('.ice-btn-del').onclick = function () {
      if (confirm('이 요소를 삭제하시겠습니까?')) { element.remove(); closeEditor(); showToast('요소 삭제됨'); }
    };
    editor.addEventListener('click', function (e) {
      if (e.target.classList.contains('ice-attr-del')) e.target.closest('.ice-attr-row').remove();
    });
  }

  function applyChanges(element) {
    var editor = currentEditor;
    if (!editor) return;
    var tag = element.tagName.toLowerCase();
    var isInput = tag === 'input' || tag === 'textarea';
    var isSelect = tag === 'select';

    if (isInput || isSelect) {
      var vf = editor.querySelector('.ice-val');
      if (vf) element.value = vf.value;
      if (isInput) { var tf = editor.querySelector('.ice-type'); if (tf) element.type = tf.value; }
    } else if (tag !== 'img') {
      var tx = editor.querySelector('.ice-text');
      if (tx) element.innerText = tx.value;
    }

    // class 제외 속성 제거
    var rm = [];
    for (var i = 0; i < element.attributes.length; i++) {
      if (element.attributes[i].name !== 'class') rm.push(element.attributes[i].name);
    }
    rm.forEach(function (n) { element.removeAttribute(n); });

    // 새 속성 적용
    var skip = isInput ? ['value','type'] : (isSelect ? ['value'] : []);
    editor.querySelectorAll('.ice-attr-row').forEach(function (row) {
      var n = row.querySelector('.ice-an').value.trim();
      var v = row.querySelector('.ice-av').value;
      if (n && skip.indexOf(n) < 0) element.setAttribute(n, v);
    });

    // value/type 재설정
    if (isInput) {
      var vf2 = editor.querySelector('.ice-val'); if (vf2) element.value = vf2.value;
      var tf2 = editor.querySelector('.ice-type'); if (tf2) element.type = tf2.value;
    }
    if (isSelect) { var svf = editor.querySelector('.ice-val'); if (svf) element.value = svf.value; }

    showToast('변경사항 적용됨');
    closeEditor();
  }

  function closeEditor() {
    if (currentEditor) { currentEditor.remove(); currentEditor = null; }
    if (currentElement) { currentElement.classList.remove('ice-editing'); currentElement = null; }
  }

  // ====== 토스트 ======
  var toastEl = null, toastTimer = null;
  function showToast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'ice-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
  }

  // ====== 유틸 ======
  function escHtml(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
  function escAttr(s) { return String(s).replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
})();
