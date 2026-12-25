import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { Undo2, Trash2 } from 'lucide-react';

const PEN_COLORS = {
  ink: '#1e293b',
  red: '#f43f5e',
  blue: '#0ea5e9',
  green: '#10b981',
  highlighter: 'rgba(253, 224, 71, 0.45)'
};

const DrawingBoard = forwardRef(function DrawingBoard({ problem, onShareSketch }, ref) {
  const [canvasMode, setCanvasMode] = useState('annotate'); // 'annotate' | 'grid'
  const [penType, setPenType] = useState('ink');
  const [strokeCount, setStrokeCount] = useState(0);

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const strokesRef = useRef([]);
  const currentStrokeRef = useRef(null);
  const isDrawingRef = useRef(false);

  const redraw = () => {
    const canvas = canvasRef.current;
    const parent = containerRef.current;
    if (!canvas || !parent) return;
    const ctx = canvas.getContext('2d');
    const rect = parent.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    for (const st of strokesRef.current) {
      if (st.points.length < 2) continue;
      ctx.save();
      if (st.type === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = 22;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = PEN_COLORS[st.type] || '#1e293b';
        ctx.lineWidth = st.type === 'highlighter' ? 16 : 2.8;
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
    const parent = containerRef.current;
    if (!canvas || !parent) return;
    const rect = parent.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  };

  useEffect(() => {
    strokesRef.current = [];
    setStrokeCount(0);
    requestAnimationFrame(resize);
  }, [problem.id, problem.code, problem.problemImage]);

  useEffect(() => {
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useImperativeHandle(ref, () => ({
    hasDrawing: () => strokesRef.current.length > 0,
    exportPngDataUrl: () => {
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
    },
    clear: () => {
      strokesRef.current = [];
      setStrokeCount(0);
      redraw();
    }
  }));

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPos(e);
    currentStrokeRef.current = {
      type: penType,
      points: [pt, { x: pt.x + 0.1, y: pt.y + 0.1 }]
    };
    strokesRef.current.push(currentStrokeRef.current);
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    currentStrokeRef.current.points.push(getPos(e));
    redraw();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const handleUndo = () => {
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redraw();
  };

  const handleShare = () => {
    if (strokesRef.current.length === 0) {
      onShareSketch(null);
      return;
    }
    const canvas = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    onShareSketch(out.toDataURL('image/png'));
  };

  return (
    <div
      className="bg-white border-2 rounded-3xl p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 card-cute"
      style={{ borderColor: problem.border }}
    >
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-dashed border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-xs font-extrabold px-2.5 py-1 rounded-xl text-white shrink-0 shadow-sm"
            style={{ background: problem.grad }}
          >
            {problem.emoji} {problem.tag}
          </span>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-800 truncate">{problem.title}</h2>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 border-2 border-slate-200 rounded-xl p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setCanvasMode('annotate')}
            className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
              canvasMode === 'annotate' ? 'text-white shadow-sm' : 'text-slate-500'
            }`}
            style={canvasMode === 'annotate' ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
          >
            📝 問題に書きこむ
          </button>
          <button
            type="button"
            onClick={() => setCanvasMode('grid')}
            className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
              canvasMode === 'grid' ? 'text-white shadow-sm' : 'text-slate-500'
            }`}
            style={canvasMode === 'grid' ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
          >
            📐 方眼メモ
          </button>
        </div>
      </div>

      {/* Problem Sheet + Apple Pencil Canvas */}
      <div
        ref={containerRef}
        className={`relative rounded-2xl border-2 border-sky-200 overflow-hidden ${
          canvasMode === 'grid' ? 'canvas-grid' : 'bg-[#fbfdff]'
        }`}
        style={{ minHeight: 400 }}
      >
        {/* Underlying Problem Content */}
        <div
          className={`p-4 sm:p-5 space-y-3 select-none transition-opacity ${
            canvasMode === 'grid' ? 'opacity-15' : 'opacity-100'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 border-b-2 border-dashed border-slate-200 pb-2">
            <span>{problem.problemMeta}</span>
            <span
              className="px-2.5 py-0.5 rounded-full font-extrabold"
              style={{ background: problem.softBg, color: problem.textAccent }}
            >
              {problem.timeGuide}
            </span>
          </div>

          {problem.problemImage ? (
            <div className="space-y-2">
              <img
                src={problem.problemImage}
                alt="とりこんだSAPIX問題"
                className="w-full max-h-72 object-contain rounded-xl border-2 border-slate-200 bg-white"
              />
              {problem.problemText && (
                <p className="text-xs text-slate-600 font-medium">{problem.problemText}</p>
              )}
            </div>
          ) : (
            <>
              <p className="text-sm sm:text-base leading-relaxed font-bold text-slate-800">
                {problem.problemText}
              </p>
              <div
                className="p-3 rounded-2xl bg-white border-2 text-xs space-y-1"
                style={{ borderColor: problem.border }}
              >
                <div className="font-extrabold text-slate-800">🎨 しょうたに図をかいて説明しよう！</div>
                <div className="text-slate-500 font-medium">{problem.subNote}</div>
              </div>
            </>
          )}
        </div>

        {canvasMode === 'grid' && (
          <div className="absolute top-3 left-3.5 px-2.5 py-1 rounded-full bg-white/90 border border-sky-300 text-xs font-bold text-sky-600 pointer-events-none select-none">
            ✏️ 方眼メモ：Apple Pencil や指で図をかいてみよう！
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Stationery Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-0.5">ペン：</span>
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
              className="btn-pop w-8 h-8 rounded-full border-2 text-white text-xs font-extrabold shadow-sm"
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
            className="btn-pop px-2.5 h-8 rounded-full border-2 border-amber-300 text-xs font-extrabold shadow-sm"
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
            className="btn-pop px-2.5 h-8 rounded-full border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold"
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
            className="btn-pop px-2.5 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            戻す
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={strokeCount === 0}
            className="btn-pop px-2.5 h-8 rounded-xl border-2 border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            全消し
          </button>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="btn-pop px-3.5 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4 shadow-sm"
          style={{
            background: 'linear-gradient(135deg,#0ea5e9,#38bdf8)',
            borderColor: '#0284c7'
          }}
        >
          🎨 かいた図を見せる！
        </button>
      </div>
    </div>
  );
});

export default DrawingBoard;
