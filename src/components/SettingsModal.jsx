import React, { useEffect, useState } from 'react';
import { X, KeyRound, Volume2, RotateCcw, RefreshCw, ShieldCheck, Brain } from 'lucide-react';
import { CURATED_GEMINI_MODELS, testGeminiConnection } from '../services/gemini';
import { LIVE_VOICES } from '../services/geminiLive';

export default function SettingsModal({
  open,
  onClose,
  apiKey,
  ocrModel,
  chatModel,
  liveVoice,
  teacherVoice,
  availableModels,
  autoFallback,
  highAccuracy,
  ttsEnabled,
  onSave,
  onModelsUpdated,
  onResetDemo
}) {
  const [keyVal, setKeyVal] = useState(apiKey);
  const [ocrVal, setOcrVal] = useState(ocrModel);
  const [chatVal, setChatVal] = useState(chatModel);
  const [voiceVal, setVoiceVal] = useState(liveVoice || 'Puck');
  const [teacherVoiceVal, setTeacherVoiceVal] = useState(teacherVoice || 'Kore');
  const [customOcr, setCustomOcr] = useState('');
  const [customChat, setCustomChat] = useState('');
  const [fallbackVal, setFallbackVal] = useState(autoFallback);
  const [accuracyVal, setAccuracyVal] = useState(highAccuracy);
  const [ttsVal, setTtsVal] = useState(ttsEnabled);
  const [modelsList, setModelsList] = useState(availableModels?.length ? availableModels : CURATED_GEMINI_MODELS);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    if (open) {
      setKeyVal(apiKey);
      setOcrVal(ocrModel);
      setChatVal(chatModel);
      setVoiceVal(liveVoice || 'Puck');
      setTeacherVoiceVal(teacherVoice || 'Kore');
      setFallbackVal(autoFallback);
      setAccuracyVal(highAccuracy);
      setTtsVal(ttsEnabled);
      setModelsList(availableModels?.length ? availableModels : CURATED_GEMINI_MODELS);
      setTestResult(null);
    }
  }, [open, apiKey, ocrModel, chatModel, liveVoice, teacherVoice, availableModels, autoFallback, highAccuracy, ttsEnabled]);

  if (!open) return null;

  const handleTestAndRefresh = async () => {
    const trimmed = keyVal.trim();
    if (!trimmed) {
      setTestResult({ ok: false, message: '先に Gemini API Key を入力してください。' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const targetOcr = customOcr.trim() || ocrVal;
      const res = await testGeminiConnection(trimmed, targetOcr);
      if (res.models && res.models.length > 0) {
        setModelsList(res.models);
        if (onModelsUpdated) onModelsUpdated(res.models);

        // If current selected model is not in the live list, auto-pick top Pro & top Flash
        const ids = res.models.map((m) => m.id);
        if (!ids.includes(ocrVal)) {
          const topPro = res.models.find((m) => m.tier === 'pro') || res.models[0];
          if (topPro) setOcrVal(topPro.id);
        }
        if (!ids.includes(chatVal)) {
          const topFlash = res.models.find((m) => m.tier === 'flash') || res.models[0];
          if (topFlash) setChatVal(topFlash.id);
        }
      }

      if (res.ok) {
        setTestResult({
          ok: true,
          message: `✅ 接続OK！（${res.testedModel} で応答確認・利用可能モデル ${res.models.length} 件を取得しました）`
        });
      } else {
        setTestResult({
          ok: false,
          message: `⚠️ ${res.testedModel} は利用できませんでした（${res.error}）。上の最新モデル一覧から別のモデルを選んでください！`
        });
      }
    } catch (err) {
      setTestResult({ ok: false, message: `⚠️ ${err.message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave({
      apiKey: keyVal.trim(),
      ocrModel: customOcr.trim() || ocrVal,
      chatModel: customChat.trim() || chatVal,
      liveVoice: voiceVal,
      teacherVoice: teacherVoiceVal,
      autoFallback: fallbackVal,
      highAccuracy: accuracyVal,
      ttsEnabled: ttsVal
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-sky-300 rounded-3xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto card-cute">
        <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-800">⚙️ Gemini モデル・音声のせってい</h3>
            <p className="text-xs text-slate-500">APIキーはお使いのiPad内だけに保存されます</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5 text-xs">
          {/* API Key + Live Test Button */}
          <div className="space-y-1.5">
            <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
              Gemini API Key（空欄ならデモモード）
            </span>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={keyVal}
                onChange={(e) => setKeyVal(e.target.value)}
                placeholder="AIzaSy..."
                className="flex-1 min-w-0 px-3 py-2.5 rounded-2xl bg-slate-50 border-2 border-slate-200 font-mono text-slate-800 focus:outline-none focus:border-sky-400"
              />
              <button
                type="button"
                disabled={testing}
                onClick={handleTestAndRefresh}
                className="btn-pop px-3 py-2.5 rounded-2xl text-white font-extrabold border-b-4 flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', borderColor: '#4338ca' }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                {testing ? '確認中…' : 'Key診断＆取得'}
              </button>
            </div>
            {testResult && (
              <div
                className={`p-2.5 rounded-xl border-2 font-bold leading-relaxed ${
                  testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-300 text-amber-800'
                }`}
              >
                {testResult.message}
              </div>
            )}
          </div>

          {/* Dual Model Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-sky-50/50 border-2 border-sky-200 space-y-2">
              <div className="font-extrabold text-sky-800">📸 プリント読取・算数用（高階推奨）</div>
              <select
                value={ocrVal}
                onChange={(e) => setOcrVal(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-white border-2 border-sky-200 font-bold text-slate-800"
              >
                {!modelsList.some((m) => m.id === ocrVal) && (
                  <option value={ocrVal}>{ocrVal}（現在の設定）</option>
                )}
                {modelsList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.tier === 'pro' ? '⭐ ' : '⚡ '}
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customOcr}
                onChange={(e) => setCustomOcr(e.target.value)}
                placeholder="手動でモデルID指定（任意）"
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-mono text-slate-700"
              />
            </div>

            <div className="p-3 rounded-2xl bg-indigo-50/50 border-2 border-indigo-200 space-y-2">
              <div className="font-extrabold text-indigo-800">💬 しょうた会話・音声用（高速推奨）</div>
              <select
                value={chatVal}
                onChange={(e) => setChatVal(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-white border-2 border-indigo-200 font-bold text-slate-800"
              >
                {!modelsList.some((m) => m.id === chatVal) && (
                  <option value={chatVal}>{chatVal}（現在の設定）</option>
                )}
                {modelsList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.tier === 'pro' ? '⭐ ' : '⚡ '}
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customChat}
                onChange={(e) => setCustomChat(e.target.value)}
                placeholder="手動でモデルID指定（任意）"
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-mono text-slate-700"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2">
            <label className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50/60 border-2 border-emerald-200 cursor-pointer">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                自動フォールバック（404/429時に使えるモデルへ自動切替）
              </span>
              <input
                type="checkbox"
                checked={fallbackVal}
                onChange={(e) => setFallbackVal(e.target.checked)}
                className="accent-emerald-500 w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-purple-50/60 border-2 border-purple-200 cursor-pointer">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-purple-600" />
                高精度・思考モード（写真読取と算数の正確さ優先）
              </span>
              <input
                type="checkbox"
                checked={accuracyVal}
                onChange={(e) => setAccuracyVal(e.target.checked)}
                className="accent-purple-500 w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-2xl bg-amber-50/70 border-2 border-amber-200 cursor-pointer">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-amber-600" />
                テキスト会話時の読み上げ（ブラウザ音声）
              </span>
              <input
                type="checkbox"
                checked={ttsVal}
                onChange={(e) => setTtsVal(e.target.checked)}
                className="accent-amber-500 w-4 h-4 shrink-0"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-orange-50/70 border-2 border-orange-200 space-y-1.5">
                <div className="font-extrabold text-orange-800">👦 しょうたの声（Live）</div>
                <select
                  value={voiceVal}
                  onChange={(e) => setVoiceVal(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-white border-2 border-orange-200 font-bold text-slate-800"
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="p-3 rounded-2xl bg-teal-50/70 border-2 border-teal-200 space-y-1.5">
                <div className="font-extrabold text-teal-800">👩‍🏫 せんせいの声（Live）</div>
                <select
                  value={teacherVoiceVal}
                  onChange={(e) => setTeacherVoiceVal(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-white border-2 border-teal-200 font-bold text-slate-800"
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t-2 border-dashed border-slate-200">
          <button
            type="button"
            onClick={() => {
              onResetDemo();
              onClose();
            }}
            className="px-3 py-2 rounded-xl border-2 border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            デモを初期化
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-2xl border-2 border-slate-200 text-xs font-extrabold text-slate-600"
            >
              とじる
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="btn-pop px-4 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4"
              style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', borderColor: '#4338ca' }}
            >
              保存する
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
