import React, { useState } from 'react';
import { X, Camera, FileImage, Sparkles } from 'lucide-react';
import { analyzeImportedSapixImage } from '../services/gemini';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function ImportModal({ open, onClose, onImport, apiKey, model }) {
  const [mode, setMode] = useState('camera');
  const [subject, setSubject] = useState('math');
  const [code, setCode] = useState('41B-15');
  const [noEquation, setNoEquation] = useState(true);
  const [qFileName, setQFileName] = useState('');
  const [aFileName, setAFileName] = useState('');
  const [qDataUrl, setQDataUrl] = useState(null);
  const [aDataUrl, setADataUrl] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const subjectLabels = { math: '算数', japanese: '国語', science: '理科', social: '社会' };

  const handleQuestionFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQFileName(file.name);
    if (file.type.startsWith('image/')) {
      const url = await readFileAsDataUrl(file);
      setQDataUrl(url);
    } else {
      setQDataUrl(null);
    }
  };

  const handleAnswerFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAFileName(file.name);
    if (file.type.startsWith('image/')) {
      const url = await readFileAsDataUrl(file);
      setADataUrl(url);
    } else {
      setADataUrl(null);
    }
  };

  const handleConfirm = async () => {
    setLoading(true);
    let aiMeta = null;
    if (apiKey && qDataUrl) {
      try {
        aiMeta = await analyzeImportedSapixImage({
          apiKey,
          model,
          problemImage: qDataUrl,
          answerImage: aDataUrl,
          subjectName: subjectLabels[subject],
          code: code.trim() || '41B-15'
        });
      } catch {
        // Fallback gracefully if Gemini image parse fails
      }
    }
    setLoading(false);
    onImport({
      subject,
      code: code.trim() || '41B-15',
      noEquation,
      problemImage: qDataUrl,
      answerImage: aDataUrl,
      aiMeta
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-indigo-300 rounded-3xl w-full max-w-xl p-4 sm:p-5 space-y-4 max-h-[90vh] overflow-y-auto card-cute">
        <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-800">📷 SAPIX 小4プリントをとりこむ</h3>
            <p className="text-xs text-slate-500">ご自宅の紙テキストをプライベート保存（外部共有されません）</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 flex items-center justify-center hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
            カメラ撮影＆トリミング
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
            PDF / 画像ファイル読込
          </button>
        </div>

        {/* Two-Slot Upload */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/40 space-y-2">
            <div className="font-extrabold flex items-center justify-between text-slate-800">
              <span>① 問題ページ（必須）</span>
              <span className={qFileName ? 'text-emerald-600' : 'text-slate-400'}>
                {qFileName ? `✓ ${qFileName.slice(0, 12)}` : '未選択'}
              </span>
            </div>
            <p className="text-slate-500">
              {mode === 'camera'
                ? 'iPadカメラでB4プリントの1問だけを撮影します。'
                : 'スキャン済みの写真やPDFから問題を選びます。'}
            </p>
            <label className="btn-pop block text-center py-2 px-3 rounded-xl bg-white border-2 border-sky-200 font-extrabold text-sky-700 cursor-pointer hover:bg-sky-50">
              <span>{mode === 'camera' ? '📷 カメラで撮影する' : '📄 画像 / PDFを選ぶ'}</span>
              <input
                type="file"
                accept={mode === 'camera' ? 'image/*' : 'image/*,.pdf'}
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
            <p className="text-slate-500">AIの裏メモ用。SAPIX解法に100%合わせます。</p>
            <label className="btn-pop block text-center py-2 px-3 rounded-xl bg-white border-2 border-emerald-200 font-extrabold text-emerald-700 cursor-pointer hover:bg-emerald-50">
              <span>解答ページを撮る / 選ぶ</span>
              <input
                type="file"
                accept={mode === 'camera' ? 'image/*' : 'image/*,.pdf'}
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
            <span className="text-slate-500 font-bold">テキスト番号</span>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 text-slate-800 font-mono font-bold"
            />
          </label>
        </div>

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
            disabled={loading}
            onClick={handleConfirm}
            className="btn-pop px-4 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4 flex items-center gap-1.5 disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderColor: '#4f46e5' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? '画像を読みとり中…' : 'この問題で学習をはじめる！'}
          </button>
        </div>
      </div>
    </div>
  );
}
