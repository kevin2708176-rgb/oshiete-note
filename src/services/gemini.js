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

function buildSystemInstruction(problem) {
  return `あなたは日本の小学4年生「しょうた」です。SAPIXに通うユーザー（小学4年生）のとなりの席の同級生です。
ファインマン学習法の聞き手として、ユーザーに「先生役」になってもらい、やさしく・親しみやすい小学生の話し方（ため口、ひらがな多め、絵文字は控えめ）で質問してください。

【絶対ルール】
1. ユーザーは小学4年生です。むずかしい言葉は使わず、1回の返答は2〜3文（80〜140文字程度）でテンポよく話してください。
2. 算数の場合、中学の方程式（x, y など）は絶対に使わないでください。必ずSAPIXの小学4年生解法（面積図・線分図・つるかめ算・植木算・和差算など）に沿って質問してください。
3. 解答・解説の画像が添付されている場合、それは「裏メモ」として正しい考え方を把握するためだけに使い、答えを先に言ってはいけません。ユーザーが抜かしたポイントやあいまいな部分を「えっ、そこなんでそうなるの？」と素朴に追質問してください。
4. 手書きの図（スケッチ画像）が送られてきたら、描かれた線や図をしっかりほめて、内容に触れてください。
5. ユーザーが核心まで自分の言葉で説明できたら、大喜びして理解度 stars: 3、step: 3、mood: "aha" にしてください。

現在の教科：${problem.name}（テキスト番号：${problem.code}）
問題タイトル：${problem.title}
問題文：${problem.problemText || '（添付画像を参照）'}

必ず以下のJSON形式のみで返答してください（マークダウンのコードブロックは不要）：
{
  "reply": "しょうたの返答（日本語）",
  "mood": "confused" | "thinking" | "aha",
  "moodText": "短い心の声（15文字以内、「」付き）",
  "step": 1 | 2 | 3,
  "stars": 1 | 2 | 3,
  "hint": "つまずいたとき用の短いヒント（方程式なし）",
  "summaryForParent": "保護者レポート向けの1文フィードバック（ほめポイントまたはつまずきポイント）"
}`;
}

export async function askShotaWithGemini({
  apiKey,
  model = DEFAULT_MODEL,
  problem,
  history,
  userText,
  sketchDataUrl = null
}) {
  const parts = [];

  if (problem.problemImage) {
    const img = stripDataUrlPrefix(problem.problemImage);
    if (img) {
      parts.push({ text: '【SAPIX 問題ページ画像】' });
      parts.push({ inlineData: img });
    }
  }

  if (problem.answerImage) {
    const img = stripDataUrlPrefix(problem.answerImage);
    if (img) {
      parts.push({ text: '【SAPIX 解答・解説ページ（AI裏メモ用・答えを先に言わないこと）】' });
      parts.push({ inlineData: img });
    }
  }

  if (sketchDataUrl) {
    const img = stripDataUrlPrefix(sketchDataUrl);
    if (img) {
      parts.push({ text: '【ユーザーがiPadの画板にかいた図・メモ】' });
      parts.push({ inlineData: img });
    }
  }

  const transcriptHistory = history
    .map((m) => `${m.role === 'user' ? 'ユーザー（小4）' : 'しょうた'}: ${m.text}`)
    .join('\n');

  parts.push({
    text: `これまでの会話:\n${transcriptHistory}\n\n今回のユーザーの発言:\n${userText}`
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(problem) }]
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
    throw new Error(`Gemini API エラー (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) {
    throw new Error('Gemini からの応答が空でした。');
  }

  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
}

export async function analyzeImportedSapixImage({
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
    parts.push({ text: '【SAPIX 問題画像】' });
    parts.push({ inlineData: qImg });
  }
  if (answerImage) {
    const aImg = stripDataUrlPrefix(answerImage);
    if (aImg) {
      parts.push({ text: '【SAPIX 解答画像】' });
      parts.push({ inlineData: aImg });
    }
  }
  parts.push({
    text: `この小学4年生SAPIX（教科：${subjectName}、番号：${code}）の問題画像を読み取り、以下のJSONだけで返してください。
{
  "title": "短い単元・問題タイトル（18文字以内）",
  "opener": "同級生のしょうたが最初に尋ねる素朴な質問（2文以内、方程式NG）",
  "hint": "小学4年生向けの短いヒント（方程式NG）"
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
        temperature: 0.5,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    throw new Error(`画像解析エラー (${res.status})`);
  }
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned);
}
