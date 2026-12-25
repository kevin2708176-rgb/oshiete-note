import React from 'react';

export function NotebookMascot({ className = 'w-8 h-8' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="7" y="6" width="26" height="28" rx="6" fill="#ffffff" stroke="#1e293b" strokeWidth="2" />
      <path d="M12 6 v28" stroke="#bae6fd" strokeWidth="2.5" />
      <circle cx="19" cy="19" r="1.8" fill="#1e293b" />
      <circle cx="26" cy="19" r="1.8" fill="#1e293b" />
      <circle cx="16.5" cy="21.5" r="1.8" fill="#fda4af" opacity="0.85" />
      <circle cx="28.5" cy="21.5" r="1.8" fill="#fda4af" opacity="0.85" />
      <path d="M20.5 22.5 Q22.5 25 24.5 22.5" stroke="#1e293b" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M27 4 l5 5 l-7 7 l-5 -5 z" fill="#facc15" stroke="#1e293b" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function ShotaAvatar({ mood = 'confused', className = 'w-12 h-12' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-label="しょうた">
      <circle cx="24" cy="25" r="16.5" fill="#ffe4c4" stroke="#451a03" strokeWidth="2" />
      <path
        d="M8 23 Q9 8 24 8 Q39 8 40 23 Q36 16 31 18 Q28 13 24 17 Q19 13 16 18 Q11 16 8 23Z"
        fill="#5c3a21"
        stroke="#451a03"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="13.5" cy="28" rx="3" ry="1.8" fill="#fda4af" opacity="0.8" />
      <ellipse cx="34.5" cy="28" rx="3" ry="1.8" fill="#fda4af" opacity="0.8" />

      {mood === 'confused' && (
        <path d="M14 19 Q17 21 20 19.5 M28 19.5 Q31 21 34 19" stroke="#451a03" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
      {mood === 'aha' && (
        <path d="M14 17 Q17 13.5 20 17 M28 17 Q31 13.5 34 17" stroke="#451a03" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
      {mood === 'thinking' && (
        <path d="M14 18 L20 18 M28 18 L34 18" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
      )}

      {mood === 'aha' ? (
        <path d="M15 24 Q17.5 21 20 24 M28 24 Q30.5 21 33 24" stroke="#451a03" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <circle cx="17.5" cy="24" r="2.3" fill="#451a03" />
          <circle cx="18.3" cy="23.2" r="0.8" fill="#ffffff" />
          <circle cx="30.5" cy="24" r="2.3" fill="#451a03" />
          <circle cx="31.3" cy="23.2" r="0.8" fill="#ffffff" />
        </>
      )}

      {mood === 'aha' && (
        <path d="M19 30 Q24 36 29 30 Z" fill="#fb7185" stroke="#451a03" strokeWidth="1.6" strokeLinejoin="round" />
      )}
      {mood === 'thinking' && (
        <ellipse cx="25.5" cy="31" rx="2.4" ry="2.8" fill="#fb7185" stroke="#451a03" strokeWidth="1.5" />
      )}
      {mood === 'confused' && (
        <path d="M20 32 Q24 29 28 32" stroke="#451a03" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}

      {mood === 'aha' && (
        <>
          <circle cx="40" cy="9" r="6.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
          <text x="40" y="13" textAnchor="middle" fontSize="10" fill="#fff" fontWeight="bold">★</text>
        </>
      )}
      {mood === 'confused' && (
        <>
          <circle cx="40" cy="9" r="6.5" fill="#6366f1" stroke="#ffffff" strokeWidth="1.5" />
          <text x="40" y="12.8" textAnchor="middle" fontSize="10" fill="#fff" fontWeight="bold">?</text>
        </>
      )}
      {mood === 'thinking' && (
        <>
          <circle cx="40" cy="9" r="6.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
          <text x="40" y="12.5" textAnchor="middle" fontSize="9" fill="#fff" fontWeight="bold">…</text>
        </>
      )}
    </svg>
  );
}
