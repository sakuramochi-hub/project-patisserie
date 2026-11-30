(function (root) {
  'use strict';

  const COMMANDS = new Set([
    '背景表示', '立ち絵表示', '立ち絵非表示', '立ち絵全消去',
    '立ち絵表情変更', '立ち絵位置変更', 'イベントCG表示', 'イベントCG消去',
    '台詞', '地の文', 'BGM再生', 'BGM停止', 'SE再生',
    '画面暗転', '画面明転', '画面揺れ', '画面フラッシュ', '画面ぼかし', '待機',
    'ラベル', 'ジャンプ', '選択肢', '選択肢開始', '変数設定', '変数加算',
    '変数減算', 'もし', 'それ以外', 'ここまで', 'スタッフロール', 'タイトルへ戻る', 'ゲーム終了'
  ]);

  const ALIASES = new Map([
    ['選択肢開始', '選択肢']
  ]);

  function splitHead(line) {
    const index = line.indexOf('：');
    if (index < 0) return [line.trim(), ''];
    return [line.slice(0, index).trim(), line.slice(index + 1)];
  }

  function splitArgs(raw) {
    return raw === '' ? [] : raw.split('：').map(value => value.trim());
  }

  function parseOptionsAndArgs(values) {
    const args = [];
    const options = {};
    for (const value of values) {
      const match = value.match(/^([^=]+)=(.*)$/);
      if (match) options[match[1].trim()] = match[2].trim();
      else args.push(value);
    }
    return { args, options };
  }

  function removeBlockIndent(lines, indent) {
    if (!indent) return lines;
    return lines.map(line => line.replace(new RegExp(`^[ \\t]{0,${indent}}`), ''));
  }

  function parse(source) {
    const lines = String(source || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const commands = [];
    const errors = [];
    const warnings = [];
    const sections = [];
    let i = 0;

    const addError = (line, message) => errors.push({ line, message });

    while (i < lines.length) {
      const raw = lines[i];
      const trimmed = raw.trim();
      const lineNumber = i + 1;
      const blockIndent = (raw.match(/^[ \t]*/) || [''])[0].length;

      if (!trimmed || trimmed.startsWith('#')) {
        i += 1;
        continue;
      }

      const [headRaw, remainder] = splitHead(trimmed);
      const head = ALIASES.get(headRaw) || headRaw;

      if (head === '台詞' || head === '地の文') {
        if (head === '台詞') {
          const speakerAndText = splitArgs(remainder);
          if (speakerAndText.length === 0 || !speakerAndText[0]) {
            addError(lineNumber, '台詞にはキャラクター名が必要です。');
            i += 1;
            continue;
          }
          const speaker = speakerAndText[0];
          const inlineText = remainder.indexOf('：') >= 0 ? remainder.slice(remainder.indexOf('：') + 1) : '';
          if (inlineText !== '') {
            commands.push({ type: 'dialogue', speaker, text: inlineText, line: lineNumber });
            i += 1;
            continue;
          }
          const textLines = [];
          i += 1;
          while (i < lines.length && lines[i].trim() !== '') {
            textLines.push(lines[i]);
            i += 1;
          }
          commands.push({ type: 'dialogue', speaker, text: removeBlockIndent(textLines, blockIndent).join('\n'), line: lineNumber });
          continue;
        }

        const inlineText = remainder || '';
        if (inlineText !== '') {
          commands.push({ type: 'narration', text: inlineText, line: lineNumber });
          i += 1;
          continue;
        }
        const textLines = [];
        i += 1;
        while (i < lines.length && lines[i].trim() !== '') {
          textLines.push(lines[i]);
          i += 1;
        }
        commands.push({ type: 'narration', text: removeBlockIndent(textLines, blockIndent).join('\n'), line: lineNumber });
        continue;
      }

      if (head === '選択肢') {
        const choices = [];
        i += 1;
        while (i < lines.length && lines[i].trim() !== '') {
          const choiceLine = lines[i].trim();
          if (choiceLine === '選択肢終了') {
            i += 1;
            break;
          }
          const separator = choiceLine.lastIndexOf('：');
          if (separator < 1 || separator === choiceLine.length - 1) {
            addError(i + 1, '選択肢は「表示文：移動先」の形式で記述してください。');
          } else {
            choices.push({ text: choiceLine.slice(0, separator).trim(), target: choiceLine.slice(separator + 1).trim(), line: i + 1 });
          }
          i += 1;
        }
        if (choices.length === 0) addError(lineNumber, '選択肢が1つもありません。');
        commands.push({ type: 'choices', choices, line: lineNumber });
        continue;
      }

      if (head === '選択肢終了') {
        warnings.push({ line: lineNumber, message: '対応する選択肢ブロックがありません。' });
        i += 1;
        continue;
      }

      if (headRaw === 'セクション') {
        const name = remainder.trim();
        if (!name) addError(lineNumber, 'セクション名が指定されていません。');
        sections.push({ name, line: lineNumber, lineIndex: i });
        i += 1;
        continue;
      }

      const values = splitArgs(remainder);
      const parsed = parseOptionsAndArgs(values);
      if (!COMMANDS.has(headRaw)) {
        addError(lineNumber, `不明な命令「${headRaw}」です。`);
        i += 1;
        continue;
      }

      const command = { type: head, args: parsed.args, options: parsed.options, line: lineNumber };
      if (head === 'もし') command.expression = remainder.trim();
      commands.push(command);
      i += 1;
    }

    const labels = new Map();
    const conditionalStack = [];
    commands.forEach((command, index) => {
      if (command.type === 'ラベル') {
        const name = command.args[0];
        if (!name) addError(command.line, 'ラベル名が指定されていません。');
        else if (labels.has(name)) addError(command.line, `ラベル「${name}」が重複しています。`);
        else labels.set(name, index);
      }
      if (command.type === 'もし') conditionalStack.push({ index, elseIndex: null });
      if (command.type === 'それ以外') {
        if (!conditionalStack.length) addError(command.line, '対応する「もし」がありません。');
        else {
          const top = conditionalStack[conditionalStack.length - 1];
          if (top.elseIndex !== null) addError(command.line, '同じ条件分岐に「それ以外」が複数あります。');
          else {
            top.elseIndex = index;
            commands[top.index].elseIndex = index;
            command.ifIndex = top.index;
          }
        }
      }
      if (command.type === 'ここまで') {
        if (!conditionalStack.length) addError(command.line, '対応する「もし」がありません。');
        else {
          const top = conditionalStack.pop();
          commands[top.index].endIndex = index;
          command.ifIndex = top.index;
          if (top.elseIndex !== null) commands[top.elseIndex].endIndex = index;
        }
      }
    });
    conditionalStack.forEach(item => addError(commands[item.index].line, '条件分岐が「ここまで」で閉じられていません。'));

    commands.forEach(command => {
      if (command.type === 'ジャンプ') {
        const target = command.args[0];
        if (!target) addError(command.line, 'ジャンプ先が指定されていません。');
        else if (!labels.has(target)) addError(command.line, `ジャンプ先ラベル「${target}」が見つかりません。`);
      }
      if (command.type === 'choices') {
        command.choices.forEach(choice => {
          if (!labels.has(choice.target)) addError(choice.line, `選択肢の移動先「${choice.target}」が見つかりません。`);
        });
      }
    });

    return { commands, labels: Object.fromEntries(labels), sections, errors, warnings };
  }

  root.NovelCore = root.NovelCore || {};
  root.NovelCore.Parser = { parse };
})(typeof window !== 'undefined' ? window : globalThis);
