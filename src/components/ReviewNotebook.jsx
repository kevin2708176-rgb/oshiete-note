import React, { useState } from 'react';
import { Play, Square, RotateCw } from 'lucide-react';
import { speakJapanese, stopSpeaking } from '../services/speech';

export default function ReviewNotebook({ items, subjects, onReStudy, onToast }) {
  const [subFilter, setSubFilter] = useState('all');
  const [starFilter, setStarFilter] = useState('all');
  const [playingId, setPlayingId] = useState(null);

  const filtered = items.filter((item) => {
    if (subFilter !== 'all' && item.subject !== subFilter) return false;
    if (starFilter !== 'all' && String(item.stars) !== starFilter) return false;
    return true;
  });

  const handleTogglePlay = (item) => {
    if (playingId === item.id) {
      stopSpeaking();
      setPlayingId(null);
      return;
    }
    stopSpeaking();
    setPlayingId(item.id);
    if (item.audioUrl) {
      const audio = new Audio(item.audioUrl);
      audio.onended = () => setPlayingId(null);
      audio.play().catch(() => {
        speakJapanese(item.transcript, true);
      });
    } else {
      speakJapanese(item.transcript, true);
      setTimeout(() => setPlayingId((curr) => (curr === item.id ? null : curr)), 4500);
    }
    onToast(`🎧 ${item.code} の説明音声を再生中…`);
  };

  const handlePlayWeak = () => {
    const weak = items.find((i) => i.stars <= 2);
    if (!weak) {
      onToast('🎉 要復習の問題はありません！ぜんぶバッチリ！');
      return;
    }
    handleTogglePlay(weak);
  };

  return (
    <section className="space-y-3.5">
      <div className="bg-white border-2 border-sky-200 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3 card-cute">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
            🎧 復習ノート（小4テキスト番号別・音声アーカイブ）
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            マンスリー・組分けテスト前に、じぶんで説明した声を聞き返して思いだそう！
          </p>
        </div>
        <button
          type="button"
          onClick={handlePlayWeak}
          className="btn-pop px-4 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4 shadow-sm"
          style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', borderColor: '#4338ca' }}
        >
          ▶ ★1〜2 だけ聞き流し再生
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: '🌈 すべて' },
            { id: 'math', label: '📐 算数' },
            { id: 'japanese', label: '📖 国語' },
            { id: 'science', label: '🔬 理科' },
            { id: 'social', label: '🗺️ 社会' }
          ].map((f) => {
            const active = subFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSubFilter(f.id)}
                className={`btn-pop px-3.5 py-1.5 rounded-2xl border-2 text-xs font-extrabold whitespace-nowrap ${
                  active ? 'text-white border-transparent shadow-sm' : 'bg-white border-slate-200 text-slate-700'
                }`}
                style={active ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-bold text-slate-500">理解度：</span>
          <select
            value={starFilter}
            onChange={(e) => setStarFilter(e.target.value)}
            className="px-3 py-1.5 rounded-2xl bg-white border-2 border-slate-200 text-xs font-bold text-slate-700"
          >
            <option value="all">すべて表示</option>
            <option value="1">★☆☆ もう一回！</option>
            <option value="2">★★☆ あと少し</option>
            <option value="3">★★★ バッチリ</option>
          </select>
        </div>
      </div>

      {/* Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-8 text-center text-xs font-bold text-slate-400">
          該当する復習ノートがないよ。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item) => {
            const sub = subjects[item.subject] || subjects.math;
            const starStr = '★'.repeat(item.stars) + '☆'.repeat(3 - item.stars);
            const isPlaying = playingId === item.id;
            return (
              <div
                key={item.id}
                className="bg-white border-2 rounded-3xl p-4 space-y-2.5 flex flex-col justify-between card-cute"
                style={{ borderColor: sub.border }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-mono font-extrabold px-2.5 py-0.5 rounded-xl bg-slate-100 border-2 border-slate-200 text-slate-700">
                        {item.code}
                      </span>
                      <span
                        className="text-xs font-extrabold px-2.5 py-0.5 rounded-xl text-white shadow-sm"
                        style={{ background: sub.grad }}
                      >
                        {sub.emoji} {sub.name}
                      </span>
                    </div>
                    <span className="text-base tracking-wider shrink-0 text-amber-500">{starStr}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-800 truncate">{item.title}</h3>
                    <span className="text-xs font-bold text-slate-400 shrink-0">{item.date}</span>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">{item.summary}</p>
                  <div className="p-3 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs text-slate-700 font-medium">
                    🎙️ 「{item.transcript}」
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t-2 border-dashed border-slate-200">
                  <button
                    type="button"
                    onClick={() => handleTogglePlay(item)}
                    className={`btn-pop px-3.5 py-1.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 ${
                      isPlaying ? 'text-white shadow-sm' : 'bg-slate-50 border-2 border-slate-200 text-slate-700'
                    }`}
                    style={isPlaying ? { background: 'linear-gradient(135deg,#f97316,#fb923c)' } : {}}
                  >
                    {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? `再生中… (${item.duration})` : `音声を聞く (${item.duration})`}
                  </button>

                  <button
                    type="button"
                    onClick={() => onReStudy(item.subject)}
                    className="btn-pop px-3.5 py-1.5 rounded-2xl text-white text-xs font-extrabold border-b-2 flex items-center gap-1"
                    style={{ background: sub.grad, borderColor: sub.color }}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    もう一度説明する
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
