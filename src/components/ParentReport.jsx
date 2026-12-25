import React, { useState } from 'react';
import { speakJapanese, stopSpeaking } from '../services/speech';

export default function ParentReport({ reviewItems, dailyDone, onToast }) {
  const [playingHighlight, setPlayingHighlight] = useState(false);

  const totalMastered = reviewItems.filter((r) => r.stars === 3).length;
  const masterRate = reviewItems.length ? Math.round((totalMastered / reviewItems.length) * 100) : 0;

  const subjectStats = [
    { id: 'math', label: '📐 算数（41B-14 つるかめ算）', grad: 'linear-gradient(90deg,#38bdf8,#0284c7)' },
    { id: 'science', label: '🔬 理科（430-14 乾電池と豆電球）', grad: 'linear-gradient(90deg,#34d399,#059669)' },
    { id: 'social', label: '🗺️ 社会（440-14 日本の米づくり）', grad: 'linear-gradient(90deg,#fbbf24,#f97316)' },
    { id: 'japanese', label: '📖 国語（42B-14 物語の記述）', grad: 'linear-gradient(90deg,#fb7185,#e11d48)' }
  ].map((s) => {
    const subItems = reviewItems.filter((r) => r.subject === s.id);
    const done3 = subItems.filter((r) => r.stars === 3).length;
    const pct = subItems.length ? Math.max(20, Math.round((done3 / subItems.length) * 100)) : 50;
    return { ...s, count: subItems.length, done3, pct };
  });

  const bestItem = reviewItems.find((r) => r.stars === 3) || reviewItems[0];
  const weakItem = reviewItems.find((r) => r.stars <= 2);

  const toggleHighlight = () => {
    if (playingHighlight) {
      stopSpeaking();
      setPlayingHighlight(false);
      return;
    }
    setPlayingHighlight(true);
    if (bestItem) {
      speakJapanese(bestItem.transcript, true);
      onToast(`🎧 「${bestItem.code} ${bestItem.title}」のハイライトを再生中`);
    }
    setTimeout(() => setPlayingHighlight(false), 4500);
  };

  return (
    <section className="space-y-3.5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border-2 border-sky-200 rounded-3xl p-4 space-y-1 card-cute">
          <div className="text-xs font-bold text-slate-500">🏆 今週の説明クリア数</div>
          <div className="text-2xl font-extrabold tabular-nums text-sky-600">{8 + dailyDone} 問</div>
          <div className="text-xs font-bold text-emerald-600">先週より +3問（毎日コツコツ 5日目！）</div>
        </div>
        <div className="bg-white border-2 border-amber-200 rounded-3xl p-4 space-y-1 card-cute">
          <div className="text-xs font-bold text-slate-500">⏱️ 1問あたりの説明時間</div>
          <div className="text-2xl font-extrabold tabular-nums text-amber-600">3分 15秒</div>
          <div className="text-xs text-slate-500">小4の集中力にぴったりな長さです</div>
        </div>
        <div className="bg-white border-2 border-emerald-200 rounded-3xl p-4 space-y-1 card-cute">
          <div className="text-xs font-bold text-slate-500">⭐ ★3（自分の言葉で説明）率</div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600">{masterRate}%</div>
          <div className="text-xs text-slate-500">
            マンスリー前に残り {reviewItems.length - totalMastered} 問を聞き返し推奨
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Subject Mastery Bars */}
        <div className="lg:col-span-5 bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-3.5 card-cute">
          <h3 className="text-sm font-extrabold text-slate-800">📚 教科別の言語化レベル（小4・今週）</h3>
          <div className="space-y-3.5 text-xs">
            {subjectStats.map((s) => (
              <div key={s.id} className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-extrabold text-slate-700">{s.label}</span>
                  <span className="tabular-nums font-bold text-slate-500">
                    {s.count}問中 {s.done3}問 ★3
                  </span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 overflow-hidden p-0.5 border border-slate-200">
                  <div className="h-full rounded-full transition-all" style={{ width: `${s.pct}%`, background: s.grad }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Praise / Hesitation Insights & Highlight */}
        <div className="lg:col-span-7 bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-3 card-cute">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-800">🌟 今日のつまずき・ほめポイント</h3>
            <span className="text-xs font-bold text-slate-400">自動更新</span>
          </div>

          <div className="space-y-2.5 text-xs">
            {bestItem && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/50 border-2 border-emerald-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-800">
                    {bestItem.code}｜{bestItem.title}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full font-extrabold text-white bg-emerald-500 shrink-0">
                    👏 ほめポイント
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed">{bestItem.summary}</p>
              </div>
            )}

            {weakItem && (
              <div className="p-3.5 rounded-2xl bg-amber-50/50 border-2 border-amber-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-800">
                    {weakItem.code}｜{weakItem.title}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full font-extrabold text-white bg-amber-500 shrink-0">
                    💡 要フォロー
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed">{weakItem.summary}</p>
              </div>
            )}
          </div>

          {bestItem && (
            <div className="p-3.5 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-800">🎧 今日のベスト説明ハイライト</div>
                <div className="text-xs text-slate-500 truncate">
                  「{bestItem.code}：{bestItem.title}」
                </div>
              </div>
              <button
                type="button"
                onClick={toggleHighlight}
                className="btn-pop px-3.5 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4"
                style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderColor: '#4f46e5' }}
              >
                {playingHighlight ? '⏹ 再生中…' : '▶ ハイライトを聞く'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
