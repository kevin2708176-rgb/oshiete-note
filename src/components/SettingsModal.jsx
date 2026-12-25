import React, { useState } from 'react';
import { X, KeyRound, Volume2, RotateCcw } from 'lucide-react';

export default function SettingsModal({
  open,
  onClose,
  apiKey,
  model,
  ttsEnabled,
  onSave,
  onResetDemo
}) {
  const [keyVal, setKeyVal] = useState(apiKey);
  const [modelVal, setModelVal] = useState(model);
  const [ttsVal, setTtsVal] = useState(ttsEnabled);

  if (!open) return null;

  const handleSave = () => {
    onSave({
      apiKey: keyVal.trim(),
      model: modelVal,
      ttsEnabled: ttsVal
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-sky-300 rounded-3xl w-full max-w-md p-5 space-y-4 card-cute">
        <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-800">⚙️ AI・音声のせってい</h3>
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

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
              Gemini API Key（空欄ならデモモードで動作）
            </span>
            <input
              type="password"
              value={keyVal}
              onChange={(e) => setKeyVal(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-3 py-2.5 rounded-2xl bg-slate-50 border-2 border-slate-200 font-mono text-slate-800 focus:outline-none focus:border-sky-400"
            />
            <span className="text-slate-400 block">
              Google AI Studio で取得したキーを入れると、撮ったSAPIX写真と手書き図を本物のAIが読んで対話します。
            </span>
          </label>

          <label className="block space-y-1">
            <span className="font-extrabold text-slate-700">使用モデル</span>
            <select
              value={modelVal}
              onChange={(e) => setModelVal(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 font-bold text-slate-800"
            >
              <option value="gemini-2.5-flash">gemini-2.5-flash（おすすめ・高速＆高精度）</option>
              <option value="gemini-2.5-pro">gemini-2.5-pro（むずかしい算数向け）</option>
            </select>
          </label>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-amber-50/70 border-2 border-amber-200 cursor-pointer">
            <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-amber-600" />
              しょうたの返事を声で読み上げる
            </span>
            <input
              type="checkbox"
              checked={ttsVal}
              onChange={(e) => setTtsVal(e.target.checked)}
              className="accent-amber-500 w-4 h-4"
            />
          </label>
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
