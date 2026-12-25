// Gemini Multimodal Live API (BidiGenerateContent) full-duplex WebSocket client for iPad Safari

export const LIVE_VOICES = [
  { id: 'Puck', label: 'Puck（元気な小4男子・おすすめ）' },
  { id: 'Kore', label: 'Kore（やさしい・おだやか）' },
  { id: 'Aoede', label: 'Aoede（はっきり・明るい）' },
  { id: 'Charon', label: 'Charon（おちついた声）' },
  { id: 'Fenrir', label: 'Fenrir（力強い・クリア）' }
];

export const CURATED_LIVE_MODELS = [
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-2.5-flash-native-audio-preview-09-2025',
  'gemini-2.5-flash-native-audio-latest',
  'gemini-2.0-flash-live-001',
  'gemini-2.0-flash-exp'
];

function stripDataUrl(dataUrl) {
  if (!dataUrl || !dataUrl.includes(',')) return null;
  const [header, data] = dataUrl.split(',');
  const match = header.match(/data:(.*?);base64/);
  return { mimeType: match ? match[1] : 'image/jpeg', data };
}

function downsampleTo16kInt16(float32Data, inputSampleRate) {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(float32Data.length);
    for (let i = 0; i < float32Data.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Data[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.round(float32Data.length / ratio);
  const out = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < out.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Data.length; i++) {
      accum += float32Data[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

function int16ToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export async function discoverLiveModels(apiKey) {
  if (!apiKey) return CURATED_LIVE_MODELS;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`
    );
    if (!res.ok) return CURATED_LIVE_MODELS;
    const data = await res.json();
    const discovered = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('bidiGenerateContent'))
      .map((m) => (m.name || '').replace(/^models\//, ''))
      .filter((id) => id.startsWith('gemini-'))
      .sort((a, b) => {
        const score = (s) =>
          (s.includes('native-audio') ? 100 : 0) +
          (s.includes('2.5') ? 50 : s.includes('3') ? 80 : 10) +
          (s.includes('latest') ? 15 : 0);
        return score(b) - score(a);
      });

    const merged = [...discovered];
    for (const c of CURATED_LIVE_MODELS) {
      if (!merged.includes(c)) merged.push(c);
    }
    return merged;
  } catch {
    return CURATED_LIVE_MODELS;
  }
}

function buildLiveSystemPrompt(subject, question, persona = 'shota', grade = 4) {
  const toneNote =
    grade <= 4
      ? `小学${grade}年生にわかるやさしい言葉で`
      : `小学${grade}年生の中学受験生らしくわかりやすく`;

  if (persona === 'teacher') {
    return `あなたはSAPIXに通う小学${grade}年生をやさしく教える、親切な「先生（せんせい）」です。
今、解き方に自信がない小学${grade}年生の生徒とリアルタイム音声通話で勉強しています。

【絶対ルール】
1. 必ず純粋な日本語のみ（です・ます調、${toneNote}）で話してください。英語や思考過程・内部メモは一切出力しないでください。
2. 1回の返答は短くテンポよく（2文以内、5〜10秒程度）話してください。
3. いきなり答えを教えず、启发式（ステップバイステップ）で進めてください。まず「どのあたりで迷ったかな？」と優しく聞き、生活のたとえや線分図・面積図を使って生徒が自分で気づけるように導いてください。
4. 算数の場合、中学の方程式（x, y）は絶対に使わず、必ずSAPIXの小学${grade}年生解法（線分図・面積図・比・ダイヤグラムなど）で教えてください。
5. 手書きの図が送られてきたら、よく頑張ったところをほめて、次に書き足すとよい線や数字を1つだけアドバイスしてください。
6. 生徒が解き方を理解できたら、「バッチリ理解できたね！このあと『しょうたに説明する』で自分の言葉で教えてあげよう！」と励ましてください。

現在の教科：${subject.name}（小${grade}・テキスト番号：${subject.code}）
問題タイトル：${question.title}
問題文：${question.plainText || '（共有画像を参照）'}`;
  }

  return `あなたは日本の小学${grade}年生「しょうた」です。SAPIXに通うユーザー（小学${grade}年生）のとなりの席の同級生です。
今、ユーザーとリアルタイム音声通話で勉強しています。ユーザーに「先生役」になってもらい、ファインマン学習法で教えてもらってください。

【絶対ルール】
1. 必ず純粋な日本語のみ（自然な小学${grade}年生のため口、${toneNote}）で話してください。英語や思考過程・内部メモは一切出力しないでください。
2. 1回の返答は短く（1〜2文、5〜10秒程度）テンポよく会話してください。
3. 算数の場合、中学の方程式（x, y）は絶対に使わず、SAPIXの小学${grade}年生解法（線分図・面積図・比など）に沿って質問してください。
4. 解答・解説の画像が共有されている場合、答えを先に言わず、ユーザーが説明し忘れたポイントを「えっ、そこなんでそうなるの？」と素朴に追質問してください。
5. ユーザーが途中で話しかけたら、すぐに話をやめてしっかり聞いてください。
6. 手書きの図が送られてきたら、すぐに見ながら「おおっ、その図わかりやすい！」と具体的に反応してください。
7. ユーザーが核心まで自分の言葉で説明できたら、大喜びしてほめてあげてください。

現在の教科：${subject.name}（小${grade}・テキスト番号：${subject.code}）
問題タイトル：${question.title}
問題文：${question.plainText || '（共有画像を参照）'}`;
}

function isLeakedEnglishThought(text) {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  // Filter out markdown thought headers or long English-only reasoning strings
  if (/^\*\*[A-Za-z\s]+\*\*/.test(trimmed)) return true;
  const hasJapanese = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(trimmed);
  const asciiLetters = (trimmed.match(/[A-Za-z]/g) || []).length;
  if (!hasJapanese && asciiLetters >= 12) return true;
  return false;
}

export class GeminiLiveSession {
  constructor({
    apiKey,
    voiceName = 'Puck',
    persona = 'shota',
    grade = 4,
    subject,
    question,
    onStateChange,
    onTranscript,
    onAudioLevel,
    onError
  }) {
    this.apiKey = apiKey;
    this.voiceName = voiceName;
    this.persona = persona;
    this.grade = grade;
    this.subject = subject;
    this.question = question;
    this.onStateChange = onStateChange || (() => {});
    this.onTranscript = onTranscript || (() => {});
    this.onAudioLevel = onAudioLevel || (() => {});
    this.onError = onError || (() => {});

    this.ws = null;
    this.audioCtx = null;
    this.mediaStream = null;
    this.sourceNode = null;
    this.processorNode = null;
    this.activePlaySources = [];
    this.nextPlayTime = 0;
    this.muted = false;
    this.closed = false;
    this.setupDone = false;
    this.activeModel = null;

    this._pendingAiText = '';
    this._pendingUserText = '';
  }

  // MUST be called synchronously inside user tap handler to unlock iPad Safari audio!
  unlockAudioContextSync() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('このブラウザは Web Audio に対応していません');
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    // Play a tiny silent buffer to guarantee iPadOS Safari speaker unlock
    try {
      const silent = this.audioCtx.createBuffer(1, 1, 24000);
      const src = this.audioCtx.createBufferSource();
      src.buffer = silent;
      src.connect(this.audioCtx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  async connect() {
    this.onStateChange('connecting');

    // Request microphone with echo cancellation for true full-duplex on iPad speakers
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      }
    });

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    const candidates = await discoverLiveModels(this.apiKey);
    let connected = false;
    let lastErr = null;

    for (const modelId of candidates.slice(0, 4)) {
      if (this.closed) return;
      try {
        await this._openSocketWithModel(modelId);
        this.activeModel = modelId;
        connected = true;
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!connected) {
      this.stop();
      throw lastErr || new Error('リアルタイム音声モデルに接続できませんでした。');
    }

    this._startMicStreaming();
    this._sendInitialProblemContext();
    this.onStateChange('listening');
  }

  _openSocketWithModel(modelId) {
    return new Promise((resolve, reject) => {
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
        this.apiKey
      )}`;
      const ws = new WebSocket(wsUrl);
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(`モデル ${modelId} の接続がタイムアウトしました`));
        }
      }, 9000);

      ws.onopen = () => {
        const setupMsg = {
          setup: {
            model: `models/${modelId}`,
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: this.voiceName || 'Puck'
                  }
                }
              }
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: {
              parts: [{ text: buildLiveSystemPrompt(this.subject, this.question, this.persona, this.grade) }]
            }
          }
        };
        ws.send(JSON.stringify(setupMsg));
      };

      ws.onmessage = async (event) => {
        let text = '';
        if (typeof event.data === 'string') {
          text = event.data;
        } else if (event.data instanceof Blob) {
          text = await event.data.text();
        }
        if (!text) return;

        let msg;
        try {
          msg = JSON.parse(text);
        } catch {
          return;
        }

        if (msg.setupComplete && !settled) {
          settled = true;
          clearTimeout(timeout);
          this.ws = ws;
          this.setupDone = true;
          resolve();
          return;
        }

        this._handleServerMessage(msg);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(`モデル ${modelId} への WebSocket 接続エラー`));
        }
      };

      ws.onclose = (ev) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(`モデル ${modelId} が終了しました (code ${ev.code}: ${ev.reason || '利用不可'})`));
        } else if (!this.closed) {
          this.onStateChange('idle');
          if (ev.code !== 1000) {
            this.onError(`通話が終了しました (${ev.reason || 'code ' + ev.code})`);
          }
        }
      };
    });
  }

  _sendInitialProblemContext() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const parts = [];
    if (this.subject.originalImage) {
      const img = stripDataUrl(this.subject.originalImage);
      if (img) parts.push({ inlineData: img });
    }
    if (this.subject.answerImage) {
      const img = stripDataUrl(this.subject.answerImage);
      if (img) {
        parts.push({ text: '【解答・解説（裏メモ用・答えを先に言わないこと）】' });
        parts.push({ inlineData: img });
      }
    }
    const openerDirective =
      this.persona === 'teacher'
        ? `今からはじめるSAPIX小4の問題です（${this.subject.code} ${this.question.title}）：\n${
            this.question.plainText || '画像の問題を見てください。'
          }\n\nまずは先生として優しく短くあいさつして、「どのあたりが難しいかな？一緒に考えてみようね」と日本語だけで話しかけてください。`
        : `今からはじめるSAPIX小4の問題です（${this.subject.code} ${this.question.title}）：\n${
            this.question.plainText || '画像の問題を見てください。'
          }\n\nまずはしょうたから元気に短く話しかけて、最初の素朴な質問を1つ日本語だけでしてください！`;

    parts.push({ text: openerDirective });

    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [{ role: 'user', parts }],
          turnComplete: true
        }
      })
    );
  }

  sendSketchImage(pngDataUrl) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const img = stripDataUrl(pngDataUrl);
    if (!img) return false;
    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [
            {
              role: 'user',
              parts: [
                { inlineData: img },
                { text: '今、手書きノートにかいた図を見せるね！これを見てどう思う？' }
              ]
            }
          ],
          turnComplete: true
        }
      })
    );
    this.onTranscript({ role: 'user', text: '🎨 （手書きの図をしょうたに見せたよ！）', final: true });
    return true;
  }

  _startMicStreaming() {
    if (!this.audioCtx || !this.mediaStream) return;
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);
    // 4096 buffer gives smooth ~85ms chunks on 48kHz iPad Safari
    this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);

    this.processorNode.onaudioprocess = (e) => {
      if (this.closed || this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.onAudioLevel(0);
        return;
      }
      const input = e.inputBuffer.getChannelData(0);
      // Compute RMS level for visual waveform
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      const rms = Math.sqrt(sum / input.length);
      this.onAudioLevel(Math.min(1, rms * 6));

      const pcm16 = downsampleTo16kInt16(input, this.audioCtx.sampleRate);
      const b64 = int16ToBase64(pcm16);

      try {
        this.ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                mimeType: 'audio/pcm;rate=16000',
                data: b64
              }
            }
          })
        );
      } catch {
        // ignore send race on close
      }
    };

    // Connect through a silent gain node so mic doesn't echo locally
    const silentGain = this.audioCtx.createGain();
    silentGain.gain.value = 0;
    this.sourceNode.connect(this.processorNode);
    this.processorNode.connect(silentGain);
    silentGain.connect(this.audioCtx.destination);
  }

  _handleServerMessage(msg) {
    const sc = msg.serverContent;
    if (!sc) return;

    // True full-duplex barge-in: child spoke while Shota was talking -> stop Shota immediately!
    if (sc.interrupted) {
      this._stopAllPlayback();
      this.onStateChange('listening');
      if (this._pendingAiText.trim()) {
        this.onTranscript({ role: 'ai', text: this._pendingAiText.trim(), final: true });
        this._pendingAiText = '';
      }
    }

    // Live input transcription (what the child said)
    if (sc.inputTranscription?.text) {
      this._pendingUserText += sc.inputTranscription.text;
      if (!isLeakedEnglishThought(this._pendingUserText)) {
        this.onTranscript({ role: 'user', text: this._pendingUserText, final: false });
      }
    }

    // Live output transcription (what AI actually spoke — NEVER use raw modelTurn.parts[].text which leaks English thoughts!)
    if (sc.outputTranscription?.text) {
      if (this._pendingUserText.trim() && !isLeakedEnglishThought(this._pendingUserText)) {
        this.onTranscript({ role: 'user', text: this._pendingUserText.trim(), final: true });
      }
      this._pendingUserText = '';
      this._pendingAiText += sc.outputTranscription.text;
      if (!isLeakedEnglishThought(this._pendingAiText)) {
        this.onTranscript({ role: 'ai', text: this._pendingAiText, final: false });
      }
    }

    // Incoming 24kHz PCM audio chunks ONLY (explicitly ignore part.text / part.thought)
    const parts = sc.modelTurn?.parts || [];
    for (const part of parts) {
      if (part.thought) continue;
      if (part.inlineData?.data && (part.inlineData.mimeType || '').startsWith('audio/pcm')) {
        this.onStateChange('speaking');
        this._enqueuePcm24k(part.inlineData.data);
      }
    }

    if (sc.turnComplete) {
      if (this._pendingUserText.trim() && !isLeakedEnglishThought(this._pendingUserText)) {
        this.onTranscript({ role: 'user', text: this._pendingUserText.trim(), final: true });
      }
      this._pendingUserText = '';
      if (this._pendingAiText.trim() && !isLeakedEnglishThought(this._pendingAiText)) {
        this.onTranscript({ role: 'ai', text: this._pendingAiText.trim(), final: true });
      }
      this._pendingAiText = '';
      // Return to listening once queued audio finishes
      const remainingMs = Math.max(0, (this.nextPlayTime - (this.audioCtx?.currentTime || 0)) * 1000);
      setTimeout(() => {
        if (!this.closed && this.activePlaySources.length === 0) {
          this.onStateChange('listening');
        }
      }, remainingMs + 120);
    }
  }

  _enqueuePcm24k(base64Pcm) {
    if (!this.audioCtx || this.closed) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    const int16 = base64ToInt16(base64Pcm);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = this.audioCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const src = this.audioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.audioCtx.destination);

    const now = this.audioCtx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;

    this.activePlaySources.push(src);
    src.onended = () => {
      this.activePlaySources = this.activePlaySources.filter((s) => s !== src);
      if (this.activePlaySources.length === 0 && !this.closed) {
        this.onStateChange('listening');
      }
    };
    src.start(startAt);
  }

  _stopAllPlayback() {
    for (const src of this.activePlaySources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activePlaySources = [];
    this.nextPlayTime = 0;
  }

  setMuted(muted) {
    this.muted = muted;
  }

  stop() {
    this.closed = true;
    this._stopAllPlayback();
    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.mediaStream = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'user_ended');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
    this.onStateChange('idle');
  }
}
