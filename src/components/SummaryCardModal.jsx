import React from 'react';
import { X, CheckCircle2, Sparkles, BookMarked } from 'lucide-react';

export default function SummaryCardModal({ open, loading, summary, subject, question, onSave, onClose }) {
  if (!open) return null;

  const stars = summary?.stars || 3;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border-2 border-amber-300 rounded-3xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto card-cute">
        <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">📝</span>
            <div>
              <h3 className="text-base font-extrabold text-slate-800">今日まとめカード</h3>
              <p className="text-xs text-slate-500">
                {subject.code}｜{question.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 animate-bounce">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="text-sm font-extrabold text-slate-700">
              しょうたとの会話から要点をまとめているよ…
            </div>
          </div>
        ) : summary ? (
          <div className="space-y-3.5 text-xs sm:text-sm">
            {/* Star Rating Banner */}
            <div className="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200 flex items-center justify-between">
              <span className="font-extrabold text-amber-900">今日の説明レベル</span>
              <span className="text-xl tracking-wider text-amber-500">
                {'★'.repeat(stars)}
                {'☆'.repeat(3 - stars)}
              </span>
            </div>

            {/* 3 Key Points */}
            <div className="p-3.5 rounded-2xl bg-sky-50/70 border-2 border-sky-200 space-y-2">
              <div className="text-xs font-extrabold text-sky-800 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 text-sky-600" />
                今日説明できた要点
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-slate-800">
                {(summary.keyPoints || []).map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-500 text-white text-xs font-extrabold shrink-0">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Hesitation / Review Point */}
            {summary.hesitationPoint && (
              <div className="p-3.5 rounded-2xl bg-orange-50/70 border-2 border-orange-200 space-y-1">
                <div className="text-xs font-extrabold text-orange-800">💡 ちょっと迷った・見直しポイント</div>
                <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                  {summary.hesitationPoint}
                </p>
              </div>
            )}

            {/* Parent Note */}
            {summary.parentNote && (
              <div className="p-3 rounded-2xl bg-emerald-50/60 border-2 border-emerald-200 space-y-1">
                <div className="text-xs font-extrabold text-emerald-800">👏 保護者レポート向けメモ</div>
                <p className="text-xs text-slate-600 leading-relaxed">{summary.parentNote}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t-2 border-dashed border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs font-extrabold text-slate-600"
              >
                保存せずとじる
              </button>
              <button
                type="button"
                onClick={() => {
                  onSave(summary);
                  onClose();
                }}
                className="btn-pop px-4 py-2.5 rounded-2xl text-white text-xs font-extrabold border-b-4 flex items-center gap-1.5"
                style={{ background: 'linear-gradient(135deg,#10b981,#059669)', borderColor: '#047857' }}
              >
                <BookMarked className="w-4 h-4" />
                復習ノート＆保護者レポートに保存
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
