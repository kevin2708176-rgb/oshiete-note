import React, { useState } from 'react';
import { X, Camera, FileImage, Sparkles, KeyRound, Image as ImageIcon } from 'lucide-react';
import { analyzeImportedSapixPage, CURATED_GEMINI_MODELS } from '../services/gemini';
import { optimizeImageFileToJpeg } from '../services/imageUtils';

export default function ImportModal({
  open,
  onClose,
  onImport,
  grade = 4,
  apiKey,
  ocrModel,
  availableModels,
  autoFallback,
  highAccuracy,
  onOcrModelChange,
  onOpenSettings,
  onToast
}) {
  const [mode, setMode] = useState('camera');
  const [subject, setSubject] = useState('math');
  const [code, setCode] = useState(`${grade}10-15`);
  const [noEquation, setNoEquation] = useState(true);
  const [qFileName, setQFileName] = useState('');
  const [aFileName, setAFileName] = useState('');
  const [qDataUrl, setQDataUrl] = useState(null);
  const [aDataUrl, setADataUrl] = useState(null);
  const [optimizing, setOptimizing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const subjectLabels = { math: '算数', japanese: '国語', science: '理科', social: '社会' };
  const modelList = availableModels?.length ? availableModels : CURATED_GEMINI_MODELS;

  const handleQuestionFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setQFileName(file.name);
    setOptimizing(true);
    try {
      const res = await optimizeImageFileToJpeg(file, 1600, 0.86);
      setQDataUrl(res.dataUrl);
    } catch {
      setErrorMsg('画像の読み込みに失敗しました。別の写真をお試しください。');
    } finally {
      setOptimizing(false);
    }
  };

  const handleAnswerFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAFileName(file.name);
    try {
      const res = await optimizeImageFileToJpeg(file, 1600, 0.84);
      setADataUrl(res.dataUrl);
    } catch {
      // ignore
    }
  };

  const handleStartWithOriginalOnly = () => {
    const fallbackPage = {
      detectedCode: code.trim() || '41B-15',
      questions: [
        {
          label: '写真問題',
          title: `${code.trim() || '41B-15'} とりこんだプリント`,
          formattedHtml:
            '下の <mark>「元のプリント写真を見る」</mark> をひらいて問題を見ながら、しょうたに自分の言葉で説明してみよう！',
          questionHtml: '手書きノートを全画面でひらいて図をかきながら説明もできるよ！',
          conditions: ['原図のまま学習モード'],
          plainText: '添付されたSAPIXプリントの写真を見て学習します。',
          opener: `ねえ、${code.trim() || '41B-15'}のこの問題、どうやって考えたらいいの？図をかきながら教えて！`,
          hints: [
            '【レベル1・考え方の入り口】問題に出てくる大事な数字や言葉に印をつけてみよう！',
            '【レベル2・かく図とキーワード】手書きノートを全画面でひらいて、線分図や表に整理してみよう！',
            '【レベル3・最初の一言】「まず最初にわかることは…」から話し始めてみよう！'
          ]
        }
      ]
    };
    onImport({
      subject,
      code: code.trim() || '41B-15',
      noEquation,
      originalImage: qDataUrl,
      answerImage: aDataUrl,
      parsedPage: fallbackPage
    });
    onClose();
  };

  const handleConfirm = async () => {
    setErrorMsg('');
    setLoading(true);
    let parsedPage = null;

    if (apiKey && qDataUrl) {
      try {
        const result = await analyzeImportedSapixPage({
          apiKey,
          model: ocrModel,
          grade,
          autoFallback,
          highAccuracy,
          problemImage: qDataUrl,
          answerImage: aDataUrl,
          subjectName: subjectLabels[subject],
          code: code.trim() || `${grade}10-15`
        });
        parsedPage = result.parsed;
        if (result.fallbackFrom) {
          onOcrModelChange(result.usedModel);
          onToast(`✨ モデルを自動で ${result.usedModel} に切り替えて読み取りました！`);
        }
      } catch (err) {
        setLoading(false);
        setErrorMsg(err.message);
        return;
      }
    } else if (!apiKey && qDataUrl) {
      await new Promise((r) => setTimeout(r, 420));
      parsedPage = {
        detectedCode: code.trim() || '41B-15',
        questions: [
          {
            label: '問1',
            title: '（デモ）写真の1問目を自動再レイアウト',
            formattedHtml:
              '※現在はデモモードです。右上の設定から <mark>Gemini APIキー</mark> を入れると、撮ったSAPIXプリントの文字を本物のAIが自動で読み取って <mark>問1・問2・問3</mark> に分けて大きく表示します！',
            questionHtml: '下の「元のプリント写真を見る」から撮影した画像も確認できます。',
            conditions: ['B4ページ丸ごと撮影OK', '難字にふりがな自動付与'],
            plainText: 'デモモード：APIキーを入れると撮影したSAPIX問題を自動で読み取ります。',
            opener: '写真ありがとう！APIキーを入れると、ぼくがこのプリントの問題をぜんぶ読み取って質問できるようになるよ！',
            hints: [
              '【レベル1】まずは問題に出てくる大事な数字に丸をつけてみよう！',
              '【レベル2】手書きノートを全画面で開いて、線分図や面積図をかいてみよう！',
              '【レベル3】「まず最初にわかることは…」から話し始めてみよう！'
            ]
          },
          {
            label: '問2',
            title: '（デモ）2問目もワンタップで切り替え',
            formattedHtml:
              '1枚のB4プリントに複数のもんだいがあるときは、こんなふうに <mark>問1 / 問2 / 問3</mark> のボタンが自動で出てきます。',
            questionHtml: '1問ずつ大きく表示して、集中して説明しよう！',
            conditions: ['複数問題の自動分割'],
            plainText: '2問目のデモ表示です。',
            opener: '問2もいっしょにやってみよう！どうやって考えたらいい？',
            hints: [
              '【レベル1】問1と似ているところを探してみよう！',
              '【レベル2】条件をメモに書き出してみよう！',
              '【レベル3】「問1と同じように考えると…」と話してみよう！'
            ]
          }
        ]
      };
    }

    setLoading(false);
    onImport({
      subject,
      code: parsedPage?.detectedCode || code.trim() || '41B-15',
      noEquation,
      originalImage: qDataUrl,
      answerImage: aDataUrl,
      parsedPage
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-indigo-300 rounded-3xl w-full max-w-xl p-4 sm:p-5 space-y-4 max-h-[90vh] overflow-y-auto card-cute">
        <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-800">
              📷 SAPIX 小{grade} B4プリントを撮影＆永久保存
            </h3>
            <p className="text-xs text-slate-500">
              iPadに自動保存され、更新しても消えません。Geminiが「問1・問2…」に大きく整えます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 flex items-center justify-center hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Prominent API Key Status + Quick Model Selector */}
        {apiKey ? (
          <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-xs space-y-2">
            <div className="font-extrabold text-emerald-700 flex items-center justify-between">
              <span>✨ Gemini 真AIモード（自動フォールバック {autoFallback ? 'ON' : 'OFF'}）</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="underline text-emerald-700 font-bold"
              >
                一覧を更新
              </button>
            </div>
            <label className="flex items-center gap-2">
              <span className="font-bold text-slate-600 shrink-0">読取モデル：</span>
              <select
                value={ocrModel}
                onChange={(e) => onOcrModelChange(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white border border-emerald-300 font-bold text-slate-800"
              >
                {!modelList.some((m) => m.id === ocrModel) && (
                  <option value={ocrModel}>{ocrModel}</option>
                )}
                {modelList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.tier === 'pro' ? '⭐ ' : '⚡ '}
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50 border-2 border-amber-300 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-amber-800">⚠️ 現在デモモード（APIキー未設定）</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="px-2.5 py-1 rounded-xl bg-amber-400 text-amber-950 font-extrabold flex items-center gap-1"
            >
              <KeyRound className="w-3.5 h-3.5" />
              APIキーを設定する
            </button>
          </div>
        )}

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setMode('camera')}
            className={`py-2.5 px-3 rounded-2xl border-2 font-extrabold flex items-center justify-center gap-1.5 ${
              mode === 'camera' ? 'text-white border-transparent shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
            style={mode === 'camera' ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
          >
            <Camera className="w-4 h-4" />
            iPadカメラでページ撮影
          </button>
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`py-2.5 px-3 rounded-2xl border-2 font-extrabold flex items-center justify-center gap-1.5 ${
              mode === 'file' ? 'text-white border-transparent shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
            style={mode === 'file' ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
          >
            <FileImage className="w-4 h-4" />
            写真ライブラリ / ファイル
          </button>
        </div>

        {/* Two-Slot Upload */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/40 space-y-2">
            <div className="font-extrabold flex items-center justify-between text-slate-800">
              <span>① 問題ページ（必須）</span>
              <span className={qFileName ? 'text-emerald-600' : 'text-slate-400'}>
                {optimizing ? '最適化中…' : qFileName ? '✓ JPEG最適化済' : '未選択'}
              </span>
            </div>
            <p className="text-slate-500">B4全体でも1問だけでもOK！HEIC/大画像も自動で軽くて鮮明に変換します。</p>
            <label className="btn-pop block text-center py-2 px-3 rounded-xl bg-white border-2 border-sky-200 font-extrabold text-sky-700 cursor-pointer hover:bg-sky-50">
              <span>{mode === 'camera' ? '📷 カメラで撮影する' : '📄 写真を選ぶ'}</span>
              <input
                type="file"
                accept="image/*"
                capture={mode === 'camera' ? 'environment' : undefined}
                onChange={handleQuestionFile}
                className="hidden"
              />
            </label>
            {qDataUrl && (
              <img src={qDataUrl} alt="問題プレビュー" className="w-full h-24 object-cover rounded-xl border border-sky-200" />
            )}
          </div>

          <div className="p-3.5 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 space-y-2">
            <div className="font-extrabold flex items-center justify-between text-slate-800">
              <span>② 解答・解説（任意）</span>
              <span className="text-emerald-600">{aFileName ? '✓ 読込済' : 'おすすめ'}</span>
            </div>
            <p className="text-slate-500">AIの裏メモ用。SAPIX小4解法＆的確な3段階ヒントを作ります。</p>
            <label className="btn-pop block text-center py-2 px-3 rounded-xl bg-white border-2 border-emerald-200 font-extrabold text-emerald-700 cursor-pointer hover:bg-emerald-50">
              <span>解答ページを撮る / 選ぶ</span>
              <input
                type="file"
                accept="image/*"
                capture={mode === 'camera' ? 'environment' : undefined}
                onChange={handleAnswerFile}
                className="hidden"
              />
            </label>
            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-slate-700">
              <input
                type="checkbox"
                checked={noEquation}
                onChange={(e) => setNoEquation(e.target.checked)}
                className="accent-emerald-500 w-4 h-4"
              />
              <span className="font-bold">方程式NG・小4解法モード</span>
            </label>
          </div>
        </div>

        {/* Metadata */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500 font-bold">教科</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 font-bold text-slate-800"
            >
              <option value="math">📐 算数</option>
              <option value="japanese">📖 国語</option>
              <option value="science">🔬 理科</option>
              <option value="social">🗺️ 社会</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500 font-bold">テキスト番号（自動認識可）</span>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 text-slate-800 font-mono font-bold"
            />
          </label>
        </div>

        {/* Error Banner + Fallback "Start with Original Photo" */}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs space-y-2.5">
            <div className="font-bold text-rose-700 leading-relaxed">⚠️ 読み取りエラー：{errorMsg}</div>
            <div className="flex flex-wrap items-center gap-2">
              {qDataUrl && (
                <button
                  type="button"
                  onClick={handleStartWithOriginalOnly}
                  className="btn-pop px-3 py-1.5 rounded-xl bg-sky-600 text-white font-extrabold flex items-center gap-1"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  元の写真のまま学習をはじめる
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="px-3 py-1.5 rounded-xl bg-white border border-rose-300 text-rose-700 font-extrabold"
              >
                設定でKey診断＆モデル変更
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t-2 border-dashed border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs font-extrabold text-slate-600"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={loading || optimizing}
            onClick={handleConfirm}
            className="btn-pop px-4 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4 flex items-center gap-1.5 disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderColor: '#4f46e5' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? `${ocrModel} で読み取り中…` : '読み取って大きく表示する！'}
          </button>
        </div>
      </div>
    </div>
  );
}
