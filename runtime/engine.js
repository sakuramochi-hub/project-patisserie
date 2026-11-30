(function (root) {
  'use strict';

  const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
  const MAX_LOG_ENTRIES = 1000;
  const asNumber = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clampPercent = (value, fallback, min, max) => Math.min(max, Math.max(min, asNumber(value, fallback)));
  const spriteAssetAdjustments = asset => ({
    sizePercent: clampPercent(asset?.sizePercent, 100, 10, 300),
    offsetXPercent: clampPercent(asset?.offsetXPercent, 0, -50, 50),
    offsetYPercent: clampPercent(asset?.offsetYPercent, 0, -50, 50)
  });

  function valueOf(raw, variables) {
    const value = String(raw ?? '').trim();
    if (/^[-+]?\d+(\.\d+)?$/.test(value)) return Number(value);
    if (value === 'true' || value === '真') return true;
    if (value === 'false' || value === '偽') return false;
    if (Object.prototype.hasOwnProperty.call(variables, value)) return variables[value];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) return value.slice(1, -1);
    return value;
  }

  function evaluateExpression(expression, variables) {
    const source = String(expression || '').trim();
    const parts = source.match(/^(.+?)\s*(>=|<=|==|!=|>|<)\s*(.+)$/);
    if (!parts) {
      const single = valueOf(source, variables);
      return Boolean(single);
    }
    const left = valueOf(parts[1], variables);
    const right = valueOf(parts[3], variables);
    switch (parts[2]) {
      case '==': return left == right; // intentional loose comparison for script values
      case '!=': return left != right;
      case '>': return Number(left) > Number(right);
      case '>=': return Number(left) >= Number(right);
      case '<': return Number(left) < Number(right);
      case '<=': return Number(left) <= Number(right);
      default: return false;
    }
  }

  class GameEngine {
    constructor(options) {
      this.commands = options.commands || [];
      this.labels = options.labels || {};
      this.assets = options.assets || [];
      this.onUpdate = options.onUpdate || function () {};
      this.onTitle = options.onTitle || function () {};
      this.onStaffRoll = options.onStaffRoll || function () {};
      this.pc = 0;
      this.variables = {};
      this.background = null;
      this.cg = null;
      this.sprites = [];
      this.dialogue = null;
      this.choices = null;
      this.overlay = { black: 0, flash: 0, shake: false, duration: 0, blur: 0, blurDuration: 0 };
      this.bgm = null;
      this.bgmAudio = null;
      // Tracks that were detached from the BGM slot and are fading out in the background.
      this.fadingAudio = new Set();
      this.fadeTokens = new WeakMap();
      this.seAudio = [];
      this.preloadedAudio = new Map();
      this.audioContext = null;
      this.audioMuted = Boolean(options.muted);
      this.log = [];
      this.paused = false;
      this.ended = false;
      this.busy = false;
      this.error = null;
      this.auto = false;
      this.skip = false;
      const config = options.config || {};
      this.config = {
        textSpeed: asNumber(config.textSpeed, 25),
        bgmVolume: Math.max(0, Math.min(100, asNumber(config.bgmVolume, 70))) / 100,
        seVolume: Math.max(0, Math.min(100, asNumber(config.seVolume, 80))) / 100,
        autoDelay: asNumber(config.autoDelay, 1800)
      };
    }

    emit() {
      this.onUpdate(this.snapshot());
    }

    // Effect waits (fades, blackouts, explicit waits) are skipped while skip mode is on,
    // so fast-forwarding is not held up by timed effects.
    wait(ms) {
      return this.skip ? Promise.resolve() : sleep(ms);
    }

    snapshot() {
      return {
        pc: this.pc,
        variables: Object.assign({}, this.variables),
        background: this.background,
        cg: this.cg,
        sprites: this.sprites.map(sprite => Object.assign({}, sprite)),
        dialogue: this.dialogue ? Object.assign({}, this.dialogue) : null,
        choices: this.choices ? this.choices.map(choice => Object.assign({}, choice)) : null,
        overlay: Object.assign({}, this.overlay),
        ended: this.ended,
        paused: this.paused,
        error: this.error,
        log: this.log.slice()
      };
    }

    findAsset(type, name, expression) {
      const items = this.assets.filter(asset => asset.type === type);
      if (type === 'character') {
        return items.find(asset => asset.character === name && asset.expression === (expression || '通常'))
          || items.find(asset => asset.character === name && (!expression || asset.expression === expression))
          || items.find(asset => asset.character === name);
      }
      return items.find(asset => asset.name === name);
    }

    assetSource(asset) {
      return asset ? (asset.src || asset.dataUrl || '') : '';
    }

    async start(startCommandIndex = 0, initialVariables = {}) {
      // The previous BGM fades out in the background; the game must not wait for it.
      this.stopBgm(0.12, false);
      const requestedIndex = Number(startCommandIndex);
      this.pc = Number.isInteger(requestedIndex)
        ? Math.max(0, Math.min(this.commands.length, requestedIndex))
        : 0;
      this.variables = initialVariables && typeof initialVariables === 'object' && !Array.isArray(initialVariables)
        ? Object.assign({}, initialVariables)
        : {};
      this.background = null;
      this.cg = null;
      this.sprites = [];
      this.overlay = { black: 0, flash: 0, shake: false, duration: 0, blur: 0, blurDuration: 0 };
      this.ended = false;
      this.error = null;
      this.paused = false;
      this.dialogue = null;
      this.choices = null;
      this.log = [];
      this.emit();
      await this.runUntilPause();
    }

    async advance() {
      if (this.busy || this.ended || this.choices) return;
      if (this.dialogue) this.dialogue = null;
      this.paused = false;
      await this.runUntilPause();
    }

    async choose(index) {
      if (!this.choices || !this.choices[index]) return;
      const choice = this.choices[index];
      this.choices = null;
      this.pc = Number(this.labels[choice.target]);
      this.paused = false;
      this.emit();
      await this.runUntilPause();
    }

    async runUntilPause() {
      if (this.busy || this.ended) return;
      this.busy = true;
      try {
        let steps = 0;
        while (this.pc < this.commands.length && !this.ended && !this.paused) {
          if (++steps > 10000) throw new Error('1回の実行で処理できる命令数を超えました。無限ループの可能性があります。');
          const command = this.commands[this.pc];
          this.pc += 1;
          await this.execute(command);
          this.emit();
          if (this.dialogue || this.choices || this.ended) this.paused = true;
        }
        if (this.pc >= this.commands.length && !this.dialogue && !this.choices) this.ended = true;
      } catch (error) {
        this.error = error && error.message ? error.message : String(error);
        this.paused = true;
      } finally {
        this.busy = false;
        this.emit();
      }
    }

    async execute(command) {
      const args = command.args || [];
      const options = command.options || {};
      const get = (type, name, expression) => {
        const asset = this.findAsset(type, name, expression);
        if (!asset) throw new Error(`素材「${name}」が見つかりません（${command.line}行目）。`);
        return asset;
      };

      switch (command.type) {
        case 'dialogue':
        case 'narration': {
          const speaker = command.type === 'dialogue' ? command.speaker : '';
          const text = this.expandText(command.text || '');
          this.dialogue = { speaker, text, line: command.line };
          this.log.push({ speaker, text });
          if (this.log.length > MAX_LOG_ENTRIES) this.log.splice(0, this.log.length - MAX_LOG_ENTRIES);
          return;
        }
        case '背景表示': {
          const asset = get('background', args[0]);
          this.background = { src: this.assetSource(asset), name: asset.name, fade: asNumber(options['フェード'] ?? options['時間'], 0) };
          this.emit();
          if (this.background.fade > 0) await this.wait(this.background.fade * 1000);
          return;
        }
        case '立ち絵表示': {
          const character = args[0];
          const expression = options['表情'] || '通常';
          const asset = get('character', character, expression);
          const existing = this.sprites.find(sprite => sprite.character === character);
          const sprite = {
            character, expression: asset.expression || expression, position: options['位置'] || '中央',
            src: this.assetSource(asset), opacity: 1, transitionDuration: asNumber(options['時間'], 0.35),
            ...spriteAssetAdjustments(asset)
          };
          if (existing) Object.assign(existing, sprite);
          else this.sprites.push(sprite);
          return;
        }
        case '立ち絵非表示': {
          const character = args[0];
          const sprite = this.sprites.find(item => item.character === character);
          if (sprite && (options['演出'] === 'フェード' || asNumber(options['時間'], 0) > 0)) {
            sprite.opacity = 0;
            this.emit();
            await this.wait(asNumber(options['時間'], 0.3) * 1000);
          }
          this.sprites = this.sprites.filter(item => item.character !== character);
          return;
        }
        case '立ち絵全消去':
          this.sprites = [];
          return;
        case '立ち絵表情変更': {
          const character = args[0];
          const expression = args[1] || '通常';
          const sprite = this.sprites.find(item => item.character === character);
          if (!sprite) throw new Error(`立ち絵「${character}」は表示されていません（${command.line}行目）。`);
          const asset = get('character', character, expression);
          sprite.expression = expression;
          sprite.src = this.assetSource(asset);
          Object.assign(sprite, spriteAssetAdjustments(asset));
          return;
        }
        case '立ち絵位置変更': {
          const sprite = this.sprites.find(item => item.character === args[0]);
          if (!sprite) throw new Error(`立ち絵「${args[0]}」は表示されていません（${command.line}行目）。`);
          sprite.position = args[1] || '中央';
          sprite.transitionDuration = asNumber(options['時間'], 0.35);
          this.emit();
          if (options['時間']) await this.wait(asNumber(options['時間'], 0) * 1000);
          return;
        }
        case 'イベントCG表示': {
          const asset = get('cg', args[0]);
          this.cg = { src: this.assetSource(asset), name: asset.name };
          return;
        }
        case 'イベントCG消去':
          this.cg = null;
          return;
        case 'BGM再生': {
          const asset = get('bgm', args[0]);
          const volume = Math.max(0, Math.min(100, asNumber(options['音量'], this.config.bgmVolume * 100))) / 100;
          const fade = asNumber(options['フェード'], 0);
          // The fade runs in the background so the next line is not held up. 完了待ち=あり waits for it.
          await this.playBgm(this.assetSource(asset), volume, fade, this.wantsFadeWait(options));
          return;
        }
        case 'BGM停止':
          await this.stopBgm(asNumber(options['フェード'], 0), this.wantsFadeWait(options));
          return;
        case 'SE再生': {
          const asset = get('se', args[0]);
          const volume = Math.max(0, Math.min(100, asNumber(options['音量'], this.config.seVolume * 100))) / 100;
          this.playSe(this.assetSource(asset), volume);
          return;
        }
        case '画面暗転': {
          const duration = asNumber(options['時間'] ?? args[0], 0.5);
          this.overlay.black = 1;
          this.overlay.duration = duration;
          this.emit();
          await this.wait(duration * 1000);
          return;
        }
        case '画面明転': {
          const duration = asNumber(options['時間'] ?? args[0], 0.5);
          this.overlay.black = 0;
          this.overlay.duration = duration;
          this.emit();
          await this.wait(duration * 1000);
          return;
        }
        case '画面揺れ': {
          const duration = asNumber(options['時間'], 0.4);
          this.overlay.shake = true;
          this.overlay.duration = duration;
          this.emit();
          await this.wait(duration * 1000);
          this.overlay.shake = false;
          return;
        }
        case '画面フラッシュ': {
          const duration = asNumber(options['時間'], 0.2);
          this.overlay.flash = 1;
          this.overlay.duration = duration;
          this.emit();
          await this.wait(duration * 1000);
          this.overlay.flash = 0;
          return;
        }
        case '画面ぼかし': {
          // Strength is measured in 0–20 steps; the player scales it to the 16:9 stage width.
          const rawStrength = options['強度'] ?? args[0] ?? 0;
          const strength = clampPercent(rawStrength, 0, 0, 20);
          const duration = clampPercent(options['時間'], 0.5, 0, 30);
          this.overlay.blur = strength;
          this.overlay.blurDuration = duration;
          this.emit();
          if (duration > 0) await this.wait(duration * 1000);
          return;
        }
        case '待機':
          await this.wait(asNumber(args[0], 0) * 1000);
          return;
        case 'ラベル':
          return;
        case 'ジャンプ': {
          const target = args[0];
          if (!(target in this.labels)) throw new Error(`ラベル「${target}」が見つかりません。`);
          this.pc = Number(this.labels[target]);
          return;
        }
        case 'choices':
          this.choices = command.choices || [];
          return;
        case '変数設定':
          this.variables[args[0]] = valueOf(args[1], this.variables);
          return;
        case '変数加算':
          this.variables[args[0]] = asNumber(this.variables[args[0]], 0) + asNumber(valueOf(args[1], this.variables), 0);
          return;
        case '変数減算':
          this.variables[args[0]] = asNumber(this.variables[args[0]], 0) - asNumber(valueOf(args[1], this.variables), 0);
          return;
        case 'もし':
          if (!evaluateExpression(command.expression, this.variables)) {
            this.pc = command.elseIndex !== undefined ? command.elseIndex + 1 : command.endIndex + 1;
          }
          return;
        case 'それ以外':
          this.pc = command.endIndex + 1;
          return;
        case 'ここまで':
          return;
        case 'スタッフロール':
          await this.onStaffRoll();
          return;
        case 'タイトルへ戻る':
          this.onTitle();
          this.ended = true;
          return;
        case 'ゲーム終了':
          this.ended = true;
          return;
        default:
          throw new Error(`未対応の命令「${command.type}」です。`);
      }
    }

    expandText(text) {
      return String(text).replace(/\{([^{}]+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(this.variables, name.trim()) ? String(this.variables[name.trim()]) : match);
    }

    wantsFadeWait(options) {
      const value = String((options && options['完了待ち']) ?? '').trim();
      return ['あり', 'する', 'はい', 'true', 'yes', 'on', '1'].includes(value.toLowerCase());
    }

    setPreloadedAudio(audioCache) {
      this.preloadedAudio = audioCache instanceof Map ? audioCache : new Map();
    }

    createAudio(src) {
      const master = this.preloadedAudio.get(src);
      if (master && typeof master.cloneNode === 'function') {
        const audio = master.cloneNode(true);
        audio.preload = 'auto';
        try { audio.currentTime = 0; } catch (_) { /* metadata may not be ready yet */ }
        return audio;
      }
      return new Audio(src);
    }

    // Called directly from the launch gate's click handler to unlock browser audio playback.
    unlockAudio() {
      const AudioContextClass = typeof window !== 'undefined'
        ? (window.AudioContext || window.webkitAudioContext)
        : null;
      if (!AudioContextClass) return;
      try {
        if (!this.audioContext) this.audioContext = new AudioContextClass();
        if (this.audioContext.state === 'suspended') this.audioContext.resume().catch(() => {});
        const buffer = this.audioContext.createBuffer(1, 1, this.audioContext.sampleRate);
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioContext.destination);
        source.start(0);
      } catch (_) { /* Audio remains available through the media-element path. */ }
    }

    setAudioMuted(muted) {
      this.audioMuted = Boolean(muted);
      if (this.bgmAudio) this.bgmAudio.muted = this.audioMuted;
      this.fadingAudio.forEach(audio => { audio.muted = this.audioMuted; });
      this.seAudio.forEach(audio => { audio.muted = this.audioMuted; });
      return this.audioMuted;
    }

    // Starts a BGM track. Neither the file loading nor the fade-in holds the script back, and the track that was
    // playing before fades out at the same time, unless `wait` is true (the command option 完了待ち=あり).
    async playBgm(src, volume, fadeSeconds, wait = false) {
      if (typeof Audio === 'undefined') return;
      if (this.bgmAudio && this.bgm === src) {
        this.fadeTokens.set(this.bgmAudio, (this.fadeTokens.get(this.bgmAudio) || 0) + 1);
        this.bgmAudio.volume = volume;
        return;
      }
      const fade = Math.max(0, Number(fadeSeconds) || 0);
      this.stopBgm(fade, false);
      const audio = this.createAudio(src);
      audio.loop = true;
      audio.volume = fade > 0 ? 0 : volume;
      audio.muted = this.audioMuted;
      this.bgmAudio = audio;
      this.bgm = src;
      let started;
      try { started = Promise.resolve(audio.play()).catch(() => { /* Playback starts after the user's first interaction. */ }); } catch (_) { started = Promise.resolve(); }
      // The fade begins once playback has actually started, so decoding a large file does not eat into it.
      const fadeIn = fade > 0 ? started.then(() => this.fadeAudio(audio, volume, fade)) : started;
      if (wait && !this.skip) await fadeIn;
    }

    // Detaches the current BGM at once and fades it out in the background. With `wait` the returned promise
    // resolves when the fade has finished. Pausing never rewinds the track: seeking a compressed file on the
    // main thread caused a visible hitch right when the next message window appeared.
    stopBgm(fadeSeconds, wait = true) {
      const audio = this.bgmAudio;
      if (!audio) return Promise.resolve();
      this.bgmAudio = null;
      this.bgm = null;
      const done = this.releaseAudio(audio, Number(fadeSeconds) || 0);
      return wait && !this.skip ? done : Promise.resolve();
    }

    async releaseAudio(audio, fadeSeconds) {
      this.fadingAudio.add(audio);
      try {
        if (fadeSeconds > 0) await this.fadeAudio(audio, 0, fadeSeconds);
      } finally {
        try { audio.pause(); } catch (_) { /* ignore */ }
        this.fadingAudio.delete(audio);
      }
    }

    // Stops every sound immediately (used when the player is torn down).
    stopAllAudio() {
      const current = this.bgmAudio;
      this.bgmAudio = null;
      this.bgm = null;
      [current, ...this.fadingAudio].forEach(audio => {
        if (!audio) return;
        this.fadeTokens.set(audio, (this.fadeTokens.get(audio) || 0) + 1);
        try { audio.pause(); } catch (_) { /* ignore */ }
      });
      this.fadingAudio.clear();
      this.seAudio.forEach(audio => { try { audio.pause(); audio.currentTime = 0; } catch (_) { /* ignore */ } });
      this.seAudio = [];
      if (this.audioContext && this.audioContext.state !== 'closed') {
        this.audioContext.close().catch(() => {});
        this.audioContext = null;
      }
    }

    // Linear volume ramp. A newer fade on the same element cancels the older one so two ramps never fight.
    fadeAudio(audio, target, seconds) {
      return new Promise(resolve => {
        const token = (this.fadeTokens.get(audio) || 0) + 1;
        this.fadeTokens.set(audio, token);
        const start = audio.volume;
        const duration = Math.max(50, seconds * 1000);
        const began = Date.now();
        const tick = () => {
          if (this.fadeTokens.get(audio) !== token) { resolve(); return; }
          const progress = Math.min(1, (Date.now() - began) / duration);
          audio.volume = Math.max(0, Math.min(1, start + (target - start) * progress));
          if (progress < 1) setTimeout(tick, 30);
          else resolve();
        };
        tick();
      });
    }

    playSe(src, volume) {
      if (typeof Audio === 'undefined') return;
      const audio = this.createAudio(src);
      audio.volume = volume;
      audio.muted = this.audioMuted;
      this.seAudio.push(audio);
      audio.addEventListener('ended', () => {
        this.seAudio = this.seAudio.filter(item => item !== audio);
      }, { once: true });
      audio.play().catch(() => {});
    }
  }

  root.NovelCore = root.NovelCore || {};
  root.NovelCore.GameEngine = { GameEngine, evaluateExpression };
})(typeof window !== 'undefined' ? window : globalThis);
