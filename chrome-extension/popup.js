var toggle = document.getElementById('toggle');
var status = document.getElementById('status');

// 현재 탭 확인
chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
  var tab = tabs[0];
  if (!tab) return;
  if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))) {
    status.textContent = '이 페이지에서는 사용할 수 없습니다';
    toggle.disabled = true;
    return;
  }
  // content script가 살아있는지 확인
  chrome.tabs.sendMessage(tab.id, { type: 'ice-ping' }, function (resp) {
    if (chrome.runtime.lastError || !resp) {
      // 주입 시도
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      }).then(function () {
        // 저장된 상태 로드
        chrome.storage.local.get(['iceEditMode'], function (r) {
          var en = r && r.iceEditMode === true;
          toggle.checked = en;
          updateStatus(en);
        });
      }).catch(function () {
        status.textContent = '이 페이지에 주입할 수 없습니다';
        toggle.disabled = true;
      });
    } else {
      chrome.storage.local.get(['iceEditMode'], function (r) {
        var en = r && r.iceEditMode === true;
        toggle.checked = en;
        updateStatus(en);
      });
    }
  });
});

toggle.addEventListener('change', function () {
  var enabled = toggle.checked;
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs[0];
    if (!tab) return;

    // content script에 토글 메시지
    chrome.tabs.sendMessage(tab.id, { type: 'ice-toggle', enabled: enabled }, function (resp) {
      if (chrome.runtime.lastError || !resp) {
        // 주입 후 재시도
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        }).then(function () {
          setTimeout(function () {
            chrome.tabs.sendMessage(tab.id, { type: 'ice-toggle', enabled: enabled }, function () {
              updateStatus(enabled);
            });
          }, 300);
        }).catch(function (e) {
          status.textContent = '오류: ' + e.message;
          toggle.checked = !enabled;
        });
      } else {
        updateStatus(enabled);
      }
    });
  });
});

function updateStatus(enabled) {
  if (enabled) {
    status.textContent = '✅ 활성화됨 — 요소를 클릭하세요';
    status.className = 'status on';
  } else {
    status.textContent = '비활성화됨';
    status.className = 'status off';
  }
}
