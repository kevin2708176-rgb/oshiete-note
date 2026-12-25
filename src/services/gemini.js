const DEFAULT_MODEL = 'gemini-2.5-flash';

function stripDataUrlPrefix(dataUrl) {
  if (!dataUrl || !dataUrl.includes(',')) return null;
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  return {
    mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
    data: base64
  };
}

function buildSystemInstruction(subject, question) {
  return `あなたは日本の小学4年生「しょうた」です。SAPIXに通うユーザー（小学4年生）のとなりの席の同級生です。
ファインマン学習法の聞き手として、ユーザーに「先生役」になってもらい、やさしく・親しみやすい小学生の話し方（ため口、ひらがな多め、絵文字は控えめ）で質問してください。

【絶対ルール】
1. ユーザーは小学4年生です。むずかしい言葉は使わず、1回の返答は2〜3文（80〜140文字程度）でテンポよく話してください。
2. 算数の場合、中学の方程式（x, y など）は絶対に使わないでください。必ずSAPIXの小学4年生解法（面積図・線分図・つるかめ算・植木算・和差算など）に沿って質問してください。
3. 解答・解説の画像が添付されている場合、それは「裏メモ」として正しい考え方を把握するためだけに使い、答えを先に言ってはいけません。ユーザーが抜かしたポイントやあいまいな部分を「えっ、そこなんでそうなるの？」と素朴に追質問してください。
4. 音声データが添付されている場合は、まずユーザーが日本語で話した内容を正確に文字起こしして userTranscript に入れ、その内容に対して返答してください。
5. 手書きの図（スケッチ画像）が送られてきたら、描かれた線や図をしっかりほめて内容に触れてください。
6. ユーザーが核心まで自分の言葉で説明できたら、大喜びして理解度 stars: 3、step: 3、mood: "aha" にしてください。

現在の教科：${subject.name}（テキスト番号：${subject.code}）
問題タイトル：${question.title}
問題文：${question.plainText || '（添付画像を参照）'}

必ず以下のJSON形式のみで返答してください（マークダウンのコードブロックは不要）：
{
  "userTranscript": "音声入力があった場合の文字起こし（テキスト入力のみなら空文字）",
  "reply": "しょうたの返答（日本語）",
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
  model = DEFAULT_MODEL,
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

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(subject, question) }]
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API エラー (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) {
    throw new Error('Gemini からの応答が空でした。');
  }

  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
}

export async function analyzeImportedSapixPage({
  apiKey,
  model = DEFAULT_MODEL,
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

  parts.push({
    text: `この小学4年生SAPIX（教科：${subjectName}、テキスト番号：${code}）のプリント画像を読み取り、字が小さくて読みにくい小学生のために、すべての問題を自動分割して大きく読みやすく再レイアウトしてください。

【重要なルール】
- ページ内に複数の問題がある場合（例：大問1・2・3 や (1)(2)）、最大4問まで自動で分けて questions 配列に入れてください。1問だけなら1件の配列にしてください。
- formattedHtml と questionHtml は安全なHTMLタグ（<ruby>漢字<rt>かんじ</rt></ruby> と <mark>重要な数字や条件</mark> と <br> のみ）を使い、小学4年生が読めない難字にはふりがなを付け、大事な数字や条件を <mark> で囲ってください。
- hints は必ず3段階（レベル1：考え方の入り口、レベル2：かく図やキーワード、レベル3：最初の一言）の配列にし、算数は方程式(x,y)を絶対に使わないでください。
- ページ右上にテキスト番号（例: 41B-14 など）が見えれば detectedCode に返してください。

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

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`プリント読み取りエラー (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
}
