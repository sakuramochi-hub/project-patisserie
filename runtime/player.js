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
    const dialogueBox = element('div', 'nv-dialogue-box');
    const nameplate = element('div', 'nv-nameplate');
    const dialogueText = element('div', 'nv-dialogue-text');
    const advanceHint = element('div', 'nv-advance-hint', '▼');
    const choicesLayer = element('div', 'nv-choices-layer');
    const errorBox = element('div', 'nv-runtime-error');
    const stageControls = element('div', 'nv-stage-controls');
    const toolbar = element('div', 'nv-player-toolbar');
    const status = element('div', 'nv-player-status');

    dialogueBox.append(nameplate, dialogueText, advanceHint);
    stage.append(bg, cg, sprites, overlay, flash, dialogueBox, choicesLayer, errorBox, stageControls);
    shell.append(stage, toolbar, status);
    rootElement.append(shell);

    const controls = {};
    const addButton = (label, key, className = '') => {
      const button = element('button', `nv-tool-button ${className}`, label);
      button.type = 'button';
      button.addEventListener('click', () => controls[key] && controls[key]());
      toolbar.append(button);
      return button;
    };
    const logButton = addButton('ログ', 'log');
    const autoButton = addButton('オート', 'auto');
    const skipButton = addButton('スキップ', 'skip');
    addButton('セーブ', 'save');
    addButton('ロード', 'load');
    addButton('設定', 'settings');

    const parsedErrors = parsed.errors;
    const engine = new Engine({
      commands: parsed.commands,
      labels: parsed.labels,
      assets: project.assets || [],
      config: project.settings || {},
      onUpdate: state => render(state),
      onTitle: () => showTitle()
    });

    let currentState = null;
    const spriteNodes = new Map();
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

    function render(state) {
      currentState = state;
      const nextBackgroundSrc = state.background && state.background.src ? state.background.src : '';
      if (nextBackgroundSrc !== renderedBackgroundSrc) {
        renderedBackgroundSrc = nextBackgroundSrc;
        if (backgroundTimer) clearTimeout(backgroundTimer);
        const fade = Number(state.background?.fade || 0);
        if (fade > 0) {
          bg.style.transition = `opacity ${Math.max(0.05, fade / 2)}s ease`;
          bg.style.opacity = '0';
          backgroundTimer = setTimeout(() => {
            bg.style.backgroundImage = nextBackgroundSrc ? `url("${nextBackgroundSrc}")` : '';
            requestAnimationFrame(() => { bg.style.opacity = '1'; });
          }, fade * 500);
        } else {
          bg.style.transition = 'none';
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

      if (state.dialogue) {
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

      choicesLayer.innerHTML = '';
      if (state.choices) {
        const choicesBox = element('div', 'nv-choices-box');
        state.choices.forEach((choice, index) => {
          const button = element('button', 'nv-choice-button', choice.text);
          button.type = 'button';
          button.addEventListener('click', () => engine.choose(index));
          choicesBox.append(button);
        });
        choicesLayer.append(choicesBox);
      }

      if (state.error) {
        errorBox.textContent = state.error;
        errorBox.classList.add('is-visible');
      } else {
        errorBox.classList.remove('is-visible');
      }

      autoButton.classList.toggle('is-active', engine.auto);
      skipButton.classList.toggle('is-active', engine.skip);
      status.textContent = state.ended ? 'シナリオ終了' : `変数 ${Object.keys(state.variables).length} 件`;
      if (engine.auto && state.dialogue && typingComplete && !state.choices && !state.error) scheduleAuto();
      else clearAuto();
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
      const speed = Math.max(0, Number((project.settings || {}).textSpeed ?? 25));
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
      const delay = Math.max(700, Number((project.settings || {}).autoDelay || 1800));
      autoTimer = setTimeout(() => engine.advance(), delay);
    }

    async function start() {
      if (parsedErrors.length) {
        errorBox.textContent = parsedErrors.map(error => `${error.line}行目：${error.message}`).join('\n');
        errorBox.classList.add('is-visible');
        return;
      }
      closeTitle();
      await engine.start();
    }

    function showTitle() {
      clearAuto();
      closePanel(logPanel); logPanel = null;
      closePanel(settingsPanel); settingsPanel = null;
      if (titlePanel) return;
      titlePanel = element('div', 'nv-title-screen');
      const titleBackground = (project.assets || []).find(asset => asset.type === 'title' && asset.name === project.settings?.titleBackground);
      if (titleBackground) {
        titlePanel.style.backgroundImage = `linear-gradient(135deg, rgba(10,14,26,.48), rgba(10,14,26,.78)), url("${titleBackground.src || titleBackground.dataUrl || ''}")`;
        titlePanel.style.backgroundPosition = 'center';
        titlePanel.style.backgroundSize = 'cover';
      }
      const title = element('div', 'nv-title-text', project.settings?.title || project.name || 'Novel Game');
      const startButton = element('button', 'nv-title-button', 'はじめから');
      startButton.addEventListener('click', () => start());
      titlePanel.append(title, startButton);
      stage.append(titlePanel);
    }

    function closeTitle() {
      if (titlePanel) titlePanel.remove();
      titlePanel = null;
    }

    function closePanel(panel) {
      if (panel) panel.remove();
    }

    function openLog() {
      if (logPanel) { closePanel(logPanel); logPanel = null; return; }
      closePanel(settingsPanel); settingsPanel = null;
      logPanel = element('div', 'nv-modal-panel');
      const head = element('div', 'nv-modal-head', 'バックログ');
      const close = element('button', 'nv-modal-close', '閉じる');
      close.addEventListener('click', () => { closePanel(logPanel); logPanel = null; });
      head.append(close);
      const body = element('div', 'nv-log-body');
      (engine.log || []).forEach(entry => {
        const row = element('div', 'nv-log-entry');
        if (entry.speaker) row.append(element('strong', '', entry.speaker));
        row.append(element('div', '', entry.text));
        body.append(row);
      });
      logPanel.append(head, body);
      stage.append(logPanel);
      body.scrollTop = body.scrollHeight;
    }

    function openSettings() {
      if (settingsPanel) { closePanel(settingsPanel); settingsPanel = null; return; }
      closePanel(logPanel); logPanel = null;
      settingsPanel = element('div', 'nv-modal-panel nv-settings-panel');
      const head = element('div', 'nv-modal-head', '設定');
      const close = element('button', 'nv-modal-close', '閉じる');
      close.addEventListener('click', () => { closePanel(settingsPanel); settingsPanel = null; });
      head.append(close);
      const body = element('div', 'nv-settings-body');
      addRange(body, 'BGM音量', engine.config.bgmVolume * 100, value => {
        engine.config.bgmVolume = value / 100;
        if (engine.bgmAudio) engine.bgmAudio.volume = value / 100;
      });
      addRange(body, 'SE音量', engine.config.seVolume * 100, value => { engine.config.seVolume = value / 100; });
      settingsPanel.append(head, body);
      stage.append(settingsPanel);
    }

    function addRange(parent, label, initial, onChange) {
      const wrap = element('label', 'nv-range-row');
      const title = element('span', '', label);
      const input = element('input');
      input.type = 'range'; input.min = '0'; input.max = '100'; input.value = String(initial);
      input.addEventListener('input', () => onChange(Number(input.value)));
      wrap.append(title, input);
      parent.append(wrap);
    }

    function saveGame() {
      const slot = window.prompt('セーブスロット番号を入力してください（1～10）', '1');
      if (!slot) return;
      const number = Number(slot);
      if (!Number.isInteger(number) || number < 1 || number > 10) { window.alert('1～10の番号を指定してください。'); return; }
      const snapshot = engine.snapshot();
      const data = { pc: engine.pc, variables: engine.variables, background: engine.background, cg: engine.cg, sprites: engine.sprites, dialogue: engine.dialogue, choices: engine.choices, overlay: engine.overlay, log: engine.log };
      try {
        localStorage.setItem(saveKey(number), JSON.stringify(data));
        window.alert(`スロット${number}に保存しました。`);
      } catch (error) { window.alert(`保存できませんでした：${error.message}`); }
    }

    function loadGame() {
      const slot = window.prompt('ロードするスロット番号を入力してください（1～10）', '1');
      if (!slot) return;
      const number = Number(slot);
      if (!Number.isInteger(number) || number < 1 || number > 10) { window.alert('1～10の番号を指定してください。'); return; }
      try {
        const raw = localStorage.getItem(saveKey(number));
        if (!raw) { window.alert('セーブデータがありません。'); return; }
        const data = JSON.parse(raw);
        Object.assign(engine, data);
        engine.ended = false;
        engine.paused = Boolean(engine.dialogue || engine.choices);
        engine.emit();
      } catch (error) { window.alert(`ロードできませんでした：${error.message}`); }
    }

    function saveKey(slot) {
      const key = (project.id || project.name || 'novel-game').replace(/[^a-zA-Z0-9_-]/g, '_');
      return `novel-engine:${key}:slot:${slot}`;
    }

    controls.log = openLog;
    controls.auto = () => { engine.auto = !engine.auto; engine.skip = false; if (engine.auto && engine.dialogue) scheduleAuto(); else clearAuto(); render(engine.snapshot()); };
    controls.skip = () => { engine.skip = !engine.skip; engine.auto = false; clearAuto(); render(engine.snapshot()); if (engine.skip) skipForward(); };
    controls.save = saveGame;
    controls.load = loadGame;
    controls.settings = openSettings;

    async function skipForward() {
      if (!engine.skip || engine.busy || engine.ended || engine.choices) return;
      if (engine.dialogue) {
        if (!typingComplete) finishTyping();
        await engine.advance();
      }
      if (engine.skip && !engine.ended && !engine.choices) setTimeout(skipForward, 35);
    }

    stage.addEventListener('click', event => {
      if (event.target.closest('button') || event.target.closest('.nv-modal-panel') || titlePanel) return;
      if (engine.dialogue && !engine.busy) {
        clearAuto();
        if (!typingComplete) finishTyping();
        else engine.advance();
      }
    });

    if (parsedErrors.length && !options.titleScreen) {
      errorBox.textContent = parsedErrors.map(error => `${error.line}行目：${error.message}`).join('\n');
      errorBox.classList.add('is-visible');
    }

    if (options.titleScreen) showTitle();
    else if (options.autoStart) start();

    return {
      engine,
      parsed,
      start,
      stop() { clearAuto(); clearTyping(); engine.auto = false; engine.skip = false; },
      destroy() { clearAuto(); clearTyping(); if (backgroundTimer) clearTimeout(backgroundTimer); rootElement.innerHTML = ''; rootElement.classList.remove('nv-player-root'); }
    };
  }

  root.NovelGamePlayer = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
