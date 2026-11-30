(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Fonts
  // ---------------------------------------------------------------------------
  // `bold: true` means the family is known to ship a 700 weight, so it is requested together with 400.
  // Families without the flag are requested as plain regular text to avoid a 400 error from Google Fonts.
  const FONT_CATALOG = [
    { name: 'Noto Sans JP', label: 'Noto Sans JP（標準的なゴシック体）', kind: 'sans', bold: true },
    { name: 'Noto Serif JP', label: 'Noto Serif JP（標準的な明朝体）', kind: 'serif', bold: true },
    { name: 'M PLUS Rounded 1c', label: 'M PLUS Rounded 1c（丸ゴシック）', kind: 'sans', bold: true },
    { name: 'Zen Maru Gothic', label: 'Zen Maru Gothic（やわらかい丸ゴシック）', kind: 'sans', bold: true },
    { name: 'Zen Kaku Gothic New', label: 'Zen Kaku Gothic New（すっきりしたゴシック）', kind: 'sans', bold: true },
    { name: 'BIZ UDPGothic', label: 'BIZ UDPゴシック（読みやすさ重視）', kind: 'sans', bold: true },
    { name: 'BIZ UDPMincho', label: 'BIZ UDP明朝（読みやすさ重視）', kind: 'serif', bold: true },
    { name: 'Zen Old Mincho', label: 'Zen Old Mincho（古風な明朝体）', kind: 'serif' },
    { name: 'Shippori Mincho', label: 'しっぽり明朝（情緒のある明朝体）', kind: 'serif' },
    { name: 'Kaisei Opti', label: 'Kaisei Opti（端正な楷書風）', kind: 'serif' },
    { name: 'Klee One', label: 'Klee One（教科書風の手書き）', kind: 'sans' },
    { name: 'Kosugi Maru', label: '小杉丸ゴシック', kind: 'sans' },
    { name: 'Sawarabi Mincho', label: 'さわらび明朝', kind: 'serif' },
    { name: 'Sawarabi Gothic', label: 'さわらびゴシック', kind: 'sans' },
    { name: 'Yusei Magic', label: 'ユウセイマジック（マジックペン風）', kind: 'sans' },
    { name: 'Yomogi', label: 'よもぎ（手書き風）', kind: 'sans' },
    { name: 'Kiwi Maru', label: 'Kiwi Maru（やさしい丸文字）', kind: 'serif' },
    { name: 'Hachi Maru Pop', label: 'はちまるポップ（ポップ体）', kind: 'sans' },
    { name: 'Mochiy Pop One', label: 'モッチーポップ（ポップ体）', kind: 'sans' },
    { name: 'DotGothic16', label: 'ドットゴシック16（ドット文字）', kind: 'sans' },
    { name: 'Yuji Syuku', label: '佑字 粛（毛筆風）', kind: 'serif' },
    { name: 'Dela Gothic One', label: 'Dela Gothic One（極太ゴシック）', kind: 'sans' },
    { name: 'Reggae One', label: 'Reggae One（インパクトのある太字）', kind: 'sans' },
    { name: 'Rampart One', label: 'Rampart One（立体ふうの装飾体）', kind: 'sans' },
    { name: 'Zen Antique', label: 'Zen Antique（アンティーク明朝）', kind: 'serif' }
  ];

  const SYSTEM_FONTS = [
    { value: '"Yu Gothic UI", "Meiryo", sans-serif', label: '標準（游ゴシック・メイリオ）' },
    { value: '"Yu Mincho", "Hiragino Mincho ProN", "MS PMincho", serif', label: '明朝体（游明朝）' },
    { value: '"Meiryo", "Yu Gothic UI", sans-serif', label: 'メイリオ' }
  ];

  const DEFAULT_FONT = SYSTEM_FONTS[0].value;
  const FALLBACK_STACK = { sans: '"Yu Gothic UI", "Meiryo", sans-serif', serif: '"Yu Mincho", "Hiragino Mincho ProN", serif' };
  const GOOGLE_PREFIX = 'google:';

  function sanitizeGoogleName(name) {
    const clean = String(name || '').replace(/\s+/g, ' ').trim();
    return /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/.test(clean) ? clean : '';
  }

  function isGoogleFont(value) {
    return typeof value === 'string' && value.startsWith(GOOGLE_PREFIX) && Boolean(sanitizeGoogleName(value.slice(GOOGLE_PREFIX.length)));
  }

  function googleFontName(value) {
    return isGoogleFont(value) ? sanitizeGoogleName(value.slice(GOOGLE_PREFIX.length)) : '';
  }

  function catalogEntry(name) {
    return FONT_CATALOG.find(font => font.name === name) || null;
  }

  function googleFontUrl(name) {
    const clean = sanitizeGoogleName(name);
    if (!clean) return '';
    const entry = catalogEntry(clean);
    const family = clean.replace(/ /g, '+');
    return `https://fonts.googleapis.com/css2?family=${family}${entry && entry.bold ? ':wght@400;700' : ''}&display=swap`;
  }

  // Converts a stored font value to a CSS font-family string. Google fonts always get a system fallback so the
  // text stays readable while the font downloads or when the player is offline.
  function resolveFont(value, inheritValue) {
    if (value === 'inherit') return inheritValue || 'inherit';
    const name = googleFontName(value);
    if (name) {
      const entry = catalogEntry(name);
      return `"${name}", ${FALLBACK_STACK[entry ? entry.kind : 'sans']}`;
    }
    return String(value || DEFAULT_FONT);
  }

  function normalizeFont(value, fallback, allowInherit) {
    const text = typeof value === 'string' ? value.trim().slice(0, 160) : '';
    if (!text) return fallback;
    if (text === 'inherit') return allowInherit ? 'inherit' : fallback;
    if (text.startsWith(GOOGLE_PREFIX)) {
      const name = sanitizeGoogleName(text.slice(GOOGLE_PREFIX.length));
      return name ? GOOGLE_PREFIX + name : fallback;
    }
    return text;
  }

  const fontLoads = new Map();

  function ensurePreconnect() {
    if (typeof document === 'undefined' || document.head.querySelector('link[data-nv-preconnect]')) return;
    [['https://fonts.googleapis.com', false], ['https://fonts.gstatic.com', true]].forEach(([href, cors]) => {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = href;
      if (cors) link.crossOrigin = '';
      link.dataset.nvPreconnect = '1';
      document.head.append(link);
    });
  }

  // Resolves to 'loaded', 'error' (the name does not exist or the network is unavailable) or 'unavailable'.
  function loadGoogleFont(name) {
    const clean = sanitizeGoogleName(name);
    if (!clean) return Promise.resolve('error');
    if (typeof document === 'undefined') return Promise.resolve('unavailable');
    if (fontLoads.has(clean)) return fontLoads.get(clean);
    ensurePreconnect();
    const promise = new Promise(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = googleFontUrl(clean);
      link.dataset.nvGoogleFont = clean;
      link.addEventListener('load', () => {
        const probe = document.fonts && document.fonts.load
          ? Promise.race([document.fonts.load(`16px "${clean}"`, 'あAa').catch(() => []), new Promise(done => setTimeout(done, 8000))])
          : Promise.resolve();
        probe.then(() => resolve('loaded'));
      });
      link.addEventListener('error', () => {
        link.remove();
        fontLoads.delete(clean);
        resolve('error');
      });
      document.head.append(link);
    });
    fontLoads.set(clean, promise);
    return promise;
  }

  // ---------------------------------------------------------------------------
  // Field definitions. The editor builds its panels from this list, so a field added here
  // appears in the editor and is validated for both the editor and the exported game.
  // ---------------------------------------------------------------------------
  const num = (key, label, def, min, max, step, unit) => ({ key, label, type: 'number', def, min, max, step, unit });
  const color = (key, label, def) => ({ key, label, type: 'color', def });
  const check = (key, label, def) => ({ key, label, type: 'check', def });
  const pick = (key, label, def, options) => ({ key, label, type: 'select', def, options });
  const text = (key, label, def, maxLength) => ({ key, label, type: 'text', def, maxLength: maxLength || 12 });
  const font = (key, label, def) => ({ key, label, type: 'font', def });

  const ANCHORS = [
    ['bottom-right', '右下'], ['bottom-left', '左下'], ['bottom-center', '下の中央'],
    ['top-right', '右上'], ['top-left', '左上'], ['top-center', '上の中央']
  ];

  const GROUPS = [
    {
      id: 'uiFont', title: '共通フォント（ボタン・選択肢・ログ・設定画面）',
      fields: [font('uiFont', 'フォント', DEFAULT_FONT)]
    },
    {
      id: 'toolbarLayout', title: '操作ボタンの配置（ログ・オート・スキップなど）',
      note: '「画面の外」はゲーム画面の上下に、「画面の中」はゲーム画面に重ねて表示します。位置の数値は画面の横幅を100%とした割合です。',
      fields: [
        pick('toolbarPlacement', '表示場所', 'outside', [['outside', '画面の外（ゲーム画面の上下）'], ['inside', '画面の中（ゲーム画面に重ねる）']]),
        pick('toolbarAnchor', '基準位置', 'bottom-right', ANCHORS),
        check('toolbarSplit', '画面内の左右に分けて配置する（左：ログ・UI非表示／右：オート・スキップ・設定）', false),
        num('toolbarOffsetX', '横方向の位置調整（%・右がプラス）', 0, -50, 50, 0.5),
        num('toolbarOffsetY', '縦方向の位置調整（%・下がプラス）', 0, -50, 50, 0.5),
        pick('toolbarDirection', 'ボタンの並べ方', 'row', [['row', '横に並べる'], ['column', '縦に並べる']]),
        num('toolbarGap', 'ボタンの間隔（%）', 0.5, 0, 5, 0.1),
        check('showStatus', 'ゲーム画面の下に状態表示（変数の数）を出す', true)
      ]
    },
    {
      id: 'toolbarStyle', title: '操作ボタンの見た目',
      fields: [
        num('buttonFontSize', '文字の大きさ（%）', 0.95, 0.5, 3, 0.05),
        num('buttonPaddingX', '左右の余白（%）', 0.9, 0, 4, 0.05),
        num('buttonPaddingY', '上下の余白（%）', 0.45, 0, 3, 0.05),
        num('buttonMinWidth', '最小の幅（%・0で文字に合わせる）', 0, 0, 20, 0.5),
        color('buttonTextColor', '文字の色', '#e8eaf0'),
        color('buttonBgColor', '背景の色', '#222838'),
        num('buttonBgOpacity', '背景の不透明度（%）', 100, 0, 100, 1),
        check('buttonGradientEnabled', '背景に中央から外側の透明度グラデーションをかける', false),
        num('buttonGradientOpaqueRatio', 'グラデーション不透明部分の比率（%）', 50, 0, 100, 1),
        color('buttonBorderColor', '枠線の色', '#42495a'),
        num('buttonBorderWidth', '枠線の太さ（px）', 1, 0, 4, 0.25),
        num('buttonRadius', '角の丸さ（%）', 0.4, 0, 3, 0.05),
        check('buttonActiveBgEnabled', '有効中（オート・スキップがオンのとき）に背景色・枠線色を変える', true),
        color('buttonActiveBgColor', '押したとき・有効中の背景色', '#3a4968'),
        color('buttonActiveBorderColor', '押したとき・有効中の枠線色', '#6c83ad'),
        check('buttonActiveTextColorEnabled', 'マウスを乗せたとき・有効中に文字色を変える', false),
        color('buttonActiveTextColor', 'マウスを乗せたとき・有効中の文字色', '#ffffff')
      ]
    },
    {
      id: 'toolbarButtons', title: '操作ボタンの表示と名前',
      note: '使わないボタンは非表示にできます。ボタンに表示する文字やアイコン形式も変更できます。',
      fields: [
        check('showLog', 'ログボタンを表示', true), text('labelLog', '名前', 'ログ'),
        pick('styleLog', '表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        check('logHoverColor', 'マウスを乗せたときに色を変える', true),
        check('showHide', 'UI非表示ボタンを表示', false), text('labelHide', '名前', 'UI非表示'),
        pick('styleHide', '表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        check('hideHoverColor', 'マウスを乗せたときに色を変える', true),
        check('showAuto', 'オートボタンを表示', true), text('labelAuto', '名前', 'オート'),
        pick('styleAuto', '表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        check('autoHoverColor', 'マウスを乗せたときに色を変える', true),
        check('showSkip', 'スキップボタンを表示', true), text('labelSkip', '名前', 'スキップ'),
        pick('styleSkip', '表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        check('skipHoverColor', 'マウスを乗せたときに色を変える', true),
        check('showSettings', '設定ボタンを表示', true), text('labelSettings', '名前', '設定'),
        pick('styleSettings', '表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        check('settingsHoverColor', 'マウスを乗せたときに色を変える', true)
      ]
    },
    {
      id: 'titleLayout', title: 'タイトル画面の配置', preview: 'title',
      note: 'ゲーム設定の「基本設定」で決めたタイトル文字と背景画像を、ここで決めた配置で表示します。',
      fields: [
        check('titleShowText', 'タイトルの文字を表示する（背景画像に題字が入っている場合はオフ）', true),
        pick('titleAnchor', '縦の位置', 'center', [['top', '画面の上寄り'], ['center', '画面の中央'], ['bottom', '画面の下寄り']]),
        pick('titleAlign', '横の位置', 'center', [['left', '左寄り'], ['center', '中央'], ['right', '右寄り']]),
        num('titleOffsetX', '横方向の位置調整（%・右がプラス）', 0, -40, 40, 0.5),
        num('titleOffsetY', '縦方向の位置調整（%・下がプラス）', 0, -40, 40, 0.5),
        num('titleGap', 'ロゴ（タイトル文字）とボタンの距離（%）', 2.2, 0, 40, 0.1),
        pick('titleButtonAlign', 'ボタンの横の位置', 'same', [['same', 'ロゴ・タイトル文字と同じ'], ['left', '左寄せ'], ['center', '中央'], ['right', '右寄せ']]),
        num('titleButtonOffsetX', 'ボタンの横方向の位置調整（%・右がプラス）', 0, -40, 40, 0.5)
      ]
    },
    {
      id: 'titleStyle', title: 'タイトル画面の見た目', preview: 'title',
      fields: [
        num('titleFontSize', 'タイトル文字の大きさ（%）', 3.6, 1, 10, 0.1),
        color('titleColor', 'タイトル文字の色', '#f5f5f7'),
        check('titleBold', 'タイトル文字を太字にする', true),
        num('titleLetterSpacing', '文字の間隔（文字の大きさに対する%）', 8, 0, 50, 1),
        check('titleShadow', 'タイトル文字に影を付ける', true),
        color('titleOverlayColor', '背景にかぶせる色', '#0a0e1a'),
        num('titleOverlayStart', 'かぶせる色の濃さ・左上（%）', 48, 0, 100, 1),
        num('titleOverlayEnd', 'かぶせる色の濃さ・右下（%）', 78, 0, 100, 1),
        text('titleButtonLabel', 'ボタンの文字', 'はじめから', 12),
        num('titleButtonFontSize', 'ボタンの文字の大きさ（%）', 1.15, 0.6, 3, 0.05),
        num('titleButtonMinWidth', 'ボタンの最小幅（%）', 15, 0, 60, 0.5),
        num('titleButtonPaddingX', 'ボタンの左右の余白（%）', 1.4, 0, 8, 0.05),
        num('titleButtonPaddingY', 'ボタンの上下の余白（%）', 1, 0, 5, 0.05),
        color('titleButtonTextColor', 'ボタンの文字色', '#ffffff'),
        color('titleButtonBgColor', 'ボタンの背景色', '#141b2d'),
        num('titleButtonBgOpacity', 'ボタンの背景の不透明度（%）', 94, 0, 100, 1),
        check('titleButtonGradientEnabled', 'ボタン背景に中央から外側の透明度グラデーションをかける', false),
        num('titleButtonGradientOpaqueRatio', 'グラデーション不透明部分の比率（%）', 50, 0, 100, 1),
        color('titleButtonBorderColor', 'ボタンの枠線の色', '#ffffff'),
        num('titleButtonBorderOpacity', 'ボタンの枠線の不透明度（%）', 70, 0, 100, 1),
        num('titleButtonBorderWidth', 'ボタンの枠線の太さ（px）', 1, 0, 5, 0.25),
        num('titleButtonRadius', 'ボタンの角の丸さ（%）', 0.5, 0, 3, 0.05),
        color('titleButtonHoverBgColor', 'マウスを乗せたときの背景色', '#354569'),
        check('titleButtonHoverColor', 'マウスを乗せたときに色を変える', true),
        check('titleButtonHoverTextColorEnabled', 'マウスを乗せたときに文字色を変える', false),
        color('titleButtonHoverTextColor', 'マウスを乗せたときの文字色', '#ffffff'),
        check('titleButtonHoverLift', 'マウスを乗せたときに少し浮かせる', true)
      ]
    },
    {
      id: 'titleOutline', title: 'タイトル文字・ロゴのふち取り', preview: 'title',
      note: 'タイトル文字とロゴの周りに、色つきのふち取りを付けます。太さを0にして「ぼかし」だけを上げると、ふんわり光るような表現になります。ぼかしを上げるとふちの輪郭がやわらかくなります。',
      fields: [
        check('titleOutlineEnabled', 'ふち取りを付ける', false),
        color('titleOutlineColor', 'ふちの色', '#000000'),
        num('titleOutlineOpacity', 'ふちの不透明度（%）', 100, 0, 100, 1),
        num('titleOutlineWidth', 'ふちの太さ（%）', 0.2, 0, 1.5, 0.05),
        num('titleOutlineBlur', 'ふちのぼかし（%・0でくっきり）', 0, 0, 2, 0.05)
      ]
    },
    {
      id: 'titleTransition', title: 'タイトルからゲームを始めるときの演出', preview: 'title',
      note: 'タイトル画面の「はじめから」を押すと、画面をゆっくり暗転させてからゲーム本編に切り替え、明転して始まります。メッセージウィンドウは、明転が終わってから少し待って表示します。時間を0にすると、その段階はすぐに進みます。',
      fields: [
        check('titleFadeEnabled', 'タイトルから始めるとき、暗転・明転の演出を入れる', true),
        num('titleFadeOutSec', '暗転にかける時間（秒）', 1.4, 0, 10, 0.1),
        num('titleFadeInSec', '明転にかける時間（秒）', 1.4, 0, 10, 0.1),
        num('titleMessageDelaySec', '明転が終わってからメッセージウィンドウを出すまでの待ち時間（秒）', 0.8, 0, 10, 0.1)
      ]
    },
    {
      id: 'choicesLayout', title: '選択肢の配置', preview: 'choices',
      fields: [
        pick('choicesAnchor', '縦の位置', 'center', [['top', '画面の上寄り'], ['center', '画面の中央'], ['bottom', '画面の下寄り']]),
        num('choicesOffsetX', '横方向の位置調整（%・右がプラス）', 0, -40, 40, 0.5),
        num('choicesOffsetY', '縦方向の位置調整（%・下がプラス）', 0, -40, 40, 0.5),
        num('choicesWidth', '選択肢の幅（%）', 42, 15, 95, 1),
        num('choicesGap', '選択肢どうしの間隔（%）', 0.8, 0, 5, 0.1),
        pick('choicesTextAlign', '文字の揃え', 'center', [['left', '左揃え'], ['center', '中央揃え'], ['right', '右揃え']]),
        num('choicesDim', '選択肢表示中に画面を暗くする（%）', 0, 0, 80, 1)
      ]
    },
    {
      id: 'choicesStyle', title: '選択肢の見た目', preview: 'choices',
      fields: [
        num('choiceFontSize', '文字の大きさ（%）', 1.15, 0.6, 3, 0.05),
        color('choiceTextColor', '文字の色', '#ffffff'),
        color('choiceBgColor', '背景の色', '#141b2d'),
        num('choiceBgOpacity', '背景の不透明度（%）', 94, 0, 100, 1),
        check('choiceGradientEnabled', '背景に中央から外側の透明度グラデーションをかける', false),
        num('choiceGradientOpaqueRatio', 'グラデーション不透明部分の比率（%）', 50, 0, 100, 1),
        color('choiceBorderColor', '枠線の色', '#ffffff'),
        num('choiceBorderOpacity', '枠線の不透明度（%）', 70, 0, 100, 1),
        num('choiceBorderWidth', '枠線の太さ（px）', 1, 0, 5, 0.25),
        num('choiceRadius', '角の丸さ（%）', 0.5, 0, 3, 0.05),
        num('choicePaddingX', '左右の余白（%）', 1.4, 0, 6, 0.05),
        num('choicePaddingY', '上下の余白（%）', 1, 0, 4, 0.05),
        color('choiceHoverBgColor', 'マウスを乗せたときの背景色', '#354569'),
        check('choiceHoverColor', 'マウスを乗せたときに色を変える', true),
        check('choiceHoverTextColorEnabled', 'マウスを乗せたときに文字色を変える', false),
        color('choiceHoverTextColor', 'マウスを乗せたときの文字色', '#ffffff'),
        check('choiceHoverLift', 'マウスを乗せたときに少し浮かせる', true)
      ]
    },
    {
      id: 'logPanel', title: 'ログ画面', preview: 'log',
      fields: [
        text('logTitle', '見出しの文字', 'バックログ', 16),
        text('logCloseLabel', '閉じるボタンの文字', '閉じる', 8),
        pick('logCloseStyle', '閉じるボタンの表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        num('logCloseSize', '閉じるボタンの大きさ（%）', 1, 0.5, 3, 0.05),
        check('logCloseHoverColor', '閉じるボタン：マウスを乗せたときに色を変える', true),
        num('logWidth', '画面の幅（%）', 90, 30, 100, 1),
        num('logHeight', '画面の高さ（%）', 90, 30, 100, 1),
        num('logOffsetX', '横方向の位置調整（%・右がプラス）', 0, -30, 30, 0.5),
        num('logOffsetY', '縦方向の位置調整（%・下がプラス）', 0, -30, 30, 0.5),
        color('logBgColor', '背景の色', '#0a0e19'),
        num('logBgOpacity', '背景の不透明度（%）', 97, 0, 100, 1),
        color('logBorderColor', '枠線の色', '#ffffff'),
        num('logBorderOpacity', '枠線の不透明度（%）', 55, 0, 100, 1),
        num('logBorderWidth', '枠線の太さ（px）', 1, 0, 5, 0.25),
        num('logRadius', '角の丸さ（%）', 0.55, 0, 3, 0.05),
        color('logTextColor', '本文の色', '#f5f5f7'),
        color('logSpeakerColor', '話者名の色', '#aabde5'),
        pick('logScrollbarStyle', 'スクロールバーのデザイン', 'elegant', [
          ['elegant', 'エレガント（細身・透明レール）'],
          ['rail', 'レール付き（背景を表示）'],
          ['minimal', 'ミニマル（細いライン）']
        ]),
        color('logScrollbarThumbColor', 'スクロールバーのつまみの色', '#8295bc'),
        color('logScrollbarHoverColor', 'つまみにマウスを乗せたときの色', '#b8c8e8'),
        color('logScrollbarTrackColor', 'スクロールバーのレールの色', '#202a3d'),
        num('logScrollbarWidth', 'スクロールバーの太さ（px）', 8, 3, 18, 1),
        num('logScrollbarRadius', 'スクロールバーの角の丸さ（px）', 8, 0, 12, 1),
        num('logFontSize', '文字の大きさ（%）', 1, 0.6, 2.5, 0.05),
        num('logLineHeight', '行間（倍率）', 1.6, 1, 2.5, 0.05),
        check('logSeparator', '発言ごとに区切り線を引く', true)
      ]
    },
    {
      id: 'settingsPanel', title: '音量設定画面', preview: 'settings',
      fields: [
        text('settingsTitle', '見出しの文字', '設定', 16),
        text('settingsCloseLabel', '閉じるボタンの文字', '閉じる', 8),
        pick('settingsCloseStyle', '閉じるボタンの表示形式', 'text', [['text', '文字のみ'], ['icon-text', 'アイコン＋文字'], ['icon', 'アイコンのみ']]),
        num('settingsCloseSize', '閉じるボタンの大きさ（%）', 1, 0.5, 3, 0.05),
        check('settingsCloseHoverColor', '閉じるボタン：マウスを乗せたときに色を変える', true),
        text('settingsBgmLabel', 'BGM音量の名前', 'BGM音量', 24),
        text('settingsSeLabel', 'SE音量の名前', 'SE音量', 24),
        check('settingsLabelBold', '項目名（BGM音量など）を太字にする', false),
        pick('settingsLabelAlign', '項目名の揃え', 'left', [['left', '左揃え'], ['center', '中央揃え'], ['right', '右揃え']]),
        num('settingsWidth', '画面の幅（%）', 90, 20, 100, 1),
        num('settingsHeight', '画面の高さ（%）', 90, 15, 100, 1),
        num('settingsOffsetX', '横方向の位置調整（%・右がプラス）', 0, -30, 30, 0.5),
        num('settingsOffsetY', '縦方向の位置調整（%・下がプラス）', 0, -30, 30, 0.5),
        pick('settingsContentAlign', '項目の縦の位置', 'top', [['top', '上に寄せる'], ['center', '中央に置く']]),
        num('settingsLabelWidth', '項目名の幅（%）', 7, 3, 30, 0.5),
        num('settingsSliderWidth', 'スライダーの長さ（項目の右側の領域に対する%）', 100, 10, 100, 1),
        num('settingsRowGap', '項目どうしの間隔（%）', 0.9, 0, 8, 0.1),
        check('settingsShowValue', '音量の数値を表示する', false),
        color('settingsSliderColor', 'スライダーの色（左側）', '#0075ff'),
        color('settingsSliderTrackColor', 'スライダーの溝の色（右側）', '#2c3448'),
        num('settingsSliderHeight', 'スライダーの太さ（px）', 6, 2, 20, 1),
        num('settingsSliderRadius', 'スライダーの角の丸さ（px）', 4, 0, 12, 1),
        color('settingsSliderThumbColor', 'スライダーつまみの色', '#ffffff'),
        num('settingsSliderThumbSize', 'スライダーつまみの大きさ（px）', 14, 8, 28, 1),
        pick('settingsSliderThumbShape', 'スライダーつまみの形', 'circle', [['circle', '丸'], ['square', '四角'], ['pill', '縦長バー']]),
        color('settingsBgColor', '背景の色', '#0a0e19'),
        num('settingsBgOpacity', '背景の不透明度（%）', 97, 0, 100, 1),
        color('settingsBorderColor', '枠線の色', '#ffffff'),
        num('settingsBorderOpacity', '枠線の不透明度（%）', 55, 0, 100, 1),
        num('settingsBorderWidth', '枠線の太さ（px）', 1, 0, 5, 0.25),
        num('settingsRadius', '角の丸さ（%）', 0.55, 0, 3, 0.05),
        color('settingsTextColor', '文字の色', '#f5f5f7'),
        num('settingsFontSize', '文字の大きさ（%）', 1, 0.6, 2.5, 0.05)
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
        case 'font':
          result[field.key] = normalizeFont(raw, field.def, false);
          break;
        default:
          result[field.key] = field.def;
      }
    });
    return result;
  }

  function rgba(colorValue, opacity) {
    const match = /^#([0-9a-f]{6})$/i.exec(String(colorValue || ''));
    const hex = match ? match[1] : '000000';
    const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
    const alpha = Math.min(100, Math.max(0, Number.isFinite(Number(opacity)) ? Number(opacity) : 100)) / 100;
    return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})`;
  }


  // ---------------------------------------------------------------------------
  // Button sound effects: one common sound plus an optional override per kind of button.
  // Stored beside the flat UI settings as `settings.buttonSe`. Sounds are registered sound-effect assets (by name).
  // For the per-kind values: '' = same as the common sound, BUTTON_SE_NONE = silent, anything else = an asset name.
  // ---------------------------------------------------------------------------
  const BUTTON_SE_NONE = '@none';
  const BUTTON_SE_CATEGORIES = [
    ['title', 'タイトル画面のボタン（はじめから）'],
    ['toolbar', '操作ボタン（ログ・オート・スキップ・設定など）'],
    ['choice', '選択肢のボタン'],
    ['close', 'ログ・設定画面の「閉じる」ボタン']
  ];

  function defaultButtonSe() {
    return { common: '', volume: 100, title: '', toolbar: '', choice: '', close: '' };
  }

  function cleanSeName(value, allowNone) {
    if (typeof value !== 'string') return '';
    if (allowNone && value === BUTTON_SE_NONE) return BUTTON_SE_NONE;
    // Asset names are matched exactly, so only control characters are removed.
    const name = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100);
    return name === BUTTON_SE_NONE ? '' : name;
  }

  function normalizeButtonSe(value) {
    const source = value && typeof value === 'object' ? value : {};
    const result = { common: cleanSeName(source.common, false), volume: boundedNumber(source.volume, 100, 0, 100) };
    BUTTON_SE_CATEGORIES.forEach(([key]) => { result[key] = cleanSeName(source[key], true); });
    return result;
  }

  // The sound name to play for a kind of button ('' = no sound).
  function resolveButtonSe(config, category) {
    const settings = normalizeButtonSe(config);
    const own = settings[category];
    if (own === BUTTON_SE_NONE) return '';
    return own || settings.common;
  }

  // Every distinct sound name the settings can play (used to warm up the audio files).
  function buttonSeNames(config) {
    const settings = normalizeButtonSe(config);
    const names = new Set([settings.common]);
    BUTTON_SE_CATEGORIES.forEach(([key]) => names.add(settings[key]));
    names.delete('');
    names.delete(BUTTON_SE_NONE);
    return Array.from(names);
  }

  // ---------------------------------------------------------------------------
  // Title logo: a list of text segments that can each have their own size, font, colour, weight and height.
  // It is stored beside the flat UI settings as `settings.titleLogo` and shared by the editor and the player.
  // ---------------------------------------------------------------------------
  const LOGO_LIMITS = { maxSegments: 60, maxTextLength: 40, minSize: 10, maxSize: 500, maxOffset: 100 };
  const LOGO_ALIGNS = [['baseline', '文字の下端（ベースライン）をそろえる'], ['center', '文字の縦の中央をそろえる'], ['bottom', '文字の底をそろえる']];
  const LOGO_TEXT_ALIGNS = [['same', 'タイトルの横の位置と同じ'], ['left', '左揃え'], ['center', '中央揃え'], ['right', '右揃え']];
  const LOGO_WEIGHTS = [['inherit', 'タイトルの設定に合わせる'], ['bold', '太字'], ['normal', '標準']];

  function boundedNumber(raw, def, min, max) {
    const numeric = raw === '' || raw === null || raw === undefined ? NaN : Number(raw);
    return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : def;
  }

  function defaultLogoSegment(text) {
    return { text: text || '', font: 'inherit', size: 100, color: '', weight: 'inherit', offsetY: 0, breakBefore: false };
  }

  function normalizeLogoSegment(value) {
    const source = value && typeof value === 'object' ? value : {};
    return {
      text: typeof source.text === 'string' ? source.text.replace(/[\r\n]+/g, '').slice(0, LOGO_LIMITS.maxTextLength) : '',
      font: normalizeFont(source.font, 'inherit', true),
      size: boundedNumber(source.size, 100, LOGO_LIMITS.minSize, LOGO_LIMITS.maxSize),
      color: /^#[0-9a-f]{6}$/i.test(String(source.color)) ? String(source.color).toLowerCase() : '',
      weight: LOGO_WEIGHTS.some(option => option[0] === source.weight) ? source.weight : 'inherit',
      offsetY: boundedNumber(source.offsetY, 0, -LOGO_LIMITS.maxOffset, LOGO_LIMITS.maxOffset),
      breakBefore: source.breakBefore === true
    };
  }

  function defaultLogo() {
    return { enabled: false, align: 'baseline', textAlign: 'same', segments: [] };
  }

  function normalizeLogo(value) {
    const source = value && typeof value === 'object' ? value : {};
    const segments = Array.isArray(source.segments) ? source.segments.slice(0, LOGO_LIMITS.maxSegments).map(normalizeLogoSegment) : [];
    return {
      enabled: source.enabled === true,
      align: LOGO_ALIGNS.some(option => option[0] === source.align) ? source.align : 'baseline',
      textAlign: LOGO_TEXT_ALIGNS.some(option => option[0] === source.textAlign) ? source.textAlign : 'same',
      segments
    };
  }

  // Builds segments from plain text: one segment per character (`split`) or a single segment.
  function logoSegmentsFromText(text, split) {
    const chars = Array.from(String(text || '').replace(/[\r\n]+/g, '')).slice(0, LOGO_LIMITS.maxSegments * 2);
    if (!chars.length) return [];
    if (split) return chars.slice(0, LOGO_LIMITS.maxSegments).map(char => defaultLogoSegment(char));
    return [defaultLogoSegment(chars.join('').slice(0, LOGO_LIMITS.maxTextLength))];
  }

  root.NovelCore = root.NovelCore || {};
  root.NovelCore.UiSettings = {
    GROUPS, FIELDS, FONT_CATALOG, SYSTEM_FONTS, DEFAULT_FONT, GOOGLE_PREFIX,
    defaults, normalize, normalizeFont, rgba,
    BUTTON_SE_NONE, BUTTON_SE_CATEGORIES, defaultButtonSe, normalizeButtonSe, resolveButtonSe, buttonSeNames,
    LOGO_LIMITS, LOGO_ALIGNS, LOGO_TEXT_ALIGNS, LOGO_WEIGHTS, defaultLogo, defaultLogoSegment, normalizeLogo, normalizeLogoSegment, logoSegmentsFromText,
    sanitizeGoogleName, isGoogleFont, googleFontName, googleFontUrl, resolveFont, loadGoogleFont
  };
})(typeof window !== 'undefined' ? window : globalThis);
