(function (root) {
  'use strict';

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mount(rootElement, project, options = {}) {
    const parser = root.NovelCore.Parser;
    const Engine = root.NovelCore.GameEngine.GameEngine;
    const parsed = parser.parse(project.script || '');
    rootElement.innerHTML = '';
    rootElement.classList.add('nv-player-root');

    const shell = element('div', 'nv-player-shell');
    const stage = element('div', 'nv-stage');
    const bg = element('div', 'nv-background');
    const cg = element('img', 'nv-event-cg');
    cg.alt = '';
    const sprites = element('div', 'nv-sprites');
    const overlay = element('div', 'nv-screen-overlay');
    const flash = element('div', 'nv-flash-overlay');
    // Covers the whole stage (title screen included) while the title -> game transition fades out and in.
    const transitionFade = element('div', 'nv-transition-fade');
    const dialogueBox = element('div', 'nv-dialogue-box');
    const nameplate = element('div', 'nv-nameplate');
    const dialogueText = element('div', 'nv-dialogue-text');
    const advanceHint = element('div', 'nv-advance-hint', '▼');
    const choicesLayer = element('div', 'nv-choices-layer');
    const errorBox = element('div', 'nv-runtime-error');
    const stageControls = element('div', 'nv-stage-controls');
    const toolbar = element('div', 'nv-player-toolbar');
    const toolbarLeft = element('div', 'nv-player-toolbar nv-player-toolbar-left');
    toolbarLeft.hidden = true;
    const status = element('div', 'nv-player-status');
    const customStyleNode = document.createElement('style');
    customStyleNode.dataset.nvCustomCss = '1';
    const previewMode = Boolean(options.previewMode);
    let audioMuted = previewMode ? options.muted !== false : Boolean(options.muted);

    dialogueBox.append(nameplate, dialogueText, advanceHint);
    stage.append(bg, cg, sprites, overlay, flash, dialogueBox, choicesLayer, errorBox, stageControls, transitionFade);
    shell.append(stage, toolbar, status, customStyleNode);
    rootElement.append(shell);

    const TOOL_ICONS = {
      log: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 12h8M8 15h6"/></svg>',
      hide: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.1A10.5 10.5 0 0 1 12 4.9c5.2 0 9.1 4.2 10 7.1a10.6 10.6 0 0 1-3.1 4.4M6.6 6.6A10.7 10.7 0 0 0 2 12c.9 2.9 4.8 7.1 10 7.1 1.6 0 3.1-.4 4.4-1"/></svg>',
      auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 0-15.5-6.3L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.3L21 16"/><path d="M16 16h5v5"/></svg>',
      skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l9 7-9 7V5z"/><path d="M18 5v14"/></svg>',
      settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
      close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
    };
    const BUTTON_ORDER = ['log', 'hide', 'auto', 'skip', 'settings'];
    const LEFT_SPLIT_KEYS = ['log', 'hide'];
    const RIGHT_SPLIT_KEYS = ['auto', 'skip', 'settings'];

    const controls = {};
    const toolbarButtons = {};
    const addButton = (key, className = '') => {
      const button = element('button', `nv-tool-button ${className}`);
      button.type = 'button';
      button.dataset.action = key;
      button.addEventListener('click', () => controls[key] && controls[key]());
      toolbar.append(button);
      toolbarButtons[key] = button;
      return button;
    };
    const autoButton = addButton('auto');
    const skipButton = addButton('skip');
    ['log', 'hide', 'settings'].forEach(key => addButton(key));
    BUTTON_ORDER.forEach(key => toolbar.append(toolbarButtons[key]));

    const parsedErrors = parsed.errors;
    const engine = new Engine({
      commands: parsed.commands,
      labels: parsed.labels,
      assets: project.assets || [],
      config: project.settings || {},
      muted: audioMuted,
      onUpdate: state => render(state),
      onTitle: () => showTitle(),
      onStaffRoll: () => showStaffRoll()
    });

    let currentState = null;
    const spriteNodes = new Map();
    let muteButton = null;
    if (previewMode) {
      muteButton = element('button', 'nv-preview-mute-button');
      muteButton.type = 'button';
      muteButton.addEventListener('click', () => {
        audioMuted = !audioMuted;
        engine.setAudioMuted(audioMuted);
        updateMuteButton();
        if (typeof options.onMuteChange === 'function') options.onMuteChange(audioMuted);
      });
      stageControls.append(muteButton);
      updateMuteButton();
    }
    let renderedBackgroundSrc = null;
    let backgroundTimer = null;
    let autoTimer = null;
    let typingTimer = null;
    let activeDialogueKey = null;
    let dialogueCharacters = [];
    let shownCharacters = 0;
    let typingComplete = true;
    let logPanel = null;
    let settingsPanel = null;
    let titlePanel = null;
    let launchPanel = null;
    let staffRollPanel = null;
    let staffRollTimer = null;
    let staffRollFrame = null;
    let staffRollResolve = null;
    let staffRollBgmSrc = '';
    let destroyed = false;
    const preloadedAudio = new Map();
    const launchObjectUrls = new Set();
    let skipLoopActive = false;
    let previewChoicesActive = false;
    let titlePreviewActive = false;
    // Title -> game transition. While `introHold` is set the message window stays hidden and the story cannot be advanced.
    let introHold = false;
    // Button click sounds (settings.buttonSe) and the audio files already warmed up for them.
    let buttonSeConfig = root.NovelCore.UiSettings.defaultButtonSe();
    const buttonSeWarm = new Map();
    let transitionRunning = false;
    let transitionToken = 0;
    let transitionTimer = null;
    let logSampleActive = false;
    let uiConfig = root.NovelCore.UiSettings.normalize({});
    let expConfig = root.NovelCore.ExperimentalSettings ? root.NovelCore.ExperimentalSettings.normalize({}) : {};
    let uiHiddenMode = false;
    const SAMPLE_CHOICES = ['選択肢の例 その1', '選択肢の例 その2', '選択肢の例 その3'];
    const SAMPLE_LOG = [
      { speaker: '佐野', text: 'ログ画面の表示例です。ここに過去の台詞が並びます。' },
      { speaker: '三浦', text: '話者名の色や文字の大きさは、エディタの設定から変更できます。' },
      { speaker: '', text: '地の文はこのように話者名なしで表示されます。' }
    ];

    function updateMuteButton() {
      if (!muteButton) return;
      muteButton.innerHTML = audioMuted
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 5 6m0-6-5 6"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/></svg>';
      muteButton.title = audioMuted ? 'ミュート中（クリックで音声ON）' : '音声ON（クリックでミュート）';
      muteButton.setAttribute('aria-label', muteButton.title);
      muteButton.setAttribute('aria-pressed', String(audioMuted));
    }

    const messageWindowDefaults = {
      fullWidth: false, widthPercent: 94, windowOffsetXPercent: 0, bottomPercent: 3, heightMode: 'auto', heightPercent: 24, minHeightPercent: 24, maxHeightPercent: 42,
      backgroundColor: '#080b15', backgroundOpacity: 86, gradientEnabled: false, gradientDirection: 'to top', gradientOpaqueRatio: 60, gradientEndOpacity: 0,
      borderEnabled: true, shadowEnabled: true, shadowOpacity: 28, borderColor: '#ffffff', borderOpacity: 52, borderWidth: 1, borderRadius: 0.55,
      textFontFamily: '"Yu Gothic UI", "Meiryo", sans-serif', textFontSize: 1.3, textColor: '#f5f5f7', textLineHeight: 1.7,
      textStartX: 3.2, textStartY: 2.4, textPaddingRight: 1.5, textPaddingBottom: 2.1,
      nameFontFamily: 'inherit', nameFontSize: 1.05, nameBold: false, nameColor: '#ffffff', nameStartX: 3, nameStartY: -1.35,
      nameBackgroundColor: '#191f30', nameBackgroundOpacity: 96, nameBorderColor: '#ffffff', nameBorderOpacity: 55,
      nameBorderWidth: 1, nameBorderRadius: 0.35, nameMinWidth: 8, namePaddingX: 1.25, namePaddingY: 0.45, nameLineHeight: 1.35
    };

    function boundedNumber(value, fallback, min, max) {
      const numeric = Number(value);
      return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : fallback;
    }

    function rgbaColor(color, opacity) {
      const match = /^#([0-9a-f]{6})$/i.exec(String(color || ''));
      const hex = match ? match[1] : '080b15';
      const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
      return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${boundedNumber(opacity, 100, 0, 100) / 100})`;
    }

    // Plays the click sound that belongs to a kind of button. It goes through the engine, so muting and the player's
    // sound-effect volume setting apply; the configured button volume scales it further.
    function playButtonSe(category) {
      const Ui = root.NovelCore.UiSettings;
      const name = Ui.resolveButtonSe(buttonSeConfig, category);
      if (!name) return;
      const src = engine.assetSource(engine.findAsset('se', name));
      if (!src) return;
      engine.playSe(src, Math.max(0, Math.min(1, engine.config.seVolume * buttonSeConfig.volume / 100)));
    }

    // Loads the configured sounds ahead of time so the first click is not late.
    function warmButtonSe() {
      if (typeof Audio === 'undefined') return;
      root.NovelCore.UiSettings.buttonSeNames(buttonSeConfig).forEach(name => {
        const src = engine.assetSource(engine.findAsset('se', name));
        if (!src || buttonSeWarm.has(src)) return;
        try {
          const audio = new Audio(src);
          audio.preload = 'auto';
          buttonSeWarm.set(src, audio);
        } catch (_) { /* ignore */ }
      });
    }

    function applyProjectSettings(settings = {}) {
      buttonSeConfig = root.NovelCore.UiSettings.normalizeButtonSe(settings && settings.buttonSe);
      warmButtonSe();
      const source = settings && settings.messageWindow && typeof settings.messageWindow === 'object' ? settings.messageWindow : {};
      const config = { ...messageWindowDefaults, ...source };
      const width = boundedNumber(config.widthPercent, 94, 55, 100);
      const heightMode = config.heightMode === 'fixed' ? 'fixed' : 'auto';
      const fixedHeight = boundedNumber(config.heightPercent, 24, 5, 85);
      const minHeight = boundedNumber(config.minHeightPercent, 24, 5, 80);
      const maxHeight = Math.max(minHeight, boundedNumber(config.maxHeightPercent, 42, 5, 90));
      const fullWidth = Boolean(config.fullWidth);
      const horizontalOffset = boundedNumber(config.windowOffsetXPercent, 0, -20, 20);
      dialogueBox.style.left = fullWidth ? '0%' : `calc(${(100 - width) / 2}% + ${horizontalOffset}%)`;
      dialogueBox.style.right = 'auto';
      dialogueBox.style.width = fullWidth ? '100%' : `${width}%`;
      dialogueBox.style.bottom = `${boundedNumber(config.bottomPercent, 3, 0, 20)}%`;
      if (heightMode === 'fixed') {
        dialogueBox.style.height = `${fixedHeight}%`;
        dialogueBox.style.minHeight = '0%';
        dialogueBox.style.maxHeight = 'none';
      } else {
        dialogueBox.style.height = '';
        dialogueBox.style.minHeight = `${minHeight}%`;
        dialogueBox.style.maxHeight = `${maxHeight}%`;
      }
      dialogueBox.style.paddingTop = `${boundedNumber(config.textStartY, 2.4, 0, 15)}cqw`;
      dialogueBox.style.paddingLeft = `${boundedNumber(config.textStartX, 3.2, 0, 15)}cqw`;
      dialogueBox.style.paddingBottom = `${boundedNumber(config.textPaddingBottom, 2.1, 0, 10)}cqw`;
      const messageBackground = rgbaColor(config.backgroundColor, config.backgroundOpacity);
      let backgroundValue = messageBackground;
      if (config.gradientEnabled) {
        const direction = ['to top', 'to bottom', 'to left', 'to right'].includes(config.gradientDirection) ? config.gradientDirection : 'to top';
        const opaqueRatio = boundedNumber(config.gradientOpaqueRatio, 60, 0, 100);
        const transparentEnd = rgbaColor(config.backgroundColor, config.gradientEndOpacity);
        backgroundValue = opaqueRatio >= 100
          ? messageBackground
          : `linear-gradient(${direction}, ${messageBackground} 0%, ${messageBackground} ${opaqueRatio}%, ${transparentEnd} 100%)`;
      }
      const borderWidth = Boolean(config.borderEnabled) ? boundedNumber(config.borderWidth, 1, 0, 5) : 0;
      // The visible window (background / border / shadow) is painted by .nv-dialogue-box::before so that:
      //  1. the gradient spans the whole border box (background-origin: border-box) instead of tiling into the border area,
      //  2. the shadow follows the alpha of the window. A plain box-shadow is clipped out of the box interior, so where the
      //     gradient fades to transparent the scene inside stayed bright while the scene around it was darkened by the shadow,
      //  3. the text is not given a shadow (which would happen if the shadow were a filter on the box itself).
      // The box itself keeps a transparent border only to preserve the layout offset.
      dialogueBox.style.background = 'none';
      dialogueBox.style.border = borderWidth > 0 ? `${borderWidth}px solid transparent` : 'none';
      dialogueBox.style.boxShadow = 'none';
      dialogueBox.style.borderRadius = `${boundedNumber(config.borderRadius, 0.55, 0, 2)}cqw`;
      dialogueBox.style.setProperty('--nv-msg-bg', backgroundValue);
      dialogueBox.style.setProperty('--nv-msg-border-w', `${borderWidth}px`);
      dialogueBox.style.setProperty('--nv-msg-border', borderWidth > 0 ? `${borderWidth}px solid ${rgbaColor(config.borderColor, config.borderOpacity)}` : 'none');
      dialogueBox.style.setProperty('--nv-msg-shadow', config.shadowEnabled ? `drop-shadow(0 0.6cqw 1.1cqw rgba(0,0,0,${boundedNumber(config.shadowOpacity, 28, 0, 100) / 100}))` : 'none');

      const Ui = root.NovelCore.UiSettings;
      const textFontValue = Ui.normalizeFont(config.textFontFamily, messageWindowDefaults.textFontFamily, false);
      const nameFontValue = Ui.normalizeFont(config.nameFontFamily, 'inherit', true);
      const textFontCss = Ui.resolveFont(textFontValue);
      dialogueText.style.fontFamily = textFontCss;
      requestFont(textFontValue);
      requestFont(nameFontValue);
      dialogueText.style.fontSize = `${boundedNumber(config.textFontSize, 1.3, 0.6, 3)}cqw`;
      dialogueText.style.color = /^#[0-9a-f]{6}$/i.test(String(config.textColor)) ? config.textColor : messageWindowDefaults.textColor;
      dialogueText.style.lineHeight = String(boundedNumber(config.textLineHeight, 1.7, 1, 2.5));
      dialogueText.style.paddingRight = `${boundedNumber(config.textPaddingRight, 1.5, 0, 10)}cqw`;

      nameplate.style.left = `${boundedNumber(config.nameStartX, 3, 0, 25)}%`;
      nameplate.style.top = `${boundedNumber(config.nameStartY, -1.35, -8, 5)}cqw`;
      nameplate.style.fontFamily = Ui.resolveFont(nameFontValue, textFontCss);
      nameplate.style.fontSize = `${boundedNumber(config.nameFontSize, 1.05, 0.6, 2.5)}cqw`;
      nameplate.style.fontWeight = config.nameBold ? '700' : '400';
      nameplate.style.color = /^#[0-9a-f]{6}$/i.test(String(config.nameColor)) ? config.nameColor : messageWindowDefaults.nameColor;
      nameplate.style.background = rgbaColor(config.nameBackgroundColor, config.nameBackgroundOpacity);
      const nameBorderWidth = boundedNumber(config.nameBorderWidth, 1, 0, 4);
      nameplate.style.border = nameBorderWidth > 0 ? `${nameBorderWidth}px solid ${rgbaColor(config.nameBorderColor, config.nameBorderOpacity)}` : 'none';
      nameplate.style.borderRadius = `${boundedNumber(config.nameBorderRadius, 0.35, 0, 2)}cqw`;
      nameplate.style.minWidth = `${boundedNumber(config.nameMinWidth, 8, 0, 25)}cqw`;
      nameplate.style.padding = `${boundedNumber(config.namePaddingY, 0.45, 0, 2)}cqw ${boundedNumber(config.namePaddingX, 1.25, 0, 4)}cqw`;
      nameplate.style.lineHeight = String(boundedNumber(config.nameLineHeight, 1.35, 1, 2.5));
      applyUiSettings(settings.ui);
      applyExperimentalSettings(settings.experimental);
      if (titlePanel) syncConfiguredScreenBgm('titleBgm', { stopWhenEmpty: true });
    }

    // Screen-specific music uses the same registered BGM assets and master BGM volume as scenario music.
    function syncConfiguredScreenBgm(settingKey, options = {}) {
      const name = String(project.settings?.[settingKey] ?? '').trim();
      const asset = name ? engine.findAsset('bgm', name) : null;
      const src = engine.assetSource(asset);
      const fade = boundedNumber(options.fadeSeconds, 0.65, 0, 10);
      if (src) {
        if (engine.bgm !== src) engine.playBgm(src, engine.config.bgmVolume, fade, false);
        return src;
      }
      if (options.stopWhenEmpty && engine.bgm) engine.stopBgm(fade, false);
      return '';
    }

    // Starts loading a Google font (no-op for system fonts) and reports the result to the editor.
    function requestFont(value) {
      const Ui = root.NovelCore.UiSettings;
      if (!Ui.isGoogleFont(value)) return;
      const name = Ui.googleFontName(value);
      Ui.loadGoogleFont(name).then(status => {
        if (!destroyed && typeof options.onFontStatus === 'function') options.onFontStatus(name, status);
      });
    }

    function placeToolbar(placement, split) {
      if (placement === 'inside') {
        if (toolbar.parentNode !== stage) stage.append(toolbar);
        if (split) {
          if (toolbarLeft.parentNode !== stage) stage.append(toolbarLeft);
          LEFT_SPLIT_KEYS.forEach(key => toolbarLeft.append(toolbarButtons[key]));
          RIGHT_SPLIT_KEYS.forEach(key => toolbar.append(toolbarButtons[key]));
        } else {
          if (toolbarLeft.parentNode) toolbarLeft.remove();
          BUTTON_ORDER.forEach(key => toolbar.append(toolbarButtons[key]));
        }
      } else {
        if (toolbarLeft.parentNode) toolbarLeft.remove();
        if (toolbar.parentNode !== shell) shell.insertBefore(toolbar, status);
        BUTTON_ORDER.forEach(key => toolbar.append(toolbarButtons[key]));
      }
    }

    function renderToolButton(button, key, label, style) {
      const iconSvg = TOOL_ICONS[key] || '';
      if (style === 'icon' && iconSvg) {
        button.innerHTML = `<span class="nv-tool-icon">${iconSvg}</span>`;
        button.title = label;
        button.setAttribute('aria-label', label);
      } else if (style === 'icon-text' && iconSvg) {
        button.innerHTML = `<span class="nv-tool-icon">${iconSvg}</span><span class="nv-tool-label">${escapeHtml(label)}</span>`;
        button.removeAttribute('title');
        button.removeAttribute('aria-label');
      } else {
        button.textContent = label;
        button.removeAttribute('title');
        button.removeAttribute('aria-label');
      }
    }

    // Builds the title text-shadow: an optional coloured outline (a ring of offset shadows, optionally blurred)
    // under the usual drop shadow. A plain -webkit-text-stroke cannot be blurred, and it eats into the glyphs.
    function titleTextShadow(ui, rgba) {
      const parts = [];
      if (ui.titleOutlineEnabled) {
        const width = ui.titleOutlineWidth;
        const blur = ui.titleOutlineBlur;
        const colour = rgba(ui.titleOutlineColor, ui.titleOutlineOpacity);
        const fmt = value => `${Number(value.toFixed(3))}cqw`;
        if (width > 0) {
          [width, width / 2].forEach((radius, ring) => {
            const steps = ring === 0 ? Math.min(32, Math.max(16, Math.ceil(width * 40))) : 16;
            for (let i = 0; i < steps; i += 1) {
              const angle = (Math.PI * 2 * i) / steps + (ring ? Math.PI / steps : 0);
              parts.push(`${fmt(Math.cos(angle) * radius)} ${fmt(Math.sin(angle) * radius)} ${fmt(blur)} ${colour}`);
            }
          });
        } else if (blur > 0) {
          parts.push(`0cqw 0cqw ${fmt(blur)} ${colour}`, `0cqw 0cqw ${fmt(blur)} ${colour}`);
        }
      }
      if (ui.titleShadow) parts.push('0 .25cqw 1.4cqw #000');
      return parts.length ? parts.join(', ') : 'none';
    }

    // Every look-and-feel value of the buttons, choices, log and volume screens is applied as a CSS variable,
    // so a settings change updates the screen immediately without rebuilding it.
    function applyUiSettings(source) {
      const Ui = root.NovelCore.UiSettings;
      const ui = Ui.normalize(source);
      uiConfig = ui;
      const fontCss = Ui.resolveFont(ui.uiFont);
      requestFont(ui.uiFont);
      const cq = value => `${value}cqw`;
      const px = value => `${value}px`;
      const rgba = Ui.rgba;
      const horizontalBg = (hex, opacity, enabled, ratio) => {
        const solid = rgba(hex, opacity);
        if (!enabled || ratio >= 100) return solid;
        const end = rgba(hex, 0);
        const half = Math.max(0, Math.min(50, ratio / 2));
        const leftStop = (50 - half).toFixed(2).replace(/\.00$/, '');
        const rightStop = (50 + half).toFixed(2).replace(/\.00$/, '');
        return `linear-gradient(to right, ${end} 0%, ${solid} ${leftStop}%, ${solid} ${rightStop}%, ${end} 100%)`;
      };
      const anchorParts = ui.toolbarAnchor.split('-');
      const vars = {
        '--nv-ui-font': fontCss,
        '--nv-tb-gap': cq(ui.toolbarGap), '--nv-tb-ox': cq(ui.toolbarOffsetX), '--nv-tb-oy': cq(ui.toolbarOffsetY),
        '--nv-btn-fs': cq(ui.buttonFontSize), '--nv-btn-px': cq(ui.buttonPaddingX), '--nv-btn-py': cq(ui.buttonPaddingY),
        '--nv-btn-minw': cq(ui.buttonMinWidth), '--nv-btn-fg': ui.buttonTextColor,
        '--nv-btn-bg': horizontalBg(ui.buttonBgColor, ui.buttonBgOpacity, ui.buttonGradientEnabled, ui.buttonGradientOpaqueRatio),
        '--nv-btn-bc': ui.buttonBorderColor,
        '--nv-btn-bw': px(ui.buttonBorderWidth), '--nv-btn-radius': cq(ui.buttonRadius),
        '--nv-btn-active-bg': horizontalBg(ui.buttonActiveBgColor, 100, ui.buttonGradientEnabled, ui.buttonGradientOpaqueRatio),
        '--nv-btn-active-bc': ui.buttonActiveBorderColor, '--nv-btn-active-fg': ui.buttonActiveTextColor,
        '--nv-choices-width': `${ui.choicesWidth}%`, '--nv-choices-gap': cq(ui.choicesGap),
        '--nv-choices-ox': cq(ui.choicesOffsetX), '--nv-choices-oy': cq(ui.choicesOffsetY),
        '--nv-choices-align': ui.choicesAnchor === 'top' ? 'flex-start' : ui.choicesAnchor === 'bottom' ? 'flex-end' : 'center',
        '--nv-choices-dim': `rgba(0, 0, 0, ${ui.choicesDim / 100})`,
        '--nv-choice-fs': cq(ui.choiceFontSize), '--nv-choice-fg': ui.choiceTextColor,
        '--nv-choice-bg': horizontalBg(ui.choiceBgColor, ui.choiceBgOpacity, ui.choiceGradientEnabled, ui.choiceGradientOpaqueRatio),
        '--nv-choice-bc': rgba(ui.choiceBorderColor, ui.choiceBorderOpacity),
        '--nv-choice-bw': px(ui.choiceBorderWidth), '--nv-choice-radius': cq(ui.choiceRadius),
        '--nv-choice-px': cq(ui.choicePaddingX), '--nv-choice-py': cq(ui.choicePaddingY),
        '--nv-choice-align': ui.choicesTextAlign,
        '--nv-choice-hover-bg': horizontalBg(ui.choiceHoverBgColor, 98, ui.choiceGradientEnabled, ui.choiceGradientOpaqueRatio),
        '--nv-choice-hover-fg': ui.choiceHoverTextColor,
        '--nv-choice-lift': ui.choiceHoverLift ? '-1px' : '0px',
        '--nv-title-valign': ui.titleAnchor === 'top' ? 'flex-start' : ui.titleAnchor === 'bottom' ? 'flex-end' : 'center',
        '--nv-title-halign': ui.titleAlign === 'left' ? 'flex-start' : ui.titleAlign === 'right' ? 'flex-end' : 'center',
        '--nv-title-text-align': ui.titleAlign, '--nv-title-ox': cq(ui.titleOffsetX), '--nv-title-oy': cq(ui.titleOffsetY), '--nv-title-gap': cq(ui.titleGap),
        '--nv-title-fs': cq(ui.titleFontSize), '--nv-title-fg': ui.titleColor, '--nv-title-weight': ui.titleBold ? '700' : '400',
        '--nv-title-ls': `${ui.titleLetterSpacing / 100}em`,
        '--nv-title-shadow': titleTextShadow(ui, rgba),
        '--nv-tbtn-self-align': ui.titleButtonAlign === 'left' ? 'flex-start' : ui.titleButtonAlign === 'right' ? 'flex-end' : ui.titleButtonAlign === 'center' ? 'center' : 'auto',
        '--nv-tbtn-ox': cq(ui.titleButtonOffsetX),
        '--nv-title-ov-a': rgba(ui.titleOverlayColor, ui.titleOverlayStart), '--nv-title-ov-b': rgba(ui.titleOverlayColor, ui.titleOverlayEnd),
        '--nv-tbtn-fs': cq(ui.titleButtonFontSize), '--nv-tbtn-minw': cq(ui.titleButtonMinWidth),
        '--nv-tbtn-px': cq(ui.titleButtonPaddingX), '--nv-tbtn-py': cq(ui.titleButtonPaddingY), '--nv-tbtn-fg': ui.titleButtonTextColor,
        '--nv-tbtn-bg': horizontalBg(ui.titleButtonBgColor, ui.titleButtonBgOpacity, ui.titleButtonGradientEnabled, ui.titleButtonGradientOpaqueRatio),
        '--nv-tbtn-bc': rgba(ui.titleButtonBorderColor, ui.titleButtonBorderOpacity),
        '--nv-tbtn-bw': px(ui.titleButtonBorderWidth), '--nv-tbtn-radius': cq(ui.titleButtonRadius),
        '--nv-tbtn-hover-bg': horizontalBg(ui.titleButtonHoverBgColor, 98, ui.titleButtonGradientEnabled, ui.titleButtonGradientOpaqueRatio),
        '--nv-tbtn-hover-fg': ui.titleButtonHoverTextColor,
        '--nv-tbtn-hover-lift': ui.titleButtonHoverLift ? '-1px' : '0px',
        '--nv-log-w': `${ui.logWidth}%`, '--nv-log-h': `${ui.logHeight}%`, '--nv-log-ox': cq(ui.logOffsetX), '--nv-log-oy': cq(ui.logOffsetY),
        '--nv-log-bg': rgba(ui.logBgColor, ui.logBgOpacity), '--nv-log-bc': rgba(ui.logBorderColor, ui.logBorderOpacity),
        '--nv-log-bw': px(ui.logBorderWidth), '--nv-log-radius': cq(ui.logRadius), '--nv-log-fg': ui.logTextColor,
        '--nv-log-speaker': ui.logSpeakerColor, '--nv-log-fs': cq(ui.logFontSize), '--nv-log-close-fs': cq(ui.logCloseSize), '--nv-log-lh': String(ui.logLineHeight),
        '--nv-log-scroll-w': px(ui.logScrollbarStyle === 'minimal' ? Math.min(ui.logScrollbarWidth, 5) : ui.logScrollbarWidth),
        '--nv-log-scroll-thumb': ui.logScrollbarThumbColor, '--nv-log-scroll-hover': ui.logScrollbarHoverColor,
        '--nv-log-scroll-track': ui.logScrollbarTrackColor, '--nv-log-scroll-radius': px(ui.logScrollbarRadius),
        '--nv-log-sep': ui.logSeparator ? 'rgba(255, 255, 255, .12)' : 'transparent',
        '--nv-set-w': `${ui.settingsWidth}%`, '--nv-set-h': `${ui.settingsHeight}%`,
        '--nv-set-ox': cq(ui.settingsOffsetX), '--nv-set-oy': cq(ui.settingsOffsetY),
        '--nv-set-justify': ui.settingsContentAlign === 'center' ? 'center' : 'flex-start',
        '--nv-set-label-w': cq(ui.settingsLabelWidth), '--nv-set-label-weight': ui.settingsLabelBold ? '700' : '400',
        '--nv-set-label-align': ui.settingsLabelAlign,
        '--nv-set-slider-w': `${ui.settingsSliderWidth}%`, '--nv-set-gap': cq(ui.settingsRowGap),
        '--nv-set-accent': ui.settingsSliderColor, '--nv-set-track': ui.settingsSliderTrackColor,
        '--nv-set-slider-h': px(ui.settingsSliderHeight), '--nv-set-slider-r': px(ui.settingsSliderRadius),
        '--nv-set-thumb-bg': ui.settingsSliderThumbColor,
        '--nv-set-thumb-w': px(ui.settingsSliderThumbShape === 'pill' ? Math.max(6, Math.round(ui.settingsSliderThumbSize * 0.55)) : ui.settingsSliderThumbSize),
        '--nv-set-thumb-h': px(ui.settingsSliderThumbShape === 'pill' ? Math.round(ui.settingsSliderThumbSize * 1.35) : ui.settingsSliderThumbSize),
        '--nv-set-thumb-r': ui.settingsSliderThumbShape === 'square' ? '2px' : '999px',
        '--nv-set-bg': rgba(ui.settingsBgColor, ui.settingsBgOpacity),
        '--nv-set-bc': rgba(ui.settingsBorderColor, ui.settingsBorderOpacity), '--nv-set-bw': px(ui.settingsBorderWidth),
        '--nv-set-radius': cq(ui.settingsRadius), '--nv-set-fg': ui.settingsTextColor, '--nv-set-fs': cq(ui.settingsFontSize), '--nv-set-close-fs': cq(ui.settingsCloseSize)
      };
      Object.entries(vars).forEach(([name, value]) => shell.style.setProperty(name, value));

      const splitInside = ui.toolbarPlacement === 'inside' && Boolean(ui.toolbarSplit);
      placeToolbar(ui.toolbarPlacement, splitInside);
      toolbar.dataset.placement = ui.toolbarPlacement;
      toolbar.dataset.v = anchorParts[0];
      toolbar.dataset.h = splitInside ? 'right' : anchorParts[1];
      toolbar.dataset.direction = ui.toolbarDirection;
      toolbarLeft.dataset.placement = ui.toolbarPlacement;
      toolbarLeft.dataset.v = anchorParts[0];
      toolbarLeft.dataset.h = 'left';
      toolbarLeft.dataset.direction = ui.toolbarDirection;
      const labels = { log: ui.labelLog, hide: ui.labelHide, auto: ui.labelAuto, skip: ui.labelSkip, settings: ui.labelSettings };
      const shown = { log: ui.showLog, hide: ui.showHide, auto: ui.showAuto, skip: ui.showSkip, settings: ui.showSettings };
      const styles = { log: ui.styleLog, hide: ui.styleHide, auto: ui.styleAuto, skip: ui.styleSkip, settings: ui.styleSettings };
      const hoverColors = { log: ui.logHoverColor, hide: ui.hideHoverColor, auto: ui.autoHoverColor, skip: ui.skipHoverColor, settings: ui.settingsHoverColor };
      BUTTON_ORDER.forEach(key => {
        renderToolButton(toolbarButtons[key], key, labels[key], styles[key]);
        toolbarButtons[key].hidden = !shown[key];
        toolbarButtons[key].dataset.hoverColor = hoverColors[key] ? '1' : '0';
        toolbarButtons[key].dataset.activeColor = ui.buttonActiveBgEnabled ? '1' : '0';
        toolbarButtons[key].dataset.hoverTextColor = ui.buttonActiveTextColorEnabled ? '1' : '0';
      });
      choicesLayer.querySelectorAll('.nv-choice-button').forEach(button => {
        button.dataset.hoverColor = ui.choiceHoverColor ? '1' : '0';
        button.dataset.hoverTextColor = ui.choiceHoverTextColorEnabled ? '1' : '0';
      });
      if (splitInside) {
        toolbarLeft.hidden = !LEFT_SPLIT_KEYS.some(key => shown[key]);
        toolbar.hidden = !RIGHT_SPLIT_KEYS.some(key => shown[key]);
      } else {
        toolbarLeft.hidden = true;
        toolbar.hidden = !Object.values(shown).some(Boolean);
      }
      status.hidden = !ui.showStatus || Boolean(engine.ended);
      stage.classList.toggle('has-preview-mute', previewMode);
      if (logPanel) renderLogPanel();
      if (settingsPanel) renderSettingsPanel();
      if (titlePanel) renderTitle();
    }

    // Experimental features are isolated from standard UI settings and default to OFF.
    function applyExperimentalSettings(source) {
      const Exp = root.NovelCore.ExperimentalSettings;
      const exp = Exp ? Exp.normalize(source) : {};
      expConfig = exp;

      if (exp.expAdvanceHintEnabled) {
        advanceHint.textContent = exp.expAdvanceHintText;
        shell.style.setProperty('--nv-hint-fs', `${exp.expAdvanceHintSize}cqw`);
        shell.style.setProperty('--nv-hint-fg', exp.expAdvanceHintColor);
        shell.style.setProperty('--nv-hint-right', `${exp.expAdvanceHintRight}%`);
        shell.style.setProperty('--nv-hint-bottom', `${exp.expAdvanceHintBottom}%`);
        shell.style.setProperty('--nv-hint-anim', exp.expAdvanceHintBlink ? 'nv-blink 1s infinite' : 'none');
      } else {
        advanceHint.textContent = '▼';
        shell.style.removeProperty('--nv-hint-fs');
        shell.style.removeProperty('--nv-hint-fg');
        shell.style.removeProperty('--nv-hint-right');
        shell.style.removeProperty('--nv-hint-bottom');
        shell.style.removeProperty('--nv-hint-anim');
      }

      if (exp.expStageStyleEnabled) {
        stage.dataset.expStageStyle = '1';
        shell.style.setProperty('--nv-stage-bg', exp.expStageBgColor);
        shell.style.setProperty('--nv-stage-radius', `${exp.expStageRadius}cqw`);
        shell.style.setProperty('--nv-sprite-move', `${exp.expSpriteMoveSec}s`);
        shell.style.setProperty('--nv-sprite-fade', `${exp.expSpriteFadeSec}s`);
        if (exp.expStageFilter && exp.expStageFilter !== 'none') stage.dataset.expFilter = exp.expStageFilter;
        else delete stage.dataset.expFilter;
      } else {
        delete stage.dataset.expStageStyle;
        shell.style.removeProperty('--nv-stage-bg');
        shell.style.removeProperty('--nv-stage-radius');
        shell.style.removeProperty('--nv-sprite-move');
        shell.style.removeProperty('--nv-sprite-fade');
        delete stage.dataset.expFilter;
      }

      if (!exp.expKeyboardEnabled && uiHiddenMode) {
        uiHiddenMode = false;
        stage.classList.remove('is-ui-hidden');
      }

      customStyleNode.textContent = exp.expCustomCssEnabled ? String(exp.expCustomCss || '') : '';
    }

    applyProjectSettings(project.settings || {});

    function render(state) {
      currentState = state;
      const blurStrength = Math.max(0, Math.min(20, Number(state.overlay?.blur ?? 0) || 0));
      const blurDuration = Math.max(0, Number(state.overlay?.blurDuration ?? 0) || 0);
      const blurRadius = `${(blurStrength * 0.1).toFixed(2)}cqw`;
      const zoom = 1 + blurStrength / 400;
      const backgroundFade = Math.max(0, Number(state.background?.fade || 0));
      const opacityDuration = backgroundFade > 0 ? Math.max(0.05, backgroundFade / 2) : 0;

      // Blur only the scene layers. Dialogue, choices, and screen overlays stay crisp.
      bg.style.transition = `opacity ${opacityDuration}s ease, filter ${blurDuration}s ease, transform ${blurDuration}s ease`;
      bg.style.filter = blurStrength > 0 ? `blur(${blurRadius})` : 'none';
      bg.style.transform = blurStrength > 0 ? `scale(${zoom})` : 'none';
      sprites.style.transition = `filter ${blurDuration}s ease`;
      sprites.style.filter = blurStrength > 0 ? `blur(${blurRadius})` : 'none';

      const nextBackgroundSrc = state.background && state.background.src ? state.background.src : '';
      if (nextBackgroundSrc !== renderedBackgroundSrc) {
        renderedBackgroundSrc = nextBackgroundSrc;
        if (backgroundTimer) clearTimeout(backgroundTimer);
        const fade = Number(state.background?.fade || 0);
        if (fade > 0) {
          bg.style.opacity = '0';
          backgroundTimer = setTimeout(() => {
            bg.style.backgroundImage = nextBackgroundSrc ? `url("${nextBackgroundSrc}")` : '';
            requestAnimationFrame(() => { bg.style.opacity = '1'; });
          }, fade * 500);
        } else {
          bg.style.opacity = '1';
          bg.style.backgroundImage = nextBackgroundSrc ? `url("${nextBackgroundSrc}")` : '';
        }
      }
      cg.src = state.cg ? state.cg.src : '';
      cg.classList.toggle('is-visible', Boolean(state.cg));
      const activeSprites = new Set();
      state.sprites.forEach(sprite => {
        activeSprites.add(sprite.character);
        let item = spriteNodes.get(sprite.character);
        if (!item) {
          item = element('div', 'nv-sprite');
          const image = element('img', '');
          item.append(image);
          spriteNodes.set(sprite.character, item);
          sprites.append(item);
        }
        item.className = `nv-sprite nv-position-${positionClass(sprite.position)}`;
        const baseLeft = ({ '左': 23, '中央': 50, '右': 77 })[sprite.position] ?? 50;
        const offsetX = Math.max(-50, Math.min(50, Number(sprite.offsetXPercent ?? 0) || 0));
        const offsetY = Math.max(-50, Math.min(50, Number(sprite.offsetYPercent ?? 0) || 0));
        const size = Math.max(10, Math.min(300, Number(sprite.sizePercent ?? 100) || 100));
        item.style.left = `calc(${baseLeft}% + ${offsetX}%)`;
        item.style.top = `calc(50% + ${offsetY}%)`;
        item.style.transform = `translate(-50%, -50%) scale(${size / 100})`;
        item.style.opacity = String(sprite.opacity ?? 1);
        item.style.transitionDuration = `${Math.max(0, Number(sprite.transitionDuration ?? 0.35))}s`;
        const image = item.querySelector('img');
        if (image.getAttribute('src') !== sprite.src) image.src = sprite.src;
        image.alt = sprite.character;
      });
      for (const [character, item] of spriteNodes.entries()) {
        if (!activeSprites.has(character)) {
          item.remove();
          spriteNodes.delete(character);
        }
      }
      overlay.style.transition = `opacity ${Math.max(0, Number(state.overlay.duration || 0))}s ease`;
      flash.style.transition = `opacity ${Math.max(0, Number(state.overlay.duration || 0))}s ease`;
      overlay.style.opacity = String(state.overlay.black || 0);
      flash.style.opacity = String(state.overlay.flash || 0);
      stage.classList.toggle('is-shaking', Boolean(state.overlay.shake));

      const showDialogue = Boolean(state.dialogue) && !introHold;
      if (showDialogue) {
        dialogueBox.classList.add('is-visible');
        nameplate.textContent = state.dialogue.speaker || '';
        nameplate.classList.toggle('is-hidden', !state.dialogue.speaker);
        const dialogueKey = `${state.dialogue.line}|${state.dialogue.speaker}|${state.dialogue.text}`;
        if (dialogueKey !== activeDialogueKey) beginTyping(state.dialogue, dialogueKey);
        else dialogueText.textContent = dialogueCharacters.slice(0, shownCharacters).join('');
        advanceHint.classList.toggle('is-hidden', !typingComplete);
      } else {
        dialogueBox.classList.remove('is-visible');
        clearTyping();
        activeDialogueKey = null;
        typingComplete = true;
      }

      renderChoices(state.choices);

      if (state.error) {
        errorBox.textContent = state.error;
        errorBox.classList.add('is-visible');
      } else {
        errorBox.classList.remove('is-visible');
      }

      status.textContent = `変数 ${Object.keys(state.variables).length} 件`;
      status.hidden = !uiConfig.showStatus || Boolean(state.ended);
      if (state.ended || state.error) { engine.auto = false; engine.skip = false; }
      syncToolbar();
      if (engine.auto && showDialogue && typingComplete && !state.choices && !state.error && !modalOpen()) scheduleAuto();
      else clearAuto();
      if (engine.skip) kickSkip();
    }

    function renderChoices(list) {
      const items = list || (previewChoicesActive ? SAMPLE_CHOICES.map(text => ({ text, sample: true })) : null);
      choicesLayer.innerHTML = '';
      choicesLayer.classList.toggle('has-choices', Boolean(items));
      if (!items) return;
      const choicesBox = element('div', 'nv-choices-box');
      items.forEach((choice, index) => {
        const button = element('button', 'nv-choice-button', choice.text);
        button.type = 'button';
        button.dataset.hoverColor = uiConfig.choiceHoverColor ? '1' : '0';
        button.dataset.hoverTextColor = uiConfig.choiceHoverTextColorEnabled ? '1' : '0';
        button.addEventListener('click', () => {
          if (choice.sample) { previewChoicesActive = false; renderChoices(engine.choices); return; }
          engine.choose(index);
        });
        choicesBox.append(button);
      });
      choicesLayer.append(choicesBox);
    }

    function modalOpen() {
      return Boolean(logPanel || settingsPanel || staffRollPanel);
    }

    // Choices (and their dimming layer) step aside while the log or settings screen is open and return when it closes.
    function syncChoicesVisibility() {
      choicesLayer.classList.toggle('is-suspended', modalOpen());
      shell.classList.toggle('is-modal-open', modalOpen());
    }

    // Keeps the toolbar in step with the game: active highlights, and which buttons can be used.
    function syncToolbar() {
      autoButton.classList.toggle('is-active', Boolean(engine.auto));
      skipButton.classList.toggle('is-active', Boolean(engine.skip));
      const onTitle = Boolean(titlePanel);
      Object.keys(toolbarButtons).forEach(key => {
        toolbarButtons[key].disabled = onTitle && key !== 'settings';
      });
    }

    function positionClass(position) {
      if (position === '左') return 'left';
      if (position === '右') return 'right';
      if (position === '中央') return 'center';
      return 'custom';
    }

    function clearTyping() {
      if (typingTimer) clearTimeout(typingTimer);
      typingTimer = null;
    }

    function beginTyping(dialogue, key) {
      clearTyping();
      clearAuto();
      activeDialogueKey = key;
      dialogueCharacters = Array.from(String(dialogue.text || ''));
      shownCharacters = 0;
      typingComplete = dialogueCharacters.length === 0;
      const speed = engine.skip ? 0 : Math.max(0, Number((project.settings || {}).textSpeed ?? 25));
      const tick = () => {
        shownCharacters = Math.min(dialogueCharacters.length, shownCharacters + 1);
        dialogueText.textContent = dialogueCharacters.slice(0, shownCharacters).join('');
        if (shownCharacters >= dialogueCharacters.length) {
          typingComplete = true;
          advanceHint.classList.remove('is-hidden');
          if (engine.auto) scheduleAuto();
        } else {
          typingTimer = setTimeout(tick, speed);
        }
      };
      dialogueText.textContent = '';
      if (speed === 0 || dialogueCharacters.length === 0) {
        shownCharacters = dialogueCharacters.length;
        dialogueText.textContent = dialogueCharacters.join('');
        typingComplete = true;
        advanceHint.classList.remove('is-hidden');
      } else {
        advanceHint.classList.add('is-hidden');
        typingTimer = setTimeout(tick, speed);
      }
    }

    function finishTyping() {
      clearTyping();
      shownCharacters = dialogueCharacters.length;
      dialogueText.textContent = dialogueCharacters.join('');
      typingComplete = true;
      advanceHint.classList.remove('is-hidden');
      if (engine.auto && engine.dialogue) scheduleAuto();
    }

    function clearAuto() {
      if (autoTimer) clearTimeout(autoTimer);
      autoTimer = null;
    }

    function scheduleAuto() {
      clearAuto();
      if (destroyed || !engine.auto) return;
      const delay = Math.max(700, Number((project.settings || {}).autoDelay || 1800));
      autoTimer = setTimeout(autoStep, delay);
    }

    function autoStep() {
      autoTimer = null;
      if (destroyed || !engine.auto) return;
      // Never lose the auto timer: if the engine is still busy, a panel is open or the text is still being typed, look again shortly.
      if (engine.busy || modalOpen() || introHold || !typingComplete) { autoTimer = setTimeout(autoStep, 200); return; }
      if (engine.dialogue && !engine.choices && !engine.ended) engine.advance();
    }

    function setAuto(on) {
      engine.auto = Boolean(on);
      if (engine.auto) engine.skip = false;
      syncToolbar();
      if (engine.auto && engine.dialogue && typingComplete && !engine.choices) scheduleAuto();
      else clearAuto();
    }

    function setSkip(on) {
      engine.skip = Boolean(on);
      if (engine.skip) { engine.auto = false; clearAuto(); }
      syncToolbar();
      if (engine.skip) {
        if (engine.dialogue && !typingComplete) finishTyping();
        kickSkip();
      }
    }

    function skipCanRun() {
      return engine.skip && !destroyed && !engine.ended && !engine.error && !engine.choices && !modalOpen() && !titlePanel && !introHold;
    }

    // One skip loop at a time. It waits out busy periods instead of quitting, pauses at choices and while a panel is open,
    // and is restarted by render() / closing a panel / choosing an option.
    async function kickSkip() {
      if (skipLoopActive || !skipCanRun()) return;
      skipLoopActive = true;
      try {
        while (skipCanRun()) {
          if (engine.busy) { await new Promise(resolve => setTimeout(resolve, 30)); continue; }
          if (!engine.dialogue) break;
          if (!typingComplete) finishTyping();
          await engine.advance();
          await new Promise(resolve => setTimeout(resolve, 35));
        }
      } finally {
        skipLoopActive = false;
      }
      if (engine.skip && skipCanRun() && engine.dialogue && !engine.busy) kickSkip();
    }

    async function start(startCommandIndex = 0, initialVariables = {}) {
      if (parsedErrors.length) {
        errorBox.textContent = parsedErrors.map(error => `${error.line}行目：${error.message}`).join('\n');
        errorBox.classList.add('is-visible');
        return;
      }
      cancelTransition();
      closeTitle();
      await engine.start(startCommandIndex, initialVariables);
    }

    function cancelTransition() {
      transitionToken += 1;
      transitionRunning = false;
      if (transitionTimer) clearTimeout(transitionTimer);
      transitionTimer = null;
      transitionFade.style.transition = 'none';
      transitionFade.style.opacity = '0';
      transitionFade.style.pointerEvents = 'none';
      if (introHold) {
        introHold = false;
        if (currentState) render(currentState);
      }
    }

    // Fades the cover layer to `opacity` over `seconds`. Resolves when finished, or at once if the transition was cancelled.
    function fadeCover(opacity, seconds, token) {
      return new Promise(resolve => {
        if (token !== transitionToken || destroyed) { resolve(); return; }
        const duration = Math.max(0, Number(seconds) || 0);
        transitionFade.style.pointerEvents = 'auto';
        transitionFade.style.transition = duration > 0 ? `opacity ${duration}s ease-in-out` : 'none';
        void transitionFade.offsetWidth;
        transitionFade.style.opacity = String(opacity);
        if (duration <= 0) { resolve(); return; }
        transitionTimer = setTimeout(() => { transitionTimer = null; resolve(); }, duration * 1000);
      });
    }

    function pause(seconds, token) {
      return new Promise(resolve => {
        if (token !== transitionToken || destroyed || !(seconds > 0)) { resolve(); return; }
        transitionTimer = setTimeout(() => { transitionTimer = null; resolve(); }, seconds * 1000);
      });
    }

    // Starts the game from the title screen: slow blackout, switch to the story, slow fade-in, then the message window
    // appears after a short wait. The story itself runs behind the black screen so nothing is delayed twice.
    async function startFromTitle() {
      if (transitionRunning || destroyed) return;
      if (parsedErrors.length || !uiConfig.titleFadeEnabled) { await start(); return; }
      const token = ++transitionToken;
      const fadeOut = uiConfig.titleFadeOutSec;
      const fadeIn = uiConfig.titleFadeInSec;
      const messageDelay = uiConfig.titleMessageDelaySec;
      transitionRunning = true;
      await fadeCover(1, fadeOut, token);
      if (token !== transitionToken || destroyed) return;
      introHold = true;
      closeTitle();
      const running = engine.start(0);
      await fadeCover(0, fadeIn, token);
      if (token !== transitionToken || destroyed) return;
      transitionFade.style.pointerEvents = 'none';
      await pause(messageDelay, token);
      if (token !== transitionToken || destroyed) return;
      transitionRunning = false;
      introHold = false;
      if (currentState) render(currentState);
      await running;
    }

    function showTitle() {
      cancelTransition();
      clearAuto();
      engine.auto = false;
      engine.skip = false;
      closePanels();
      if (titlePanel) {
        renderTitle();
        syncConfiguredScreenBgm('titleBgm', { stopWhenEmpty: true });
        return;
      }
      titlePanel = element('div', 'nv-title-screen');
      stage.append(titlePanel);
      renderTitle();
      syncConfiguredScreenBgm('titleBgm', { stopWhenEmpty: true });
      syncToolbar();
    }

    // Builds the title screen contents from the project settings; called again whenever a setting changes.
    function renderTitle() {
      if (!titlePanel) return;
      titlePanel.innerHTML = '';
      const titleBackground = (project.assets || []).find(asset => asset.type === 'title' && asset.name === project.settings?.titleBackground);
      if (titleBackground) {
        titlePanel.style.backgroundImage = `linear-gradient(135deg, var(--nv-title-ov-a), var(--nv-title-ov-b)), url("${titleBackground.src || titleBackground.dataUrl || ''}")`;
        titlePanel.style.backgroundPosition = 'center';
        titlePanel.style.backgroundSize = 'cover';
      } else {
        titlePanel.style.backgroundImage = '';
      }
      const content = element('div', 'nv-title-content');
      const logo = root.NovelCore.UiSettings.normalizeLogo(project.settings?.titleLogo);
      const title = logo.enabled && logo.segments.some(segment => segment.text !== '')
        ? buildLogo(logo)
        : element('div', 'nv-title-text', project.settings?.title || project.name || 'Novel Game');
      title.hidden = !uiConfig.titleShowText;
      const startButton = element('button', 'nv-title-button', uiConfig.titleButtonLabel);
      startButton.type = 'button';
      startButton.dataset.hoverColor = uiConfig.titleButtonHoverColor ? '1' : '0';
      startButton.dataset.hoverTextColor = uiConfig.titleButtonHoverTextColorEnabled ? '1' : '0';
      startButton.addEventListener('click', () => {
        startFromTitle();
        if (typeof options.onTitleStart === 'function') options.onTitleStart();
      });
      content.append(title, startButton);
      titlePanel.append(content);
    }

    function finishStaffRoll() {
      if (!staffRollPanel) return;
      if (staffRollTimer) clearTimeout(staffRollTimer);
      staffRollTimer = null;
      if (staffRollFrame !== null) {
        if (typeof root.cancelAnimationFrame === 'function') root.cancelAnimationFrame(staffRollFrame);
        else clearTimeout(staffRollFrame);
      }
      staffRollFrame = null;
      staffRollPanel.remove();
      staffRollPanel = null;
      shell.classList.remove('is-staff-roll-open');
      const finishedBgm = staffRollBgmSrc;
      staffRollBgmSrc = '';
      if (finishedBgm && engine.bgm === finishedBgm) engine.stopBgm(0.8, false);
      const resolve = staffRollResolve;
      staffRollResolve = null;
      if (resolve) resolve();
      resumeAfterPanel();
    }

    function showStaffRoll() {
      const entries = Array.isArray(project.settings?.staffRoll)
        ? project.settings.staffRoll.map(entry => ({
          role: String(entry?.role ?? '').trim(),
          names: String(entry?.names ?? '').trim()
        })).filter(entry => entry.role || entry.names)
        : [];
      if (!entries.length) return Promise.resolve();

      clearAuto();
      engine.auto = false;
      engine.skip = false;
      staffRollBgmSrc = syncConfiguredScreenBgm('staffRollBgm', { stopWhenEmpty: true });
      syncToolbar();
      return new Promise(resolve => {
        if (staffRollPanel) finishStaffRoll();
        staffRollResolve = resolve;
        staffRollPanel = element('div', 'nv-staff-roll-screen');
        staffRollPanel.setAttribute('role', 'region');
        staffRollPanel.setAttribute('aria-label', 'スタッフロール');

        const scroll = element('div', 'nv-staff-roll-scroll');
        const heading = element('div', 'nv-staff-roll-heading', 'STAFF ROLL');
        const gameTitle = element('div', 'nv-staff-roll-game-title', project.settings?.title || project.name || '');
        const list = element('div', 'nv-staff-roll-list');
        entries.forEach(entry => {
          const row = element('div', 'nv-staff-roll-entry');
          const role = element('div', 'nv-staff-roll-role', entry.role);
          const names = element('div', 'nv-staff-roll-names');
          entry.names.split(/[、,，\r\n]+/).map(name => name.trim()).filter(Boolean).forEach(name => {
            names.append(element('div', 'nv-staff-roll-name', name));
          });
          row.append(role, names);
          list.append(row);
        });
        scroll.append(heading, gameTitle, list);
        staffRollPanel.append(scroll);
        stage.append(staffRollPanel);
        shell.classList.add('is-staff-roll-open');
        syncChoicesVisibility();

        const stageHeight = stage.clientHeight || 405;
        const stageWidth = stage.clientWidth || 720;
        const scrollHeight = scroll.offsetHeight;
        const distance = stageHeight + scrollHeight;
        const speed = Math.max(28, stageWidth * 0.035);
        const duration = Math.max(9000, distance / speed * 1000);
        scroll.style.transition = 'none';
        scroll.style.transform = `translate3d(0, ${stageHeight}px, 0)`;
        // Commit the off-screen starting position before beginning the upward motion.
        void scroll.offsetHeight;
        scroll.style.transition = `transform ${duration}ms linear`;
        const requestFrame = typeof root.requestAnimationFrame === 'function'
          ? callback => root.requestAnimationFrame(callback)
          : callback => setTimeout(callback, 16);
        staffRollFrame = requestFrame(() => {
          staffRollFrame = requestFrame(() => {
            staffRollFrame = null;
            if (staffRollPanel) scroll.style.transform = `translate3d(0, ${-scrollHeight}px, 0)`;
          });
        });
        staffRollTimer = setTimeout(finishStaffRoll, duration + 150);
      });
    }

    // Title logo: every segment is its own span so size, font, colour, weight and height can differ per character.
    function buildLogo(logo) {
      const Ui = root.NovelCore.UiSettings;
      const wrap = element('div', 'nv-title-text nv-title-logo');
      wrap.setAttribute('role', 'img');
      wrap.setAttribute('aria-label', project.settings?.title || project.name || 'Novel Game');
      wrap.dataset.align = logo.align;
      wrap.dataset.textAlign = logo.textAlign;
      let line = null;
      logo.segments.forEach(segment => {
        if (segment.text === '') return;
        if (!line || segment.breakBefore) {
          line = element('div', 'nv-logo-line');
          wrap.append(line);
        }
        const span = element('span', 'nv-logo-seg', segment.text);
        span.setAttribute('aria-hidden', 'true');
        span.style.fontSize = `${segment.size}%`;
        span.style.letterSpacing = `${uiConfig.titleLetterSpacing / 100}em`;
        if (segment.font !== 'inherit') {
          span.style.fontFamily = Ui.resolveFont(segment.font);
          requestFont(segment.font);
        }
        if (segment.color) span.style.color = segment.color;
        if (segment.weight !== 'inherit') span.style.fontWeight = segment.weight === 'bold' ? '700' : '400';
        if (segment.offsetY) span.style.top = `${segment.offsetY / 100}em`;
        line.append(span);
      });
      return wrap;
    }

    function showLaunchLoading(completed, total) {
      if (launchPanel) launchPanel.remove();
      launchPanel = element('div', 'nv-launch-screen');
      launchPanel.setAttribute('role', 'status');
      launchPanel.setAttribute('aria-live', 'polite');
      const label = element('div', 'nv-launch-label', `読み込み中... ${completed} / ${total}`);
      const track = element('div', 'nv-launch-progress');
      const bar = element('div', 'nv-launch-progress-bar');
      bar.style.width = `${total > 0 ? completed / total * 100 : 100}%`;
      track.append(bar);
      launchPanel.append(label, track);
      stage.append(launchPanel);
    }

    function updateLaunchProgress(completed, total) {
      if (!launchPanel) return;
      const label = launchPanel.querySelector('.nv-launch-label');
      const bar = launchPanel.querySelector('.nv-launch-progress-bar');
      if (label) label.textContent = `読み込み中... ${completed} / ${total}`;
      if (bar) bar.style.width = `${total > 0 ? completed / total * 100 : 100}%`;
    }

    function preloadImage(src) {
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = async () => {
          try {
            if (typeof image.decode === 'function') await image.decode();
            resolve();
          } catch (error) { reject(error); }
        };
        image.onerror = () => reject(new Error(`画像を読み込めませんでした: ${src}`));
        image.src = src;
        if (image.complete && image.naturalWidth > 0) {
          if (typeof image.decode === 'function') image.decode().then(resolve, reject);
          else resolve();
        }
      });
    }

    async function preloadAudio(src) {
      let playbackSrc = src;
      let fetchedCompletely = false;
      try {
        // Fetching the complete file before creating the media element avoids late network reads during play.
        // The file:// fallback below keeps locally opened exports usable in browsers that block fetch there.
        const response = await fetch(src, { cache: 'force-cache' });
        if (response.ok) {
          const blob = await response.blob();
          fetchedCompletely = blob.size > 0;
          if (fetchedCompletely) {
            playbackSrc = URL.createObjectURL(blob);
            launchObjectUrls.add(playbackSrc);
          }
        }
      } catch (_) { /* Fall back to the browser's native media loader, including file:// URLs. */ }

      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = playbackSrc;
      await new Promise(resolve => {
        if (audio.readyState >= (fetchedCompletely ? 2 : 3)) { resolve(); return; }
        const finish = () => {
          audio.removeEventListener('canplaythrough', finish);
          audio.removeEventListener('loadeddata', finish);
          audio.removeEventListener('error', finish);
          resolve();
        };
        audio.addEventListener(fetchedCompletely ? 'loadeddata' : 'canplaythrough', finish, { once: true });
        audio.addEventListener('error', finish, { once: true });
        audio.load();
      });
      preloadedAudio.set(src, audio);
    }

    async function preloadRuntimeAssets() {
      const tasks = new Map();
      (project.assets || []).forEach(asset => {
        if (!asset || typeof asset !== 'object') return;
        const src = engine.assetSource(asset);
        if (!src || tasks.has(src)) return;
        if (asset.type === 'bgm' || asset.type === 'se') {
          tasks.set(src, () => preloadAudio(src));
        } else if (String(asset.mime || '').startsWith('image/') || ['background', 'character', 'cg', 'title'].includes(asset.type)) {
          tasks.set(src, () => preloadImage(src));
        }
      });
      const total = tasks.size;
      let completed = 0;
      showLaunchLoading(completed, total);
      if (total === 0) updateLaunchProgress(1, 1);
      await Promise.all(Array.from(tasks, async ([src, load]) => {
        try { await load(); } catch (_) { /* A missing asset should not prevent the game from opening. */ }
        completed += 1;
        updateLaunchProgress(completed, total);
      }));
      engine.setPreloadedAudio(preloadedAudio);
    }

    function showLaunchGate() {
      if (launchPanel) launchPanel.remove();
      launchPanel = element('div', 'nv-launch-screen');
      const startButton = element('button', 'nv-launch-start', 'クリックしてゲームを開始');
      startButton.type = 'button';
      startButton.addEventListener('click', () => {
        if (destroyed || !launchPanel) return;
        engine.unlockAudio();
        // A muted media-element play inside this trusted click also primes browsers that gate HTMLAudio separately.
        const firstAudio = preloadedAudio.values().next().value;
        if (firstAudio) {
          firstAudio.muted = true;
          const priming = firstAudio.play();
          if (priming && typeof priming.then === 'function') {
            priming.then(() => {
              firstAudio.pause();
              try { firstAudio.currentTime = 0; } catch (_) { /* ignore */ }
              firstAudio.muted = false;
            }).catch(() => { firstAudio.muted = false; });
          } else {
            firstAudio.pause();
            firstAudio.muted = false;
          }
        }
        launchPanel.remove();
        launchPanel = null;
        showTitle();
      }, { once: true });
      launchPanel.append(startButton);
      stage.append(launchPanel);
    }

    async function beginLaunchSequence() {
      try {
        await preloadRuntimeAssets();
      } catch (_) {
        // Keep the launch path available even if a browser cannot preload one of the optional media formats.
      }
      if (!destroyed) showLaunchGate();
    }

    function closeTitle() {
      if (titlePanel) titlePanel.remove();
      titlePanel = null;
      titlePreviewActive = false;
      if (engine.bgm) engine.stopBgm(0.55, false);
      syncToolbar();
    }

    function closePanel(panel) {
      if (panel) panel.remove();
    }

    function closeLog() {
      closePanel(logPanel);
      logPanel = null;
      logSampleActive = false;
      resumeAfterPanel();
    }

    function closeSettings() {
      closePanel(settingsPanel);
      settingsPanel = null;
      resumeAfterPanel();
    }

    function closePanels() {
      closeLog();
      closeSettings();
    }

    // Auto play and skip stand still while a panel is open; pick them up again once it is closed.
    function resumeAfterPanel() {
      syncChoicesVisibility();
      if (modalOpen() || destroyed) return;
      if (engine.auto && engine.dialogue && typingComplete && !engine.choices) scheduleAuto();
      if (engine.skip) kickSkip();
    }

    function openLog() {
      if (logPanel) { closeLog(); return; }
      closeSettings();
      clearAuto();
      logPanel = element('div', 'nv-modal-panel nv-log-panel');
      stage.append(logPanel);
      renderLogPanel();
      syncChoicesVisibility();
    }

    function renderLogPanel() {
      if (!logPanel) return;
      logPanel.innerHTML = '';
      const head = element('div', 'nv-modal-head', uiConfig.logTitle);
      const close = element('button', 'nv-modal-close');
      close.type = 'button';
      renderToolButton(close, 'close', uiConfig.logCloseLabel, uiConfig.logCloseStyle);
      close.dataset.hoverColor = uiConfig.logCloseHoverColor ? '1' : '0';
      close.addEventListener('click', closeLog);
      head.append(close);
      const body = element('div', 'nv-log-body');
      body.dataset.scrollStyle = uiConfig.logScrollbarStyle;
      let entries = engine.log || [];
      if (!entries.length && logSampleActive) entries = SAMPLE_LOG;
      entries.forEach(entry => {
        const row = element('div', 'nv-log-entry');
        if (entry.speaker) row.append(element('strong', '', entry.speaker));
        row.append(element('div', '', entry.text));
        body.append(row);
      });
      if (!entries.length) body.append(element('div', 'nv-log-empty', 'まだ表示された台詞はありません。'));
      logPanel.append(head, body);
      body.scrollTop = body.scrollHeight;
    }

    function openSettings() {
      if (settingsPanel) { closeSettings(); return; }
      closeLog();
      clearAuto();
      settingsPanel = element('div', 'nv-modal-panel nv-settings-panel');
      stage.append(settingsPanel);
      renderSettingsPanel();
      syncChoicesVisibility();
    }

    function renderSettingsPanel() {
      if (!settingsPanel) return;
      settingsPanel.innerHTML = '';
      const head = element('div', 'nv-modal-head', uiConfig.settingsTitle);
      const close = element('button', 'nv-modal-close');
      close.type = 'button';
      renderToolButton(close, 'close', uiConfig.settingsCloseLabel, uiConfig.settingsCloseStyle);
      close.dataset.hoverColor = uiConfig.settingsCloseHoverColor ? '1' : '0';
      close.addEventListener('click', closeSettings);
      head.append(close);
      const body = element('div', 'nv-settings-body');
      addRange(body, uiConfig.settingsBgmLabel, engine.config.bgmVolume * 100, value => {
        engine.config.bgmVolume = value / 100;
        if (engine.bgmAudio) engine.bgmAudio.volume = value / 100;
      });
      addRange(body, uiConfig.settingsSeLabel, engine.config.seVolume * 100, value => { engine.config.seVolume = value / 100; });
      settingsPanel.append(head, body);
    }

    function addRange(parent, label, initial, onChange) {
      const wrap = element('label', 'nv-range-row');
      const title = element('span', 'nv-range-label', label);
      const input = element('input');
      const pct = Math.max(0, Math.min(100, Math.round(initial)));
      input.type = 'range'; input.min = '0'; input.max = '100'; input.value = String(pct);
      input.style.setProperty('--nv-slider-pct', `${pct}%`);
      const valueText = element('span', 'nv-range-value', `${pct}`);
      valueText.hidden = !uiConfig.settingsShowValue;
      input.addEventListener('input', () => {
        input.style.setProperty('--nv-slider-pct', `${input.value}%`);
        valueText.textContent = input.value;
        onChange(Number(input.value));
      });
      const control = element('div', 'nv-range-control');
      control.append(input, valueText);
      wrap.append(title, control);
      parent.append(wrap);
    }

    // Used by the editor's "show in preview" buttons so a screen can be styled without playing through the game.
    function showPreviewPanel(kind) {
      if (kind !== 'choices' && previewChoicesActive) { previewChoicesActive = false; renderChoices(engine.choices); }
      if (kind !== 'title' && titlePreviewActive) closeTitle();
      if (kind === 'title') {
        closePanels();
        if (!titlePanel) titlePreviewActive = true;
        showTitle();
      } else if (kind === 'log') {
        logSampleActive = true;
        if (logPanel) renderLogPanel(); else openLog();
      } else if (kind === 'settings') {
        if (!settingsPanel) openSettings();
      } else if (kind === 'choices') {
        closePanels();
        previewChoicesActive = true;
        renderChoices(engine.choices);
      } else {
        closePanels();
      }
    }

    controls.log = openLog;
    controls.hide = () => {
      if (titlePanel || modalOpen()) return;
      uiHiddenMode = !uiHiddenMode;
      stage.classList.toggle('is-ui-hidden', uiHiddenMode);
    };
    controls.auto = () => setAuto(!engine.auto);
    controls.skip = () => setSkip(!engine.skip);
    controls.settings = openSettings;

    // One capturing listener covers every game button (title, toolbar, choices, close buttons), including ones created later.
    shell.addEventListener('click', event => {
      const button = event.target && event.target.closest ? event.target.closest('button') : null;
      if (!button || button.disabled || !shell.contains(button)) return;
      const category = button.classList.contains('nv-title-button') ? 'title'
        : button.classList.contains('nv-choice-button') ? 'choice'
        : button.classList.contains('nv-modal-close') ? 'close'
        : button.classList.contains('nv-tool-button') ? 'toolbar' : '';
      if (category) playButtonSe(category);
    }, true);

    stage.addEventListener('click', event => {
      if (staffRollPanel) return;
      if (uiHiddenMode) {
        uiHiddenMode = false;
        stage.classList.remove('is-ui-hidden');
        return;
      }
      if (event.target.closest('button') || event.target.closest('.nv-modal-panel') || event.target.closest('.nv-player-toolbar') || titlePanel || introHold || transitionRunning) return;
      // Clicking the game screen while a panel is open only closes the panel; it never advances the story behind it.
      if (modalOpen()) { closePanels(); return; }
      // Clicking while skipping stops the skip instead of advancing.
      if (engine.skip) { setSkip(false); return; }
      if (engine.dialogue && !engine.busy) {
        clearAuto();
        if (!typingComplete) finishTyping();
        else engine.advance();
      }
    });

    const isEditableTarget = target => {
      if (!target || !(target instanceof Element)) return false;
      return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
    };

    const onKeyDown = event => {
      if (staffRollPanel) {
        if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') event.preventDefault();
        return;
      }
      if (event.key === 'Escape') {
        if (uiHiddenMode) {
          uiHiddenMode = false;
          stage.classList.remove('is-ui-hidden');
          return;
        }
        if (modalOpen()) closePanels();
        return;
      }
      if (!expConfig.expKeyboardEnabled) return;
      if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) return;
      const key = String(event.key || '').toLowerCase();
      if (uiHiddenMode) {
        if (key === 'h' || event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          uiHiddenMode = false;
          stage.classList.remove('is-ui-hidden');
        }
        return;
      }
      if (titlePanel || introHold) return;
      if (key === 'h' && !modalOpen()) {
        event.preventDefault();
        uiHiddenMode = true;
        stage.classList.add('is-ui-hidden');
      } else if (key === 'l') {
        event.preventDefault();
        controls.log();
      } else if (key === 'a' && !modalOpen()) {
        event.preventDefault();
        controls.auto();
      } else if (key === 's' && !modalOpen()) {
        event.preventDefault();
        controls.skip();
      } else if ((event.key === 'Enter' || event.key === ' ') && !modalOpen() && !engine.choices && engine.dialogue && !engine.busy) {
        event.preventDefault();
        if (engine.skip) { setSkip(false); return; }
        clearAuto();
        if (!typingComplete) finishTyping();
        else engine.advance();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    if (parsedErrors.length && !options.titleScreen) {
      errorBox.textContent = parsedErrors.map(error => `${error.line}行目：${error.message}`).join('\n');
      errorBox.classList.add('is-visible');
    }

    if (options.titleScreen) beginLaunchSequence();
    else if (options.autoStart) start();

    return {
      engine,
      parsed,
      start,
      stop() { clearAuto(); clearTyping(); engine.auto = false; engine.skip = false; syncToolbar(); },
      updateSettings(settings) { applyProjectSettings(settings || {}); },
      showPreviewPanel,
      showTitle,
      destroy() { destroyed = true; if (staffRollPanel) finishStaffRoll(); customStyleNode.textContent = ''; document.removeEventListener('keydown', onKeyDown); clearAuto(); clearTyping(); engine.auto = false; engine.skip = false; if (backgroundTimer) clearTimeout(backgroundTimer); if (transitionTimer) clearTimeout(transitionTimer); if (launchPanel) launchPanel.remove(); engine.stopAllAudio(); buttonSeWarm.clear(); preloadedAudio.clear(); launchObjectUrls.forEach(url => URL.revokeObjectURL(url)); launchObjectUrls.clear(); rootElement.innerHTML = ''; rootElement.classList.remove('nv-player-root'); }
    };
  }

  root.NovelGamePlayer = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
