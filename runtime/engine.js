(function (root) {
  'use strict';

  const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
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
      this.pc = 0;
      this.variables = {};
      this.background = null;
      this.cg = null;
      this.sprites = [];
      this.dialogue = null;
      this.choices = null;
      this.overlay = { black: 0, flash: 0, shake: false, duration: 0 };
      this.bgm = null;
      this.bgmAudio = null;
      this.seAudio = [];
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

    async start() {
      await this.stopBgm(0.12);
      this.pc = 0;
      this.variables = {};
      this.background = null;
      this.cg = null;
      this.sprites = [];
      this.overlay = { black: 0, flash: 0, shake: false, duration: 0 };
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
          return;
        }
        case '背景表示': {
          const asset = get('background', args[0]);
          this.background = { src: this.assetSource(asset), name: asset.name, fade: asNumber(options['フェード'] ?? options['時間'], 0) };
          this.emit();
          if (this.background.fade > 0) await sleep(this.background.fade * 1000);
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
            await sleep(asNumber(options['時間'], 0.3) * 1000);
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
          if (options['時間']) await sleep(asNumber(options['時間'], 0) * 1000);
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
          await this.playBgm(this.assetSource(asset), volume, fade);
          return;
        }
        case 'BGM停止':
          await this.stopBgm(asNumber(options['フェード'], 0));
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
          await sleep(duration * 1000);
          return;
        }
        case '画面明転': {
          const duration = asNumber(options['時間'] ?? args[0], 0.5);
          this.overlay.black = 0;
          this.overlay.duration = duration;
          this.emit();
          await sleep(duration * 1000);
          return;
        }
        case '画面揺れ': {
          const duration = asNumber(options['時間'], 0.4);
          this.overlay.shake = true;
          this.overlay.duration = duration;
          this.emit();
          await sleep(duration * 1000);
          this.overlay.shake = false;
          return;
        }
        case '画面フラッシュ': {
          const duration = asNumber(options['時間'], 0.2);
          this.overlay.flash = 1;
          this.overlay.duration = duration;
          this.emit();
          await sleep(duration * 1000);
          this.overlay.flash = 0;
          return;
        }
        case '待機':
          await sleep(asNumber(args[0], 0) * 1000);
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

    async playBgm(src, volume, fadeSeconds) {
      if (typeof Audio === 'undefined') return;
      if (this.bgmAudio && this.bgm === src) {
        this.bgmAudio.volume = volume;
        return;
      }
      await this.stopBgm(fadeSeconds);
      const audio = new Audio(src);
      audio.loop = true;
      audio.volume = fadeSeconds > 0 ? 0 : volume;
      this.bgmAudio = audio;
      this.bgm = src;
      try { await audio.play(); } catch (_) { /* Playback starts after the user's first interaction. */ }
      if (fadeSeconds > 0) await this.fadeAudio(audio, volume, fadeSeconds);
    }

    async stopBgm(fadeSeconds) {
      const audio = this.bgmAudio;
      if (!audio) return;
      if (fadeSeconds > 0) await this.fadeAudio(audio, 0, fadeSeconds);
      audio.pause();
      audio.currentTime = 0;
      this.bgmAudio = null;
      this.bgm = null;
    }

    fadeAudio(audio, target, seconds) {
      return new Promise(resolve => {
        const start = audio.volume;
        const duration = Math.max(0.05, seconds * 1000);
        const started = Date.now();
        const tick = () => {
          const progress = Math.min(1, (Date.now() - started) / duration);
          audio.volume = Math.max(0, Math.min(1, start + (target - start) * progress));
          if (progress < 1) setTimeout(tick, 30);
          else resolve();
        };
        tick();
      });
    }

    playSe(src, volume) {
      if (typeof Audio === 'undefined') return;
      const audio = new Audio(src);
      audio.volume = volume;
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
