/* ============================================================
   keynote-fix.js
   用途：修复 Pages/Keynote 导出 HTML 在各端显示过小、位置偏移的问题
   使用：在 index.html 的 <head> 中引入（需在 main.js 之前加载）
   <script src="keynote-fix.js"></script>
   原理：
   1. 劫持内部 DisplayManager 的 isFullscreen 属性，让播放器
      按窗口大小自动缩放，而不是被限制为幻灯片原始尺寸
   2. 用 MutationObserver 监听 #stage 尺寸，用 transform 强制
      等比缩放并居中，完全覆盖 main.js 的错误 left/top 计算
   ============================================================ */

(function () {

  /* ── 1. patch isFullscreen ────────────────────────────────
     main.js 里有这段逻辑：
       fe.isFullscreen || A > this.showWidth && (A = this.showWidth)
     非全屏时 stage 宽度被限制为幻灯片原始宽度，不会随窗口缩放。
     把 isFullscreen 永远返回 true 来绕过这个限制。
  ──────────────────────────────────────────────────────────── */
  var _origDefineProperty = Object.defineProperty;

  function patchIsFullscreen(obj) {
    try {
      _origDefineProperty(obj, 'isFullscreen', {
        get: function () { return true; },
        set: function () { /* 忽略写入 */ },
        configurable: true
      });
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts++;
      // 遍历全局变量，找含 isFullscreen + layoutDisplay 的 DisplayManager 实例
      for (var key in window) {
        try {
          var obj = window[key];
          if (obj && typeof obj === 'object' &&
              'isFullscreen' in obj &&
              typeof obj.layoutDisplay === 'function') {
            patchIsFullscreen(obj);
            obj.layoutDisplay();
            clearInterval(timer);
            return;
          }
        } catch (e) {}
      }
      if (attempts > 100) clearInterval(timer);
    }, 100);
  });


  /* ── 2. transform 居中缩放（兜底 + 修正 left/top）──────────
     CSS 已通过 !important 锁死 #stage 的 top/left 为 0，
     这里用 transform: translate(offsetX, offsetY) scale(s)
     来实现等比缩放并精准居中，兼容所有屏幕尺寸。
  ──────────────────────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    var stage = null;
    var hp = null;

    function applyTransform() {
      if (!stage) stage = document.getElementById('stage');
      if (!hp)    hp    = document.getElementById('hyperlinkPlane');
      if (!stage) return;

      var stageW = parseFloat(stage.style.width);
      var stageH = parseFloat(stage.style.height);
      if (!stageW || !stageH) return;

      var isPortrait = window.innerHeight > window.innerWidth;

      // 竖屏时 stageArea 已旋转 90°，可用宽高需对调
      var vw = isPortrait ? window.innerHeight : window.innerWidth;
      var vh = isPortrait ? window.innerWidth  : window.innerHeight;

      // 等比缩放，以较小方向为基准（保留黑边）
      var scale = Math.min(vw / stageW, vh / stageH);

      // 居中偏移：top/left 已被 CSS 锁为 0，transform 从 (0,0) 出发平移
      var offsetX = (vw - stageW * scale) / 2;
      var offsetY = (vh - stageH * scale) / 2;

      var t = 'translate(' + offsetX + 'px,' + offsetY + 'px) scale(' + scale + ')';

      stage.style.transformOrigin = '0 0';
      stage.style.transform = t;
      // 确保 position 是 absolute/fixed，transform 才能生效
      if (stage.style.position !== 'absolute' && stage.style.position !== 'fixed') {
        stage.style.position = 'absolute';
      }

      if (hp) {
        hp.style.transformOrigin = '0 0';
        hp.style.transform = t;
        if (hp.style.position !== 'absolute' && hp.style.position !== 'fixed') {
          hp.style.position = 'absolute';
        }
      }
    }

    // 等 #stage 出现后开始监听
    var checkTimer = setInterval(function () {
      var s = document.getElementById('stage');
      if (s) {
        clearInterval(checkTimer);
        // 监听 style 属性变化（main.js 修改 width/height 时重新计算）
        new MutationObserver(applyTransform)
          .observe(s, { attributes: true, attributeFilter: ['style'] });
        applyTransform();
      }
    }, 200);

    // 窗口尺寸变化时重新计算
    window.addEventListener('resize', function () {
      setTimeout(applyTransform, 200);
    });
  });

})();
