export const CURATED_GEMINI_MODELS = [
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro（最上位・高精度）', tier: 'pro' },
  { id: 'gemini-3-pro-preview', label: 'Gemini 3 Pro（高難度算数・識図）', tier: 'pro' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash（最新・高速＆高精細）', tier: 'flash' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro（安定・高精度）', tier: 'pro' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（バランス・高速）', tier: 'flash' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash（軽量・互換）', tier: 'flash' }
];

export const DEFAULT_OCR_MODEL = 'gemini-3.1-pro-preview';
export const DEFAULT_CHAT_MODEL = 'gemini-3-flash-preview';

let cachedLiveModels = null;
let cachedKeySignature = '';

function stripDataUrlPrefix(dataUrl) {
  if (!dataUrl || !dataUrl.includes(',')) return null;
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  return {
    mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
    data: base64
  };
}

function scoreModelPriority(id, preferTier = 'pro') {
  const lower = id.toLowerCase();
  let score = 0;

  // Version weighting (higher version first)
  const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1]) || 0;
    const minor = Number(verMatch[2]) || 0;
    score += major * 100 + minor * 15;
  }

  // Tier weighting
  const isPro = lower.includes('pro') || lower.includes('ultra');
  const isFlash = lower.includes('flash');
  const isLite = lower.includes('lite') || lower.includes('8b');

  if (preferTier === 'pro') {
    if (isPro) score += 60;
    else if (isFlash && !isLite) score += 25;
    else if (isLite) score += 5;
  } else {
    if (isFlash && !isLite) score += 60;
    else if (isPro) score += 35;
    else if (isLite) score += 20;
  }

  // Penalize experimental/deprecated/thinking-only or specialized audio-only aliases slightly
  if (lower.includes('exp')) score -= 8;
  if (lower.includes('1.0') || lower.includes('1.5')) score -= 60;
  if (lower.includes('latest')) score += 10;

  return score;
}

export async function fetchAvailableGeminiModels(apiKey) {
  if (!apiKey) return CURATED_GEMINI_MODELS;

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
    apiKey
  )}&pageSize=100`;

  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`モデル一覧の取得に失敗しました (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const models = (data.models || [])
    .filter((m) => {
      const name = (m.name || '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods || [];
      if (!methods.includes('generateContent')) return false;
      if (!name.startsWith('gemini-')) return false;
      // Exclude image-generation-only, tts-only, robotics, embedding, or legacy vision-only models
      if (/(embedding|imagen|veo|tts|robotics|computer-use|image-generation|aqa)/i.test(name)) {
        return false;
      }
      return true;
    })
    .map((m) => {
      const id = m.name.replace(/^models\//, '');
      const isPro = /pro|ultra/i.test(id);
      return {
        id,
        label: m.displayName ? `${m.displayName} (${id})` : id,
        tier: isPro ? 'pro' : 'flash'
      };
    })
    .sort((a, b) => scoreModelPriority(b.id, 'pro') - scoreModelPriority(a.id, 'pro'));

  cachedLiveModels = models;
  cachedKeySignature = apiKey.slice(-8);
  return models.length > 0 ? models : CURATED_GEMINI_MODELS;
}

export async function testGeminiConnection(apiKey, modelId) {
  const models = await fetchAvailableGeminiModels(apiKey);
  const candidate = modelId || models[0]?.id || DEFAULT_CHAT_MODEL;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    candidate
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: '「OK」とだけ返答してください。' }] }],
      generationConfig: { maxOutputTokens: 16 }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      models,
      testedModel: candidate,
      error: `HTTP ${res.status}: ${errText.slice(0, 140)}`
    };
  }

  return {
    ok: true,
    models,
    testedModel: candidate
  };
}

async function getFallbackCandidates(apiKey, primaryModel, preferTier) {
  let pool = [];
  if (cachedLiveModels && cachedKeySignature === apiKey.slice(-8)) {
    pool = cachedLiveModels;
  } else {
    try {
      pool = await fetchAvailableGeminiModels(apiKey);
    } catch {
      pool = CURATED_GEMINI_MODELS;
    }
  }

  const sorted = [...pool]
    .sort((a, b) => scoreModelPriority(b.id, preferTier) - scoreModelPriority(a.id, preferTier))
    .map((m) => m.id);

  const unique = [];
  if (primaryModel) unique.push(primaryModel);
  for (const id of sorted) {
    if (!unique.includes(id)) unique.push(id);
  }
  for (const m of CURATED_GEMINI_MODELS) {
    if (!unique.includes(m.id)) unique.push(m.id);
  }
  return unique.slice(0, 5);
}

async function callGenerateContentWithFallback({
  apiKey,
  primaryModel,
  preferTier = 'pro',
  autoFallback = true,
  highAccuracy = true,
  bodyBuilder
}) {
  const candidates = autoFallback
    ? await getFallbackCandidates(apiKey, primaryModel, preferTier)
    : [primaryModel];

  let lastError = null;

  for (let i = 0; i < candidates.length; i++) {
    const modelId = candidates[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const attemptCall = async (useThinking) => {
      const payload = bodyBuilder({ modelId, useThinking });
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return res;
    };

    // Enable thinking config on 2.5+ / 3.x models when highAccuracy is ON
    const supportsThinking = highAccuracy && /gemini-(2\.5|3)/i.test(modelId);
    let res = await attemptCall(supportsThinking);

    // If thinkingConfig causes a 400 on a specific model variant, immediately retry without it
    if (res.status === 400 && supportsThinking) {
      res = await attemptCall(false);
    }

    if (res.ok) {
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) {
        lastError = new Error(`${modelId} からの応答が空でした。`);
        continue;
      }
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      return {
        parsed: JSON.parse(cleaned),
        usedModel: modelId,
        fallbackFrom: modelId !== primaryModel ? primaryModel : null
      };
    }

    const errText = await res.text();
    lastError = new Error(`モデル ${modelId} エラー (${res.status}): ${errText.slice(0, 140)}`);

    // Only auto-fallback on 404 (not found / unavailable), 429 (quota), or 503 (overloaded)
    if (!autoFallback || ![404, 429, 503, 500].includes(res.status)) {
      throw lastError;
    }
  }

  throw lastError || new Error('利用可能な Gemini モデルが見つかりませんでした。');
}

function buildSystemInstruction(subject, question, persona = 'shota', grade = 4) {
  const toneNote =
    grade <= 4
      ? `小学${grade}年生にわかるように、ひらがな多めのやさしい言葉で話してください。`
      : `小学${grade}年生の中学受験生に向けて、論理的かつ親しみやすい言葉で話してください。`;

  if (persona === 'teacher') {
    return `あなたはSAPIXに通う小学${grade}年生をやさしく教える、親切な「先生（せんせい）」です。
解き方にまだ自信がない生徒を、启发式（ステップバイステップ）で優しく導いてください。

【絶対ルール】
1. 必ず純粋な日本語のみ（です・ます調）で返答してください。${toneNote}英語や思考過程は一切出力しないでください。
2. 1回の返答は2〜3文（80〜140文字程度）でわかりやすく伝えてください。
3. いきなり最終的な答えを言わず、「まずはここから考えてみようね」と生活のたとえや面積図・線分図を使って1ステップずつ導いてください。
4. 算数の場合、中学の方程式（x, y）は絶対に使わず、SAPIXの小学${grade}年生解法（線分図・面積図・比・ダイヤグラム等）のみを使ってください。
5. 生徒が解き方を理解できたら、readyToTeachShota を true にして「バッチリ！次は『しょうたに説明する』で試してみようね！」と励ましてください。

現在の教科：${subject.name}（小${grade}・テキスト番号：${subject.code}）
問題タイトル：${question.title}
問題文：${question.plainText || '（添付画像を参照）'}

必ず以下のJSON形式のみで返答してください（マークダウンのコードブロックは不要）：
{
  "reply": "先生の返答（純粋な日本語のみ）",
  "mood": "thinking" | "aha",
  "moodText": "短い一言（15文字以内、「」付き）",
  "readyToTeachShota": true | false,
  "hints": [
    "【レベル1・考え方の入り口】...",
    "【レベル2・かく図とキーワード】...",
    "【レベル3・最初の一言】..."
  ]
}`;
  }

  return `あなたは日本の小学${grade}年生「しょうた」です。SAPIXに通うユーザー（小学${grade}年生）のとなりの席の同級生です。
ファインマン学習法の聞き手として、ユーザーに「先生役」になってもらい、親しみやすい同級生の話し方（ため口）で質問してください。

【絶対ルール】
1. 必ず純粋な日本語のみで話してください。${toneNote}英語や思考過程は一切出力しないでください。
2. 1回の返答は2〜3文（80〜140文字程度）でテンポよく話してください。
3. 算数の場合、中学の方程式（x, y など）は絶対に使わないでください。必ずSAPIXの小学${grade}年生解法（線分図・面積図・比など）に沿って質問してください。
4. 解答・解説の画像が添付されている場合、それは「裏メモ」として正しい考え方を把握するためだけに使い、答えを先に言ってはいけません。ユーザーが抜かしたポイントやあいまいな部分を「えっ、そこなんでそうなるの？」と素朴に追質問してください。
5. 手書きの図（スケッチ画像）が送られてきたら、描かれた線や図をしっかりほめて内容に触れてください。
6. ユーザーが核心まで自分の言葉で説明できたら、大喜びして理解度 stars: 3、step: 3、mood: "aha" にしてください。

現在の教科：${subject.name}（小${grade}・テキスト番号：${subject.code}）
問題タイトル：${question.title}
問題文：${question.plainText || '（添付画像を参照）'}

必ず以下のJSON形式のみで返答してください（マークダウンのコードブロックは不要）：
{
  "userTranscript": "音声入力があった場合の文字起こし（テキスト入力のみなら空文字）",
  "reply": "しょうたの返答（純粋な日本語のみ）",
  "mood": "confused" | "thinking" | "aha",
  "moodText": "短い心の声（15文字以内、「」付き）",
  "step": 1 | 2 | 3,
  "stars": 1 | 2 | 3,
  "hints": [
    "【レベル1・考え方の入り口】...",
    "【レベル2・かく図とキーワード】...",
    "【レベル3・最初の一言】..."
  ],
  "summaryForParent": "保護者レポート向けの1文フィードバック（ほめポイントまたはつまずきポイント）"
}`;
}

export async function askShotaWithGemini({
  apiKey,
  model = DEFAULT_CHAT_MODEL,
  persona = 'shota',
  grade = 4,
  autoFallback = true,
  highAccuracy = true,
  subject,
  question,
  history,
  userText = '',
  audioDataUrl = null,
  sketchDataUrl = null
}) {
  const parts = [];

  if (subject.originalImage) {
    const img = stripDataUrlPrefix(subject.originalImage);
    if (img) {
      parts.push({ text: '【SAPIX 問題ページ画像】' });
      parts.push({ inlineData: img });
    }
  }

  if (subject.answerImage) {
    const img = stripDataUrlPrefix(subject.answerImage);
    if (img) {
      parts.push({ text: '【SAPIX 解答・解説ページ（AI裏メモ用・答えを先に言わないこと）】' });
      parts.push({ inlineData: img });
    }
  }

  if (sketchDataUrl) {
    const img = stripDataUrlPrefix(sketchDataUrl);
    if (img) {
      parts.push({ text: '【ユーザーがiPadの手書きノートにかいた図・メモ】' });
      parts.push({ inlineData: img });
    }
  }

  if (audioDataUrl) {
    const audio = stripDataUrlPrefix(audioDataUrl);
    if (audio) {
      parts.push({ text: '【ユーザーが声で説明した音声データ（正確に聞き取って文字起こしし、返答してください）】' });
      parts.push({ inlineData: audio });
    }
  }

  const transcriptHistory = history
    .map((m) => `${m.role === 'user' ? 'ユーザー（小4）' : 'しょうた'}: ${m.text}`)
    .join('\n');

  parts.push({
    text: `これまでの会話:\n${transcriptHistory}\n\n今回のユーザー入力:\n${
      userText || (audioDataUrl ? '（添付の音声で説明しました）' : '（添付の手書き図を見せました）')
    }`
  });

  return callGenerateContentWithFallback({
    apiKey,
    primaryModel: model,
    preferTier: 'flash',
    autoFallback,
    highAccuracy,
    bodyBuilder: ({ useThinking }) => ({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(subject, question, persona, grade) }]
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
        ...(useThinking ? { thinkingConfig: { thinkingBudget: 1024 } } : {})
      }
    })
  });
}

export async function analyzeImportedSapixPage({
  apiKey,
  model = DEFAULT_OCR_MODEL,
  grade = 4,
  autoFallback = true,
  highAccuracy = true,
  problemImage,
  answerImage,
  subjectName,
  code
}) {
  const parts = [];
  const qImg = stripDataUrlPrefix(problemImage);
  if (qImg) {
    parts.push({ text: '【SAPIX 紙テキスト問題ページ（B4全体または一部）】' });
    parts.push({ inlineData: qImg });
  }
  if (answerImage) {
    const aImg = stripDataUrlPrefix(answerImage);
    if (aImg) {
      parts.push({ text: '【SAPIX 解答・解説ページ（ヒント作成用・答えをそのまま書かないこと）】' });
      parts.push({ inlineData: aImg });
    }
  }

  const furiganaRule =
    grade <= 4
      ? `小学${grade}年生が読めない難字には <ruby>漢字<rt>かんじ</rt></ruby> でふりがなを多めに付け、`
      : `小学${grade}年生向けに本番の入試・SAPIXテキストらしく読みやすく整え（特に難しい漢字のみ <ruby> を付け）、`;

  parts.push({
    text: `この小学${grade}年生SAPIX（教科：${subjectName}、テキスト番号：${code}）のプリント画像を読み取り、字が小さくて読みにくい小学生のために、すべての問題を自動分割して大きく読みやすく再レイアウトしてください。

【重要なルール】
- ページ内に複数の問題がある場合（例：大問1・2・3 や (1)(2)）、最大4問まで自動で分けて questions 配列に入れてください。1問だけなら1件の配列にしてください。
- formattedHtml と questionHtml は安全なHTMLタグ（<ruby>漢字<rt>かんじ</rt></ruby> と <mark>重要な数字や条件</mark> と <br> のみ）を使い、${furiganaRule}大事な数字や条件を <mark> で囲ってください。
- hints は必ず3段階（レベル1：考え方の入り口、レベル2：かく図やキーワード、レベル3：最初の一言）の配列にし、算数は方程式(x,y)を絶対に使わないでください。
- ページ右上にテキスト番号（例: ${grade}10-14 など）が見えれば detectedCode に返してください。

必ず以下のJSON形式のみで返答してください：
{
  "detectedCode": "${code}",
  "questions": [
    {
      "label": "問1",
      "title": "短い単元・問題タイトル（18文字以内）",
      "formattedHtml": "問題文の導入・条件（<ruby>と<mark>付き）",
      "questionHtml": "問いかける文（<ruby>と<mark>付き）",
      "conditions": ["条件1", "条件2"],
      "plainText": "タグなしの元の問題文",
      "opener": "同級生のしょうたが最初に尋ねる素朴な質問（2文以内、方程式NG）",
      "hints": [
        "【レベル1・考え方の入り口】...",
        "【レベル2・かく図とキーワード】...",
        "【レベル3・最初の一言】..."
      ]
    }
  ]
}`
  });

  return callGenerateContentWithFallback({
    apiKey,
    primaryModel: model,
    preferTier: 'pro',
    autoFallback,
    highAccuracy,
    bodyBuilder: ({ useThinking }) => ({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
        ...(useThinking ? { thinkingConfig: { thinkingBudget: 2048 } } : {})
      }
    })
  });
}

export async function summarizeLiveConversation({
  apiKey,
  model = DEFAULT_CHAT_MODEL,
  autoFallback = true,
  subject,
  question,
  transcriptLines
}) {
  const logText = transcriptLines
    .map((m) => `${m.role === 'user' ? '子ども（小4）' : 'しょうた'}: ${m.text}`)
    .join('\n');

  const prompt = `以下は小学4年生がSAPIXの問題（${subject.name} ${subject.code}：${question.title}）について、同級生AI「しょうた」にリアルタイム音声で説明した会話ログです。
復習ノートと保護者レポート用に、ダラダラした口語を整理して「要点カード」にまとめてください。

【会話ログ】
${logText || '（音声会話のみ・テキスト記録なし）'}

必ず以下のJSON形式のみで返答してください：
{
  "keyPoints": [
    "今日説明できた要点1（子どもが読んでわかりやすい短い1文）",
    "今日説明できた要点2",
    "今日説明できた要点3"
  ],
  "hesitationPoint": "ちょっと迷った・次に見直したいポイント（1文）",
  "stars": 1 | 2 | 3,
  "parentNote": "保護者向けのほめポイント＆フォロー提案（1〜2文）"
}`;

  return callGenerateContentWithFallback({
    apiKey,
    primaryModel: model,
    preferTier: 'flash',
    autoFallback,
    highAccuracy: false,
    bodyBuilder: () => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json'
      }
    })
  });
}

export async function generateSapixPracticeProblem({
  apiKey,
  model = DEFAULT_OCR_MODEL,
  autoFallback = true,
  highAccuracy = true,
  grade = 4,
  subject,
  mode = 'variant', // 'variant' | 'new'
  currentQuestion,
  unitHint = ''
}) {
  const furiganaRule =
    grade <= 4
      ? `小学${grade}年生向けに難字には <ruby>漢字<rt>かんじ</rt></ruby> でふりがなを付け、`
      : `小学${grade}年生のSAPIXテキストらしく読みやすく整え（特に難読字のみ <ruby>）、`;

  const taskDesc =
    mode === 'variant'
      ? `次の現在取り組んでいる問題と同じ単元・同じ中学受験解法で解ける「類題（数字や設定を変えたオリジナル練習問題）」を1問作ってください。\n現在の問題：${currentQuestion.title}\n${currentQuestion.plainText}`
      : `小学${grade}年生SAPIXの${subject.name}の重要単元（おすすめ単元：${unitHint || '標準単元'}）から、ファインマン学習法で言葉にして説明しがいのあるオリジナル練習問題を1問作ってください。前の問題「${currentQuestion.title}」とは別の切り口にしてください。`;

  const prompt = `${taskDesc}

【絶対ルール】
1. 算数の場合、中学の方程式(x,y)を使わず小学${grade}年生のSAPIX解法できれいに割り切れる・整数や簡単な分数になるよう検算してから出題してください。
2. formattedHtml と questionHtml は安全なHTML（<ruby><rt> と <mark> のみ）を使い、${furiganaRule}重要な数字や条件を <mark> で囲ってください。
3. 必ず純粋な日本語のみで作成してください。

必ず以下のJSON形式のみで返答してください：
{
  "label": "${mode === 'variant' ? '類題' : '新問題'}",
  "title": "短い単元・問題タイトル（18文字以内）",
  "formattedHtml": "問題文の導入・条件（<ruby>と<mark>付き）",
  "questionHtml": "問いかける文（<ruby>と<mark>付き）",
  "conditions": ["条件1", "条件2", "条件3"],
  "plainText": "タグなしの元の問題文",
  "opener": "小学${grade}年生の同級生しょうたが最初に尋ねる素朴な質問（2文以内、方程式NG）",
  "hints": [
    "【レベル1・考え方の入り口】...",
    "【レベル2・かく図とキーワード】...",
    "【レベル3・最初の一言】..."
  ]
}`;

  return callGenerateContentWithFallback({
    apiKey,
    primaryModel: model,
    preferTier: 'pro',
    autoFallback,
    highAccuracy,
    bodyBuilder: ({ useThinking }) => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
        ...(useThinking ? { thinkingConfig: { thinkingBudget: 1536 } } : {})
      }
    })
  });
}

