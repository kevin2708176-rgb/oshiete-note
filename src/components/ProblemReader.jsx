import React, { useState } from 'react';
import {
  Maximize2,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  ZoomOut,
  Image as ImageIcon,
  FolderOpen,
  Sparkles,
  Dices,
  Trash2
} from 'lucide-react';
import { SUBJECT_META } from '../data/sapixGrades';

export default function ProblemReader({
  grade,
  subject,
  activeQuestion,
  activeQuestionIndex,
  onSelectQuestion,
  savedSketchUrl,
  onOpenSketchpad,
  savedPrints = [],
  onLoadSavedPrint,
  onDeleteSavedPrint,
  generatingProblem,
  onGenerateProblem
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [zoom, setZoom] = useState(1);

  return (
    <div
      className="bg-white border-2 rounded-3xl p-4 sm:p-5 flex flex-col gap-3.5 min-w-0 card-cute"
      style={{ borderColor: subject.border }}
    >
      {/* Header + Tag */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-dashed border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-xs font-extrabold px-2.5 py-1 rounded-xl text-white shrink-0 shadow-sm"
            style={{ background: subject.grad }}
          >
            {subject.emoji} {subject.tag}
          </span>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-800 truncate">
            {activeQuestion.title}
          </h2>
        </div>
        <span
          className="text-xs px-2.5 py-0.5 rounded-full font-extrabold shrink-0"
          style={{ background: subject.softBg, color: subject.textAccent }}
        >
          {activeQuestion.timeGuide || 'めやす：3分'}
        </span>
      </div>

      {/* Action Strip: Saved Prints Library + AI Variant + AI New Problem */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setShowLibrary((v) => !v)}
          className={`btn-pop px-3 py-1.5 rounded-xl border-2 font-extrabold flex items-center gap-1.5 transition ${
            showLibrary
              ? 'bg-indigo-600 text-white border-indigo-700'
              : 'bg-indigo-50/70 text-indigo-800 border-indigo-200 hover:bg-indigo-100/70'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>保存したプリント ({savedPrints.length})</span>
        </button>

        <button
          type="button"
          disabled={Boolean(generatingProblem)}
          onClick={() => onGenerateProblem('variant')}
          className="btn-pop px-3 py-1.5 rounded-xl bg-amber-50 border-2 border-amber-300 text-amber-900 font-extrabold flex items-center gap-1 hover:bg-amber-100/80 disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
          <span>{generatingProblem === 'variant' ? '類題を作成中…' : '類題をつくる'}</span>
        </button>

        <button
          type="button"
          disabled={Boolean(generatingProblem)}
          onClick={() => onGenerateProblem('new')}
          className="btn-pop px-3 py-1.5 rounded-xl bg-sky-50 border-2 border-sky-200 text-sky-800 font-extrabold flex items-center gap-1 hover:bg-sky-100/80 disabled:opacity-50"
        >
          <Dices className="w-3.5 h-3.5 text-sky-600" />
          <span>{generatingProblem === 'new' ? '新問題を作成中…' : `小${grade}の新しい問題`}</span>
        </button>
      </div>

      {/* Saved Prints Drawer (IndexedDB Persistent Library) */}
      {showLibrary && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between font-extrabold text-indigo-900">
            <span>📂 iPadに永久保存されたSAPIXプリント</span>
            <button type="button" onClick={() => setShowLibrary(false)} className="text-indigo-600">
              とじる
            </button>
          </div>

          {savedPrints.length === 0 ? (
            <div className="py-3 text-center text-slate-500 font-medium">
              まだ保存されたプリントがありません。右上の「📷 教材をとりこむ」から撮影すると、ここに自動保存されます！
            </div>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {savedPrints.map((item) => {
                const sm = SUBJECT_META[item.subject] || SUBJECT_META.math;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-indigo-200/80"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSavedPrint(item);
                        setShowLibrary(false);
                      }}
                      className="flex-1 min-w-0 text-left flex items-center gap-2 hover:opacity-80"
                    >
                      <span
                        className="px-2 py-0.5 rounded-lg text-white font-extrabold shrink-0"
                        style={{ background: sm.grad }}
                      >
                        小{item.grade || 4} {sm.name}
                      </span>
                      <span className="font-mono font-extrabold text-slate-700 shrink-0">{item.code}</span>
                      <span className="font-bold text-slate-600 truncate">
                        {item.questions?.[0]?.title || 'とりこんだ問題'}（{item.questions?.length || 1}問）
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedPrint(item.id)}
                      title="削除"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Multi-Question Switcher */}
      {subject.questions.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-xs font-extrabold text-slate-400 shrink-0 mr-1">ページ内の問題：</span>
          {subject.questions.map((q, idx) => {
            const active = idx === activeQuestionIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectQuestion(idx)}
                className={`btn-pop px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition whitespace-nowrap ${
                  active
                    ? 'text-white border-transparent shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
                style={active ? { background: subject.grad } : {}}
              >
                {q.label || `問${idx + 1}`}：{q.title.slice(0, 10)}
              </button>
            );
          })}
        </div>
      )}

      {/* Re-typeset Big Readable Problem Card */}
      <div className="rounded-2xl border-2 border-sky-200 bg-[#fbfdff] p-4 sm:p-5 space-y-4">
        <div className="text-xs font-bold text-slate-400 flex items-center justify-between">
          <span>{activeQuestion.meta || `${subject.code} ${activeQuestion.label}`}</span>
          <span>✨ 小{grade}向け・見やすく再レイアウト</span>
        </div>

        <div
          className="problem-readable text-base sm:text-lg leading-[2.05] font-bold text-slate-800"
          dangerouslySetInnerHTML={{ __html: activeQuestion.formattedHtml }}
        />

        {activeQuestion.questionHtml && (
          <div
            className="problem-readable p-3.5 rounded-2xl border-2 text-base sm:text-lg leading-[1.95] font-extrabold"
            style={{
              background: subject.softBg,
              borderColor: subject.border,
              color: subject.textAccent
            }}
            dangerouslySetInnerHTML={{ __html: activeQuestion.questionHtml }}
          />
        )}

        {activeQuestion.conditions && activeQuestion.conditions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {activeQuestion.conditions.map((c, idx) => (
              <span
                key={idx}
                className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-white border-2 border-slate-200 text-slate-700"
              >
                📌 {c}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible & Zoomable Original B4 Photo Viewer */}
      {subject.originalImage && (
        <div className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-extrabold text-slate-700 hover:bg-slate-100/70 transition"
          >
            <span className="flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-sky-500" />
              元のプリント写真を見る（図・グラフ・回路図の確認）
            </span>
            {showOriginal ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showOriginal && (
            <div className="p-3 border-t-2 border-dashed border-slate-200 space-y-2 bg-white">
              <div className="flex items-center justify-end gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold flex items-center gap-1"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                  縮小
                </button>
                <span className="font-mono font-bold text-slate-500">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold flex items-center gap-1"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  拡大
                </button>
              </div>
              <div className="overflow-auto max-h-72 rounded-xl border border-slate-200 bg-slate-50 p-1">
                <img
                  src={subject.originalImage}
                  alt="元のSAPIXプリント"
                  style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
                  className="rounded-lg transition-all"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prominent Dedicated Full-Screen Handwriting Launcher */}
      <div className="p-3.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {savedSketchUrl ? (
            <img
              src={savedSketchUrl}
              alt="手書きメモ"
              className="w-16 h-12 object-cover rounded-xl border-2 border-sky-300 bg-white shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-white border-2 border-sky-200 flex items-center justify-center text-xl shrink-0">
              ✏️
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-800">手書きノート（全画面方眼ボード）</div>
            <div className="text-xs text-slate-500">
              {savedSketchUrl
                ? '図が保存されています。タップして続きをかく・全画面で編集'
                : 'Apple Pencil で線分図・面積図を大きくかいて、話しながら説明しよう！'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSketchpad}
          className="btn-pop px-4 py-2.5 rounded-2xl text-white text-xs sm:text-sm font-extrabold border-b-4 flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg,#0ea5e9,#38bdf8)', borderColor: '#0284c7' }}
        >
          <Maximize2 className="w-4 h-4" />
          手書きノートを開く
        </button>
      </div>
    </div>
  );
}
