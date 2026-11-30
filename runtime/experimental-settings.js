(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Experimental Features (isolated from standard UI settings).
  // All features default to OFF so existing projects are unaffected.
  // ---------------------------------------------------------------------------
  const num = (key, label, def, min, max, step) => ({ key, label, type: 'number', def, min, max, step });
  const color = (key, label, def) => ({ key, label, type: 'color', def });
  const check = (key, label, def) => ({ key, label, type: 'check', def });
  const pick = (key, label, def, options) => ({ key, label, type: 'select', def, options });
  const text = (key, label, def, maxLength) => ({ key, label, type: 'text', def, maxLength: maxLength || 12 });
  const textarea = (key, label, def, maxLength, placeholder) => ({
    key, label, type: 'textarea', def, maxLength: maxLength || 4000, placeholder: placeholder || ''
  });

  const GROUPS = [
    {
      id: 'expAdvanceHint',
      title: '送りマーク（▼）のカスタマイズ',
      note: 'メッセージ末尾の送りマークの文字・大きさ・色・位置・点滅を個別に設定できます。',
      fields: [
        check('expAdvanceHintEnabled', 'この実験的機能を有効にする', false),
        text('expAdvanceHintText', '送りマークの文字', '▼', 8),
        num('expAdvanceHintSize', '文字の大きさ（%）', 1, 0.5, 4, 0.05),
        color('expAdvanceHintColor', '文字の色', '#ffffff'),
        num('expAdvanceHintRight', '右端からの位置（%）', 2, 0, 20, 0.25),
        num('expAdvanceHintBottom', '下端からの位置（%）', 7, 0, 30, 0.5),
        check('expAdvanceHintBlink', '点滅アニメーションを有効にする', true)
      ]
    },
    {
      id: 'expStageStyle',
      title: '舞台・立ち絵演出の拡張',
      note: 'ステージ背景色・角丸・立ち絵のアニメーション速度・画面全体の色調フィルターを変更します。',
      fields: [
        check('expStageStyleEnabled', 'この実験的機能を有効にする', false),
        color('expStageBgColor', '舞台の背景色', '#171923'),
        num('expStageRadius', '舞台の角の丸さ（%）', 0.7, 0, 5, 0.05),
        num('expSpriteMoveSec', '立ち絵の移動時間（秒）', 0.35, 0, 2, 0.05),
        num('expSpriteFadeSec', '立ち絵のフェード時間（秒）', 0.25, 0, 2, 0.05),
        pick('expStageFilter', '画面の色調フィルター', 'none', [
          ['none', 'なし（標準）'],
          ['sepia', 'セピア調'],
          ['grayscale', 'モノクロ'],
          ['vivid', '鮮やか'],
          ['dim', '暗め・シリアス']
        ])
      ]
    },
    {
      id: 'expControlAndCss',
      title: 'キーボード操作・UI非表示＆カスタムCSS',
      note: 'キーボードでの操作（Enter/Space送り・Lログ・Aオート・Sスキップ・HでUI非表示）と自由なCSS上書きを有効にします。',
      fields: [
        check('expKeyboardEnabled', 'キーボード操作を有効にする（Enter/Space:送り, L:ログ, A:オート, S:スキップ, H:UI非表示）', false),
        check('expCustomCssEnabled', 'カスタムCSSによる自由スタイル上書きを有効にする', false),
        textarea('expCustomCss', 'カスタムCSS（.nv-player-shell 配下などのスタイルを記述）', '', 4000, '/* 例:\n.nv-dialogue-box::before { backdrop-filter: blur(6px); }\n*/')
      ]
    }
  ];

  const FIELDS = GROUPS.reduce((all, group) => all.concat(group.fields), []);

  function defaults() {
    const result = {};
    FIELDS.forEach(field => { result[field.key] = field.def; });
    return result;
  }

  function normalize(value) {
    const source = value && typeof value === 'object' ? value : {};
    const result = {};
    FIELDS.forEach(field => {
      const raw = source[field.key];
      switch (field.type) {
        case 'number': {
          const numeric = raw === '' || raw === null || raw === undefined ? NaN : Number(raw);
          result[field.key] = Number.isFinite(numeric) ? Math.min(field.max, Math.max(field.min, numeric)) : field.def;
          break;
        }
        case 'color':
          result[field.key] = /^#[0-9a-f]{6}$/i.test(String(raw)) ? String(raw).toLowerCase() : field.def;
          break;
        case 'check':
          result[field.key] = typeof raw === 'boolean' ? raw : field.def;
          break;
        case 'select':
          result[field.key] = field.options.some(option => option[0] === raw) ? raw : field.def;
          break;
        case 'text': {
          const clean = typeof raw === 'string' ? raw.replace(/[\r\n]+/g, ' ').trim().slice(0, field.maxLength) : '';
          result[field.key] = clean || field.def;
          break;
        }
        case 'textarea':
          result[field.key] = typeof raw === 'string' ? raw.slice(0, field.maxLength) : field.def;
          break;
        default:
          result[field.key] = field.def;
      }
    });
    return result;
  }

  root.NovelCore = root.NovelCore || {};
  root.NovelCore.ExperimentalSettings = { GROUPS, FIELDS, defaults, normalize };
})(typeof window !== 'undefined' ? window : globalThis);
