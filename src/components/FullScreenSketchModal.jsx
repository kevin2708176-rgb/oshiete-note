import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Undo2,
  Trash2,
  Mic,
  Lightbulb,
  BookOpen,
  ChevronDown,
  ChevronUp,
  PenTool,
  Send
} from 'lucide-react';

const PEN_COLORS = {
  ink: '#1e293b',
  red: '#f43f5e',
  blue: '#0ea5e9',
  green: '#10b981',
  highlighter: 'rgba(253, 224, 71, 0.45)'
};

export default function FullScreenSketchModal({
  open,
  onClose,
  subject,
  question,
  hints,
  hintLevel,
  onNextHint,
  isRecording,
  recordingSeconds,
  onStartVoice,
  onStopVoiceWithSketch,
  onSendSketchOnly,
  onSaveSketchPreview,
  initialStrokes = [],
  onStrokesChange
}) {
  const [penType, setPenType] = useState('ink');
  const [pencilOnly, setPencilOnly] = useState(false);
  const [showProblemPeek, setShowProblemPeek] = useState(true);
  const [showHintBar, setShowHintBar] = useState(false);
  const [strokeCount, setStrokeCount] = useState(initialStrokes.length);

  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const strokesRef = useRef(initialStrokes);
  const currentStrokeRef = useRef(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    strokesRef.current = initialStrokes;
    setStrokeCount(initialStrokes.length);
  }, [initialStrokes]);

  const redraw = () => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    const rect = wrap.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    for (const st of strokesRef.current) {
      if (st.points.length < 2) continue;
      ctx.save();
      if (st.type === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = 26;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = PEN_COLORS[st.type] || '#1e293b';
        ctx.lineWidth = st.type === 'highlighter' ? 18 : 3.2;
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo(st.points[i].x, st.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  const resize = () => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  };

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(resize);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', resize);
    };
  }, [open, showProblemPeek, showHintBar]);

  if (!open) return null;

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokesRef.current.length === 0) return null;
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    return out.toDataURL('image/png');
  };

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e) => {
    // Apple Pencil Palm Rejection: ignore finger/palm touch when Pencil Only mode is ON
    if (pencilOnly && e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPos(e);
    currentStrokeRef.current = {
      type: penType,
      points: [pt, { x: pt.x + 0.1, y: pt.y + 0.1 }]
    };
    strokesRef.current = [...strokesRef.current, currentStrokeRef.current];
    setStrokeCount(strokesRef.current.length);
    if (onStrokesChange) onStrokesChange(strokesRef.current);
    redraw();
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    if (pencilOnly && e.pointerType === 'touch') return;
    currentStrokeRef.current.points.push(getPos(e));
    redraw();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const handleUndo = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    if (onStrokesChange) onStrokesChange(strokesRef.current);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    if (onStrokesChange) onStrokesChange([]);
    redraw();
  };

  const handleCloseAndSave = () => {
    onSaveSketchPreview(exportPng());
    onClose();
  };

  const handleSendDrawing = () => {
    const png = exportPng();
    onSaveSketchPreview(png);
    onSendSketchOnly(png);
  };

  const handleVoiceStopHere = () => {
    const png = exportPng();
    onSaveSketchPreview(png);
    onStopVoiceWithSketch(png);
  };

  const handleHintClick = () => {
    if (!showHintBar) {
      setShowHintBar(true);
      if (hintLevel === 0) onNextHint();
    } else {
      onNextHint();
    }
  };

  const activeHintText = hintLevel > 0 ? hints[Math.min(hintLevel - 1, hints.length - 1)] : hints[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#f4f8ff] flex flex-col">
      {/* Top Full-Screen Bar */}
      <div className="bg-white border-b-2 border-sky-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-xs font-extrabold px-2.5 py-1 rounded-xl text-white shrink-0"
            style={{ background: subject.grad }}
          >
            {subject.emoji} {subject.code}
          </span>
          <span className="text-sm font-extrabold text-slate-800 truncate">手書きノート（全画面）</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowProblemPeek((v) => !v)}
            className="btn-pop px-3 py-1.5 rounded-xl bg-sky-50 border-2 border-sky-200 text-sky-700 text-xs font-extrabold flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5" />
            問題を見る
            {showProblemPeek ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleHintClick}
            className="btn-pop px-3 py-1.5 rounded-xl bg-amber-100/80 border-2 border-amber-300 text-amber-800 text-xs font-extrabold flex items-center gap-1"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            ヒント {hintLevel > 0 ? `(${Math.min(hintLevel, hints.length)}/${hints.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() => setPencilOnly((v) => !v)}
            className={`btn-pop px-3 py-1.5 rounded-xl border-2 text-xs font-extrabold flex items-center gap-1 ${
              pencilOnly
                ? 'bg-indigo-600 text-white border-indigo-700'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="オンにするとApple Pencilだけで書けて、手のひらの誤タッチを防ぎます"
          >
            <PenTool className="w-3.5 h-3.5" />
            Pencil専用 {pencilOnly ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={handleCloseAndSave}
            className="btn-pop px-3 py-1.5 rounded-xl bg-slate-100 border-2 border-slate-200 text-slate-700 text-xs font-extrabold flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            とじる
          </button>
        </div>
      </div>

      {/* Collapsible Problem Peek Strip */}
      {showProblemPeek && (
        <div className="bg-sky-50/90 border-b-2 border-sky-200 px-4 py-2.5 text-xs sm:text-sm shrink-0">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div
              className="problem-readable font-bold text-slate-800 leading-relaxed"
              dangerouslySetInnerHTML={{
                __html: `${question.formattedHtml} <strong>${question.questionHtml || ''}</strong>`
              }}
            />
          </div>
        </div>
      )}

      {/* Collapsible Hint Strip */}
      {showHintBar && activeHintText && (
        <div className="bg-amber-50 border-b-2 border-amber-300 px-4 py-2 text-xs shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-amber-900 leading-relaxed">💡 {activeHintText}</div>
          <div className="flex items-center gap-2 shrink-0">
            {hintLevel < hints.length && (
              <button
                type="button"
                onClick={onNextHint}
                className="px-2.5 py-1 rounded-lg bg-amber-400 text-amber-950 font-extrabold"
              >
                つぎのヒント（{hintLevel + 1}/{hints.length}）
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHintBar(false)}
              className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold"
            >
              かくす
            </button>
          </div>
        </div>
      )}

      {/* Huge Edge-to-Edge Gridded Canvas */}
      <div ref={wrapRef} className="flex-1 relative canvas-grid overflow-hidden">
        {strokeCount === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
            <div className="px-4 py-2 rounded-2xl bg-white/80 border-2 border-sky-200 text-xs sm:text-sm font-bold text-sky-600">
              ✏️ ここに線分図・面積図・メモを大きくかいてみよう！
            </div>
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 w-full h-full cursor-crosshair ${pencilOnly ? 'touch-pan-y' : 'touch-none'}`}
        />
      </div>

      {/* Bottom Stationery + Voice + Send Bar */}
      <div className="bg-white border-t-2 border-sky-200 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'ink', label: '黒', bg: '#1e293b', ring: '#94a3b8' },
            { id: 'red', label: '赤', bg: '#f43f5e', ring: '#fda4af' },
            { id: 'blue', label: '青', bg: '#0ea5e9', ring: '#7dd3fc' },
            { id: 'green', label: '緑', bg: '#10b981', ring: '#6ee7b7' }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPenType(p.id)}
              className="btn-pop w-9 h-9 rounded-full border-2 text-white text-xs font-extrabold shadow-sm"
              style={{
                background: p.bg,
                borderColor: p.ring,
                outline: penType === p.id ? '3px solid #6366f1' : 'none',
                outlineOffset: '2px'
              }}
            >
              {p.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setPenType('highlighter')}
            className="btn-pop px-3 h-9 rounded-full border-2 border-amber-300 text-xs font-extrabold"
            style={{
              background: 'rgba(253,224,71,0.55)',
              color: '#854d0e',
              outline: penType === 'highlighter' ? '3px solid #6366f1' : 'none',
              outlineOffset: '2px'
            }}
          >
            🖍️ マーカー
          </button>

          <button
            type="button"
            onClick={() => setPenType('eraser')}
            className="btn-pop px-3 h-9 rounded-full border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold"
            style={{
              outline: penType === 'eraser' ? '3px solid #6366f1' : 'none',
              outlineOffset: '2px'
            }}
          >
            けしごむ
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={strokeCount === 0}
            className="btn-pop px-3 h-9 rounded-xl border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            戻す
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={strokeCount === 0}
            className="btn-pop px-3 h-9 rounded-xl border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            全消し
          </button>
        </div>

        {/* Voice + Send Controls right inside Full-Screen */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isRecording ? (
            <button
              type="button"
              onClick={onStartVoice}
              className="btn-pop px-4 py-2.5 rounded-2xl text-white text-xs sm:text-sm font-extrabold border-b-4 flex items-center gap-1.5 shadow-sm"
              style={{ background: 'linear-gradient(135deg,#f97316,#fb923c)', borderColor: '#c2410c' }}
            >
              <Mic className="w-4 h-4" />
              かきながら声で説明する
            </button>
          ) : (
            <button
              type="button"
              onClick={handleVoiceStopHere}
              className="btn-pop px-4 py-2.5 rounded-2xl text-white text-xs sm:text-sm font-extrabold border-b-4 flex items-center gap-2 shadow-sm animate-pulse"
              style={{ background: '#ea580c', borderColor: '#9a3412' }}
            >
              <span>⏹ 話しおわり（図＋声を送る・{recordingSeconds}秒）</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSendDrawing}
            className="btn-pop px-4 py-2.5 rounded-2xl text-white text-xs sm:text-sm font-extrabold border-b-4 flex items-center gap-1.5 shadow-sm"
            style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', borderColor: '#4338ca' }}
          >
            <Send className="w-4 h-4" />
            この図をしょうたに見せる
          </button>
        </div>
      </div>
    </div>
  );
}
