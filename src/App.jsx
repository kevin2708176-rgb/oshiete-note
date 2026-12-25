import React, { useEffect, useRef, useState } from 'react';
import {
  Settings,
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Lightbulb,
  Send,
  CheckCircle2,
  KeyRound,
  ChevronDown,
  Captions,
  CaptionsOff,
  ArrowRight
} from 'lucide-react';
import { INITIAL_REVIEW_ITEMS } from './data/sapix4th';
import {
  createSubjectsForGrade,
  GRADES,
  GRADE_UNITS,
  SUBJECT_LIST
} from './data/sapixGrades';
import {
  askShotaWithGemini,
  CURATED_GEMINI_MODELS,
  DEFAULT_CHAT_MODEL,
  DEFAULT_OCR_MODEL,
  fetchAvailableGeminiModels,
  generateSapixPracticeProblem,
  summarizeLiveConversation
} from './services/gemini';
import { GeminiLiveSession } from './services/geminiLive';
import {
  deletePrintRecord,
  loadAllPrintRecords,
  savePrintRecord
} from './services/printStorage';
import { speakJapanese } from './services/speech';
import { NotebookMascot, ShotaAvatar, TeacherAvatar } from './components/ShotaAvatar';
import ProblemReader from './components/ProblemReader';
import FullScreenSketchModal from './components/FullScreenSketchModal';
import SummaryCardModal from './components/SummaryCardModal';
import ImportModal from './components/ImportModal';
import SettingsModal from './components/SettingsModal';
import ReviewNotebook from './components/ReviewNotebook';
import ParentReport from './components/ParentReport';

const STORAGE_KEYS = {
  grade: 'oshiete_sapix_grade_v1',
  apiKey: 'oshiete_gemini_api_key',
  ocrModel: 'oshiete_gemini_ocr_model_v2',
  chatModel: 'oshiete_gemini_chat_model_v2',
  liveVoice: 'oshiete_gemini_live_voice_v1',
  teacherVoice: 'oshiete_gemini_teacher_voice_v1',
  autoFallback: 'oshiete_auto_fallback_v2',
  highAccuracy: 'oshiete_high_accuracy_v2',
  tts: 'oshiete_tts_enabled',
  reviews: 'oshiete_review_items_v1',
  dailyDone: 'oshiete_daily_done_v1'
};

function makeTeacherOpener(question, grade) {
  return `こんにちは！小${grade}の『${question.title}』ですね。まだ自信がなくても大丈夫ですよ。どのあたりで迷ったか、先生に教えてくれますか？いっしょに図をかきながら考えましょう！`;
}

export default function App() {
  const [grade, setGrade] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.grade));
    return GRADES.includes(saved) ? saved : 4;
  });

  const [tab, setTab] = useState('study');
  const [subjects, setSubjects] = useState(() => createSubjectsForGrade(grade));
  const [currentSubjectId, setCurrentSubjectId] = useState('math');
  const [savedPrints, setSavedPrints] = useState([]);
  const [generatingProblem, setGeneratingProblem] = useState(null); // null | 'variant' | 'new'

  const [reviewItems, setReviewItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.reviews);
      return saved ? JSON.parse(saved) : INITIAL_REVIEW_ITEMS;
    } catch {
      return INITIAL_REVIEW_ITEMS;
    }
  });
  const [dailyDone, setDailyDone] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.dailyDone));
    return Number.isFinite(saved) && saved > 0 ? saved : 2;
  });

  // Settings & Models
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(STORAGE_KEYS.apiKey) || '');
  const [ocrModel, setOcrModel] = useState(() => localStorage.getItem(STORAGE_KEYS.ocrModel) || DEFAULT_OCR_MODEL);
  const [chatModel, setChatModel] = useState(() => localStorage.getItem(STORAGE_KEYS.chatModel) || DEFAULT_CHAT_MODEL);
  const [liveVoice, setLiveVoice] = useState(() => localStorage.getItem(STORAGE_KEYS.liveVoice) || 'Puck');
  const [teacherVoice, setTeacherVoice] = useState(() => localStorage.getItem(STORAGE_KEYS.teacherVoice) || 'Kore');
  const [availableModels, setAvailableModels] = useState(CURATED_GEMINI_MODELS);
  const [autoFallback, setAutoFallback] = useState(() => localStorage.getItem(STORAGE_KEYS.autoFallback) !== 'false');
  const [highAccuracy, setHighAccuracy] = useState(() => localStorage.getItem(STORAGE_KEYS.highAccuracy) !== 'false');
  const [ttsEnabled, setTtsEnabled] = useState(() => localStorage.getItem(STORAGE_KEYS.tts) !== 'false');

  // Modals & Popovers
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [quickModelOpen, setQuickModelOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryData, setSummaryData] = useState(null);

  // Active Subject & Question
  const subject = subjects[currentSubjectId];
  const activeQuestionIndex = subject.activeQuestionIndex || 0;
  const activeQuestion = subject.questions[activeQuestionIndex] || subject.questions[0];

  // Dual Persona Mode
  const [persona, setPersona] = useState('shota');
  const isTeacher = persona === 'teacher';

  const [shotaMessages, setShotaMessages] = useState([
    { role: 'ai', text: createSubjectsForGrade(grade).math.questions[0].opener }
  ]);
  const [teacherMessages, setTeacherMessages] = useState([
    { role: 'ai', text: makeTeacherOpener(createSubjectsForGrade(grade).math.questions[0], grade) }
  ]);
  const activeMessages = isTeacher ? teacherMessages : shotaMessages;

  // Mood & Progress State
  const [mood, setMood] = useState('confused');
  const [moodText, setMoodText] = useState('「うーん、ここむずかしいよ〜」');
  const [step, setStep] = useState(1);
  const [stars, setStars] = useState(1);
  const [teacherReadyHandoff, setTeacherReadyHandoff] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [dynamicHints, setDynamicHints] = useState(() => createSubjectsForGrade(grade).math.questions[0].hints);
  const [lastParentSummary, setLastParentSummary] = useState('');
  const [inputText, setInputText] = useState('');
  const [aiThinking, setAiThinking] = useState(false);

  // Sketchpad State
  const [sketchStrokes, setSketchStrokes] = useState([]);
  const [savedSketchUrl, setSavedSketchUrl] = useState(null);

  // Gemini Live Full-Duplex Voice State
  const [liveState, setLiveState] = useState('idle');
  const [liveMuted, setLiveMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [liveAudioLevel, setLiveAudioLevel] = useState(0);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [livePendingCaption, setLivePendingCaption] = useState(null);
  const liveSessionRef = useRef(null);
  const liveTranscriptRef = useRef([]);
  const liveTimerRef = useRef(null);

  // Toast
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef(null);
  const chatEndRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3400);
  };

  // Load persisted SAPIX prints from IndexedDB on startup
  useEffect(() => {
    loadAllPrintRecords()
      .then((records) => {
        setSavedPrints(records);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    fetchAvailableGeminiModels(apiKey)
      .then((models) => {
        if (!cancelled && models.length > 0) setAvailableModels(models);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reviews, JSON.stringify(reviewItems));
    } catch {
      // ignore
    }
  }, [reviewItems]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.dailyDone, String(dailyDone));
  }, [dailyDone]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [shotaMessages, teacherMessages, persona, livePendingCaption, aiThinking]);

  useEffect(() => {
    return () => {
      clearInterval(liveTimerRef.current);
      liveSessionRef.current?.stop();
    };
  }, []);

  const updateOcrModel = (m) => {
    setOcrModel(m);
    localStorage.setItem(STORAGE_KEYS.ocrModel, m);
  };

  const updateChatModel = (m) => {
    setChatModel(m);
    localStorage.setItem(STORAGE_KEYS.chatModel, m);
  };

  const stopLiveSessionSilently = () => {
    clearInterval(liveTimerRef.current);
    if (liveSessionRef.current) {
      liveSessionRef.current.stop();
      liveSessionRef.current = null;
    }
    setLiveState('idle');
    setLiveMuted(false);
    setLiveAudioLevel(0);
    setLivePendingCaption(null);
  };

  const resetSessionForQuestion = (q, targetGrade = grade) => {
    stopLiveSessionSilently();
    setShotaMessages([{ role: 'ai', text: q.opener }]);
    setTeacherMessages([{ role: 'ai', text: makeTeacherOpener(q, targetGrade) }]);
    setMood(persona === 'teacher' ? 'thinking' : 'confused');
    setMoodText(persona === 'teacher' ? '「いっしょに考えようね！」' : '「うーん、ここむずかしいよ〜」');
    setStep(1);
    setStars(1);
    setTeacherReadyHandoff(false);
    setHintLevel(0);
    setDynamicHints(q.hints || []);
    setLastParentSummary('');
    setInputText('');
    setSketchStrokes([]);
    setSavedSketchUrl(null);
    liveTranscriptRef.current = [];
  };

  const handleGradeChange = (newGrade) => {
    const g = Number(newGrade);
    if (!GRADES.includes(g) || g === grade) return;
    setGrade(g);
    localStorage.setItem(STORAGE_KEYS.grade, String(g));
    const nextSubjects = createSubjectsForGrade(g);
    setSubjects(nextSubjects);
    const nextQ = nextSubjects[currentSubjectId].questions[0];
    resetSessionForQuestion(nextQ, g);
    showToast(`🎓 小${g}・SAPIX モードに切り替えました！`);
  };

  const handleSwitchPersona = (nextPersona) => {
    if (nextPersona === persona) return;
    stopLiveSessionSilently();
    setPersona(nextPersona);
    setMood(nextPersona === 'teacher' ? 'thinking' : 'confused');
    setMoodText(
      nextPersona === 'teacher' ? '「わからないところを教えてね！」' : '「わかった？ぼくにも教えて！」'
    );
    showToast(
      nextPersona === 'teacher'
        ? `👩‍🏫 小${grade}せんせいモードに切り替えました`
        : `👦 小${grade}しょうたモードに切り替えました`
    );
  };

  const switchSubject = (subId, customSubjects = subjects, qIdx = 0, targetGrade = grade) => {
    const nextSub = customSubjects[subId];
    const nextQ = nextSub.questions[qIdx] || nextSub.questions[0];
    setCurrentSubjectId(subId);
    setSubjects((prev) => ({
      ...prev,
      [subId]: { ...nextSub, activeQuestionIndex: qIdx }
    }));
    resetSessionForQuestion(nextQ, targetGrade);
  };

  const handleSelectQuestion = (qIdx) => {
    const nextQ = subject.questions[qIdx];
    if (!nextQ) return;
    setSubjects((prev) => ({
      ...prev,
      [currentSubjectId]: { ...prev[currentSubjectId], activeQuestionIndex: qIdx }
    }));
    resetSessionForQuestion(nextQ);
  };

  const handleNextHint = () => {
    const total = dynamicHints.length || 3;
    setHintLevel((lvl) => (lvl < total ? lvl + 1 : total));
  };

  // ==================== AI VARIANT & NEW PROBLEM GENERATOR ====================
  const handleGenerateProblem = async (mode) => {
    if (generatingProblem) return;
    setGeneratingProblem(mode);

    try {
      if (apiKey) {
        const units = GRADE_UNITS[grade]?.[currentSubjectId] || [];
        const unitHint = units[Math.floor(Math.random() * units.length)] || '';
        const result = await generateSapixPracticeProblem({
          apiKey,
          model: ocrModel,
          autoFallback,
          highAccuracy,
          grade,
          subject,
          mode,
          currentQuestion: activeQuestion,
          unitHint
        });
        const q = result.parsed;
        if (result.fallbackFrom) {
          updateOcrModel(result.usedModel);
        }
        const generatedQ = {
          label: q.label || (mode === 'variant' ? '類題' : '新問題'),
          title: q.title || `小${grade} ${subject.name} 練習問題`,
          meta: `小${grade} AIオリジナル｜${mode === 'variant' ? '類題チャレンジ' : '新単元チャレンジ'}`,
          timeGuide: 'めやす：3〜4分',
          formattedHtml: q.formattedHtml || q.plainText,
          questionHtml: q.questionHtml || '',
          conditions: q.conditions || [],
          plainText: q.plainText || '',
          opener: q.opener || `ねえ、この新しい問題もどうやって考えたらいいか教えて！`,
          hints:
            Array.isArray(q.hints) && q.hints.length > 0
              ? q.hints
              : [
                  '【レベル1】大事な数字や言葉に印をつけてみよう！',
                  '【レベル2】手書きノートに図をかいて整理してみよう！',
                  '【レベル3】「まず最初にわかることは…」と話してみよう！'
                ]
        };

        const updatedSub = {
          ...subject,
          code: `${grade}${currentSubjectId === 'math' ? '10' : currentSubjectId === 'japanese' ? '2B' : currentSubjectId === 'science' ? '30' : '40'}-AI`,
          tag: mode === 'variant' ? '✨ AI類題チャレンジ' : '🎲 AI新問題',
          originalImage: null,
          answerImage: null,
          activeQuestionIndex: 0,
          questions: [generatedQ]
        };
        const nextSubjects = { ...subjects, [currentSubjectId]: updatedSub };
        setSubjects(nextSubjects);
        resetSessionForQuestion(generatedQ, grade);
        showToast(
          mode === 'variant'
            ? `✨ 「${generatedQ.title}」の類題を作ったよ！`
            : `🎲 小${grade}の新しい問題「${generatedQ.title}」を出題したよ！`
        );
      } else {
        // Demo mode without API key: prompt user or cycle another grade's problem cleanly
        await new Promise((r) => setTimeout(r, 350));
        showToast('🔑 AIオリジナル類題・新問題の生成には Gemini APIキーが必要です（設定をひらきます）');
        setSettingsOpen(true);
      }
    } catch (err) {
      showToast(`⚠️ 問題作成エラー：${err.message}`);
    } finally {
      setGeneratingProblem(null);
    }
  };

  // ==================== LOAD / DELETE PERSISTED SAPIX PRINT ====================
  const handleLoadSavedPrint = (record) => {
    const recGrade = record.grade || grade;
    if (recGrade !== grade) {
      setGrade(recGrade);
      localStorage.setItem(STORAGE_KEYS.grade, String(recGrade));
    }
    const baseSubjects = createSubjectsForGrade(recGrade);
    const subId = record.subject || 'math';
    const updatedSub = {
      ...baseSubjects[subId],
      code: record.code,
      noEquation: record.noEquation !== false,
      originalImage: record.originalImage || null,
      answerImage: record.answerImage || null,
      activeQuestionIndex: 0,
      questions: record.questions
    };
    const nextSubjects = { ...baseSubjects, [subId]: updatedSub };
    setSubjects(nextSubjects);
    setTab('study');
    switchSubject(subId, nextSubjects, 0, recGrade);
    showToast(`📂 保存したプリント ${record.code} をひらいたよ！`);
  };

  const handleDeleteSavedPrint = async (id) => {
    try {
      await deletePrintRecord(id);
      setSavedPrints((prev) => prev.filter((p) => p.id !== id));
      showToast('🗑 保存したプリントを削除しました');
    } catch {
      showToast('⚠️ 削除に失敗しました');
    }
  };

  // ==================== GEMINI LIVE FULL-DUPLEX VOICE ====================
  const handleStartLiveCall = async () => {
    if (liveState !== 'idle') return;
    if (!apiKey) {
      showToast('🔑 リアルタイム音声通話には Gemini API キーが必要です（設定をひらきます）');
      setSettingsOpen(true);
      return;
    }

    const activePersona = persona;
    const chosenVoice = activePersona === 'teacher' ? teacherVoice : liveVoice;

    liveTranscriptRef.current = [];
    setLiveSeconds(0);
    setLiveMuted(false);
    setLivePendingCaption(null);

    const session = new GeminiLiveSession({
      apiKey,
      voiceName: chosenVoice,
      persona: activePersona,
      grade,
      subject,
      question: activeQuestion,
      onStateChange: (st) => {
        setLiveState(st);
        if (st === 'speaking') {
          setMood('thinking');
          setMoodText(
            activePersona === 'teacher' ? '「せんせいが説明しているよ…」' : '「しょうたが話しているよ…」'
          );
        } else if (st === 'listening') {
          setMood(activePersona === 'teacher' ? 'thinking' : 'confused');
          setMoodText(
            activePersona === 'teacher' ? '「うんうん、なんでも聞いてね」' : '「うんうん、聞いてるよ！」'
          );
        }
      },
      onTranscript: ({ role, text, final }) => {
        if (!final) {
          setLivePendingCaption({ role, text });
        } else if (text.trim()) {
          setLivePendingCaption(null);
          const entry = { role, text: text.trim() };
          liveTranscriptRef.current.push(entry);
          const setter = activePersona === 'teacher' ? setTeacherMessages : setShotaMessages;
          setter((prev) => [...prev, { id: Date.now() + Math.random(), ...entry }]);
          if (activePersona === 'shota' && role === 'user') {
            setStep((s) => Math.max(s, 2));
          }
          if (activePersona === 'teacher' && role === 'ai') {
            setTeacherReadyHandoff(true);
          }
        }
      },
      onAudioLevel: (lvl) => setLiveAudioLevel(lvl),
      onError: (errMsg) => showToast(`⚠️ ${errMsg}`)
    });

    try {
      session.unlockAudioContextSync();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
      return;
    }

    liveSessionRef.current = session;

    try {
      await session.connect();
      showToast(
        activePersona === 'teacher'
          ? `👩‍🏫 小${grade}せんせいとつながったよ！わからない所を聞いてみてね`
          : `🎙️ 小${grade}しょうたとつながったよ！そのまま話しかけてね`
      );
      clearInterval(liveTimerRef.current);
      liveTimerRef.current = setInterval(() => {
        setLiveSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopLiveSessionSilently();
      showToast(`⚠️ 接続エラー：${err.message}`);
    }
  };

  const handleToggleLiveMute = () => {
    const next = !liveMuted;
    setLiveMuted(next);
    liveSessionRef.current?.setMuted(next);
  };

  const handleSendSketchLive = (pngUrl) => {
    if (!pngUrl) {
      showToast('✏️ 先にボードに図をかいてみよう！');
      return;
    }
    const ok = liveSessionRef.current?.sendSketchImage(pngUrl);
    if (ok) {
      showToast(
        isTeacher
          ? '🎨 今の図をせんせいに送ったよ！そのまま聞いてみてね'
          : '🎨 今の図をしょうたに送ったよ！そのまま話してみてね'
      );
    } else {
      showToast('⚠️ 通話が接続されていません');
    }
  };

  const handleEndLiveCall = async () => {
    const transcriptSnapshot = [...liveTranscriptRef.current];
    const endedPersona = persona;
    stopLiveSessionSilently();

    if (endedPersona === 'teacher') {
      setTeacherReadyHandoff(true);
      setMood('aha');
      setMoodText('「わかったらしょうたに説明しよう！」');
      showToast('👩‍🏫 せんせいとの通話を終了しました。わかったら「しょうたに説明する」へ！');
      return;
    }

    setSummaryOpen(true);
    setSummaryLoading(true);
    setSummaryData(null);

    if (apiKey && transcriptSnapshot.length > 0) {
      try {
        const res = await summarizeLiveConversation({
          apiKey,
          model: chatModel,
          autoFallback,
          subject,
          question: activeQuestion,
          transcriptLines: transcriptSnapshot
        });
        const parsed = res.parsed;
        setSummaryData(parsed);
        setStars(parsed.stars || 3);
        setStep(3);
        setMood('aha');
        setMoodText('「まとめカードできたよ！」');
        if (parsed.stars === 3) setDailyDone((d) => d + 1);
      } catch (err) {
        setSummaryData({
          keyPoints: [
            `${subject.code}（${activeQuestion.title}）について自分の声で説明できた`,
            'しょうたの質問にリアルタイムで答えながら考えを整理した',
            '復習ノートからいつでもポイントを見直せる'
          ],
          hesitationPoint: `まとめ生成時にエラーが出たため簡易保存します（${err.message.slice(0, 60)}）`,
          stars: 2,
          parentNote: 'リアルタイム音声で最後まで取り組めました。'
        });
      } finally {
        setSummaryLoading(false);
      }
    } else {
      await new Promise((r) => setTimeout(r, 350));
      setSummaryData({
        keyPoints: [
          `${activeQuestion.title} の考え方を自分の言葉で話してみた`,
          'つまずきそうなポイントを図やヒントで確認した',
          'テスト前に要点を見返せるように記録を残した'
        ],
        hesitationPoint: 'もう一度最初から最後まで自分の言葉で言い切れるとさらにバッチリ！',
        stars: 3,
        parentNote: '声に出して説明することで理解のあやふやな部分を確認できました。'
      });
      setStars(3);
      setStep(3);
      setMood('aha');
      setMoodText('「おつかれさま！」');
      setSummaryLoading(false);
    }
  };

  const handleSaveSummaryCard = (summary) => {
    const bullets = (summary.keyPoints || []).map((k, i) => `${i + 1}. ${k}`).join(' ／ ');
    const newEntry = {
      id: 'r_' + Date.now(),
      subject: subject.id,
      code: subject.code,
      title: activeQuestion.title,
      date: 'たった今',
      stars: summary.stars || 3,
      duration: liveSeconds > 0 ? `${Math.floor(liveSeconds / 60)}:${String(liveSeconds % 60).padStart(2, '0')}` : '1:00',
      summary: summary.parentNote || summary.hesitationPoint || 'リアルタイム音声で説明クリア！',
      transcript: bullets,
      audioUrl: null
    };

    setReviewItems((prev) => {
      const idx = prev.findIndex((r) => r.code === subject.code && r.title === activeQuestion.title);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...newEntry, id: copy[idx].id };
        return copy;
      }
      return [newEntry, ...prev];
    });
    showToast(`✨ ${subject.code} の要点カードを復習ノート＆保護者レポートに保存したよ！`);
  };

  // ==================== TEXT / SKETCH TURN-BASED CHAT ====================
  const sendTextOrSketch = async ({ text = '', sketchDataUrl = null }) => {
    const trimmed = (text || '').trim();
    if (!trimmed && !sketchDataUrl) return;

    const currentPersona = persona;
    const setter = currentPersona === 'teacher' ? setTeacherMessages : setShotaMessages;
    const historySnapshot = currentPersona === 'teacher' ? teacherMessages : shotaMessages;

    const userMsg = {
      id: Date.now(),
      role: 'user',
      text:
        trimmed ||
        (currentPersona === 'teacher'
          ? '🎨 （手書きの図をせんせいに見せたよ！）'
          : '🎨 （手書きの図をしょうたに見せたよ！）')
    };
    setter((prev) => [...prev, userMsg]);
    setAiThinking(true);

    try {
      if (apiKey) {
        const result = await askShotaWithGemini({
          apiKey,
          model: chatModel,
          persona: currentPersona,
          grade,
          autoFallback,
          highAccuracy,
          subject,
          question: activeQuestion,
          history: historySnapshot,
          userText: trimmed,
          sketchDataUrl
        });
        const res = result.parsed;
        if (result.fallbackFrom) {
          updateChatModel(result.usedModel);
          showToast(`✨ 会話モデルを自動で ${result.usedModel} に切り替えました！`);
        }
        setMood(res.mood || 'thinking');
        setMoodText(res.moodText || '「なるほど〜！」');
        if (Array.isArray(res.hints) && res.hints.length > 0) setDynamicHints(res.hints);

        if (currentPersona === 'teacher') {
          if (res.readyToTeachShota) setTeacherReadyHandoff(true);
          setter((prev) => [...prev, { role: 'ai', text: res.reply }]);
        } else {
          setStep(res.step || Math.min(3, step + 1));
          setStars(res.stars || Math.min(3, stars + 1));
          if (res.summaryForParent) setLastParentSummary(res.summaryForParent);
          setter((prev) => [...prev, { role: 'ai', text: res.reply, mastered: res.stars === 3 }]);
          if (res.stars === 3 && stars < 3) setDailyDone((d) => d + 1);
        }
        speakJapanese(res.reply, ttsEnabled);
      } else {
        await new Promise((r) => setTimeout(r, 380));
        if (currentPersona === 'teacher') {
          const teacherDemoReply =
            teacherMessages.length <= 1
              ? `いい質問ですね！まず「${dynamicHints[0]?.replace(/^【.*?】/, '') || '大事な条件'}」から一緒に考えてみましょう。できそうなところまで言ってみてね！`
              : 'すばらしい気づきです！もう解き方の流れがバッチリつかめましたね。このあと「しょうたに説明する」に切り替えて、自分の言葉で教えてみましょう！';
          if (teacherMessages.length > 1) {
            setTeacherReadyHandoff(true);
            setMood('aha');
            setMoodText('「バッチリ理解できたね！」');
          }
          setter((prev) => [...prev, { role: 'ai', text: teacherDemoReply }]);
        } else if (sketchDataUrl && !trimmed) {
          setMood('thinking');
          setMoodText('「わあ、図があるとわかりやすい！」');
          const reaction =
            activeQuestion.sketchReaction || '図をかいてくれてありがとう！すごくイメージしやすいよ！';
          setter((prev) => [...prev, { role: 'ai', text: reaction }]);
        } else {
          const demoFollowups = activeQuestion.demoAiFollowups || [
            {
              mood: 'thinking',
              moodText: '「なるほど〜！」',
              reply: 'おおっ、わかりやすいね！じゃあその次はどう計算すればいいの？',
              step: 2,
              stars: 2
            },
            {
              mood: 'aha',
              moodText: '「あー！わかった！！」',
              reply: 'スッキリわかったよ！自分の言葉で説明してくれてありがとう！',
              step: 3,
              stars: 3,
              summaryForParent: '自分の言葉で筋道立てて説明できました！'
            }
          ];
          const demoIdx = Math.min(step - 1, demoFollowups.length - 1);
          const next = demoFollowups[demoIdx];
          setMood(next.mood);
          setMoodText(next.moodText);
          setStep(next.step);
          setStars(next.stars);
          if (next.summaryForParent) setLastParentSummary(next.summaryForParent);
          setter((prev) => [...prev, { role: 'ai', text: next.reply, mastered: next.stars === 3 }]);
          if (next.stars === 3 && stars < 3) setDailyDone((d) => d + 1);
        }
      }
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    } finally {
      setAiThinking(false);
    }
  };

  const handleSaveTextSession = () => {
    const userLines = shotaMessages
      .filter((m) => m.role === 'user')
      .map((m) => m.text)
      .join(' ');
    handleSaveSummaryCard({
      keyPoints: [userLines || `${activeQuestion.title} を説明クリア`],
      hesitationPoint: '',
      stars,
      parentNote: lastParentSummary || 'しょうたに自分の言葉で最後まで説明してクリア！🎉'
    });
  };

  // ==================== IMPORT & PERSIST TO INDEXEDDB ====================
  const handleImportMaterial = async ({ subject: subId, code, noEquation, originalImage, answerImage, parsedPage }) => {
    const base = subjects[subId];
    const parsedQuestions =
      parsedPage?.questions && parsedPage.questions.length > 0
        ? parsedPage.questions.map((q, idx) => ({
            label: q.label || `問${idx + 1}`,
            title: q.title || `${code} とりこんだ問題`,
            meta: `小${grade} ${code} ${q.label || `問${idx + 1}`}｜再レイアウト済`,
            timeGuide: 'めやす：3分',
            formattedHtml: q.formattedHtml || q.plainText || '',
            questionHtml: q.questionHtml || '',
            conditions: q.conditions || [],
            plainText: q.plainText || '',
            opener: q.opener || `ねえ、${code}のこの問題、どうやって考えたらいいの？教えて！`,
            hints:
              Array.isArray(q.hints) && q.hints.length > 0
                ? q.hints
                : [
                    '【レベル1】問題に出てくる大事な数字や言葉を探してみよう！',
                    '【レベル2】手書きノートを開いて図や表にまとめてみよう！',
                    '【レベル3】「最初にわかることは…」から話し始めてみよう！'
                  ]
          }))
        : base.questions;

    const record = {
      id: 'print_' + Date.now(),
      grade,
      subject: subId,
      code,
      noEquation,
      originalImage: originalImage || null,
      answerImage: answerImage || null,
      questions: parsedQuestions,
      savedAt: Date.now()
    };

    try {
      await savePrintRecord(record);
      setSavedPrints((prev) => [record, ...prev]);
    } catch {
      // Non-fatal if IndexedDB is blocked in private browsing
    }

    const updated = {
      ...subjects,
      [subId]: {
        ...base,
        code,
        noEquation,
        originalImage: originalImage || base.originalImage,
        answerImage: answerImage || base.answerImage,
        activeQuestionIndex: 0,
        questions: parsedQuestions
      }
    };
    setSubjects(updated);
    setTab('study');
    switchSubject(subId, updated, 0);
    showToast(`📂 ${code} をiPadに永久保存＆${parsedQuestions.length}問に分けて表示したよ！`);
  };

  const handleSaveSettings = ({
    apiKey: k,
    ocrModel: om,
    chatModel: cm,
    liveVoice: lv,
    teacherVoice: tv,
    autoFallback: af,
    highAccuracy: ha,
    ttsEnabled: t
  }) => {
    setApiKey(k);
    setOcrModel(om);
    setChatModel(cm);
    setLiveVoice(lv || 'Puck');
    setTeacherVoice(tv || 'Kore');
    setAutoFallback(af);
    setHighAccuracy(ha);
    setTtsEnabled(t);
    localStorage.setItem(STORAGE_KEYS.apiKey, k);
    localStorage.setItem(STORAGE_KEYS.ocrModel, om);
    localStorage.setItem(STORAGE_KEYS.chatModel, cm);
    localStorage.setItem(STORAGE_KEYS.liveVoice, lv || 'Puck');
    localStorage.setItem(STORAGE_KEYS.teacherVoice, tv || 'Kore');
    localStorage.setItem(STORAGE_KEYS.autoFallback, String(af));
    localStorage.setItem(STORAGE_KEYS.highAccuracy, String(ha));
    localStorage.setItem(STORAGE_KEYS.tts, String(t));
    showToast(k ? `✨ 保存しました（しょうた:${lv || 'Puck'} / 先生:${tv || 'Kore'}）` : '⚙️ 設定を保存しました');
  };

  const handleResetDemo = () => {
    stopLiveSessionSilently();
    const fresh = createSubjectsForGrade(grade);
    setSubjects(fresh);
    setReviewItems(INITIAL_REVIEW_ITEMS);
    setDailyDone(2);
    switchSubject('math', fresh, 0);
    showToast('🔄 デモデータを初期化しました');
  };

  const dailyTarget = 3;
  const ringOffset = 84.82 * (1 - Math.min(dailyDone, dailyTarget) / dailyTarget);
  const currentHintText =
    hintLevel > 0 ? dynamicHints[Math.min(hintLevel - 1, dynamicHints.length - 1)] : null;
  const isLiveActive = liveState !== 'idle';
  const liveTimeText = `${Math.floor(liveSeconds / 60)}:${String(liveSeconds % 60).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-playful text-slate-800">
      <div className="max-w-7xl mx-auto p-3 sm:p-4 space-y-3.5">
        {/* Top iPad Navigation Bar */}
        <header className="relative bg-white border-2 border-sky-200 rounded-3xl px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 card-cute">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border-b-4"
              style={{ background: 'linear-gradient(135deg,#38bdf8,#6366f1)', borderColor: '#4338ca' }}
            >
              <NotebookMascot className="w-8 h-8" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate">おしえて！ノート</h1>

                {/* Interactive Grade Selector Pill (小3〜小6) */}
                <select
                  value={grade}
                  onChange={(e) => handleGradeChange(e.target.value)}
                  aria-label="学年を選択"
                  className="text-xs px-2.5 py-1 rounded-full font-extrabold text-white shadow-sm cursor-pointer focus:outline-none"
                  style={{ background: 'linear-gradient(90deg,#f97316,#f59e0b)' }}
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g} className="text-slate-800 bg-white">
                      小{g}・SAPIX
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => (apiKey ? setQuickModelOpen((v) => !v) : setSettingsOpen(true))}
                  className={`text-xs px-2.5 py-0.5 rounded-full font-extrabold border flex items-center gap-1 transition ${
                    apiKey
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{apiKey ? ocrModel.replace('-preview', '') : 'デモ中・API設定'}</span>
                  {apiKey && <ChevronDown className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          {/* Quick Model Popover */}
          {quickModelOpen && apiKey && (
            <div className="absolute left-4 top-16 z-40 w-80 max-w-[92vw] bg-white border-2 border-sky-300 rounded-2xl p-3.5 shadow-xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between font-extrabold text-slate-800">
                <span>⚡ モデルをクイック切替</span>
                <button type="button" onClick={() => setQuickModelOpen(false)} className="text-slate-400">
                  ✕
                </button>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-sky-700">📸 プリント読取・類題作成用</span>
                <select
                  value={ocrModel}
                  onChange={(e) => {
                    updateOcrModel(e.target.value);
                    showToast(`📸 読取モデルを ${e.target.value} に変更しました`);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                >
                  {!availableModels.some((m) => m.id === ocrModel) && <option value={ocrModel}>{ocrModel}</option>}
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.tier === 'pro' ? '⭐ ' : '⚡ '}
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-indigo-700">💬 まとめ・テキスト会話用</span>
                <select
                  value={chatModel}
                  onChange={(e) => {
                    updateChatModel(e.target.value);
                    showToast(`💬 会話モデルを ${e.target.value} に変更しました`);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                >
                  {!availableModels.some((m) => m.id === chatModel) && <option value={chatModel}>{chatModel}</option>}
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.tier === 'pro' ? '⭐ ' : '⚡ '}
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  setQuickModelOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 font-extrabold"
              >
                詳細設定・声の選択をひらく →
              </button>
            </div>
          )}

          {/* 3-Tab Switcher */}
          <nav className="flex items-center bg-slate-100 border-2 border-slate-200 rounded-2xl p-1 gap-1 overflow-x-auto no-scrollbar max-w-full">
            {[
              { id: 'study', label: '✏️ 学習（まなぶ）' },
              { id: 'review', label: '🎧 復習ノート' },
              { id: 'parent', label: '📊 保護者レポート' }
            ].map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition whitespace-nowrap ${
                    active ? 'text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                  style={active ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1 rounded-2xl bg-amber-50/70 border-2 border-amber-300/80">
              <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="13.5" fill="none" stroke="rgba(245,158,11,0.22)" strokeWidth="4.5" />
                <circle
                  cx="18"
                  cy="18"
                  r="13.5"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray="84.82"
                  strokeDashoffset={ringOffset.toFixed(2)}
                />
              </svg>
              <div className="leading-tight">
                <div className="text-xs font-extrabold tabular-nums">
                  今日 {dailyDone}/{dailyTarget}問
                </div>
                <div className="text-xs font-bold text-amber-600">
                  {dailyDone >= dailyTarget ? '🎉 目標クリア！' : `あと${dailyTarget - dailyDone}問！`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="btn-pop px-3.5 py-2 rounded-2xl text-white text-xs font-extrabold border-b-4 flex items-center gap-1.5 whitespace-nowrap shadow-sm"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderColor: '#4f46e5' }}
            >
              <span>📷</span>
              <span>教材をとりこむ</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="AI・音声設定"
              className="btn-pop w-10 h-10 rounded-2xl bg-slate-100 border-2 border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-200/70"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* ==================== TAB 1: STUDY ==================== */}
        {tab === 'study' && (
          <section className="space-y-3.5">
            {/* Subject Switcher */}
            <div className="bg-white border-2 border-slate-200 rounded-3xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 card-cute">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {SUBJECT_LIST.map((id) => {
                  const s = subjects[id];
                  const active = id === currentSubjectId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => switchSubject(id)}
                      className={`btn-pop px-3.5 py-1.5 rounded-2xl text-xs font-extrabold border-2 transition whitespace-nowrap flex items-center gap-1.5 ${
                        active ? 'text-white border-transparent shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                      style={active ? { background: s.grad } : {}}
                    >
                      <span>{s.emoji}</span>
                      <span>{s.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-xl bg-slate-100 border-2 border-slate-200 font-mono font-extrabold text-slate-700">
                  {subject.code}
                </span>
                <span
                  className="px-2.5 py-1 rounded-xl font-bold border-2"
                  style={{
                    background: 'rgba(16,185,129,0.12)',
                    borderColor: 'rgba(16,185,129,0.35)',
                    color: '#059669'
                  }}
                >
                  {subject.noEquation ? `✨ 小${grade}解法・方程式NG` : '問題のみモード'}
                </span>
              </div>
            </div>

            {/* Split-Screen Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
              <div className="lg:col-span-7 min-w-0">
                <ProblemReader
                  grade={grade}
                  subject={subject}
                  activeQuestion={activeQuestion}
                  activeQuestionIndex={activeQuestionIndex}
                  onSelectQuestion={handleSelectQuestion}
                  savedSketchUrl={savedSketchUrl}
                  onOpenSketchpad={() => setSketchOpen(true)}
                  savedPrints={savedPrints}
                  onLoadSavedPrint={handleLoadSavedPrint}
                  onDeleteSavedPrint={handleDeleteSavedPrint}
                  generatingProblem={generatingProblem}
                  onGenerateProblem={handleGenerateProblem}
                />
              </div>

              {/* Right Pane: Dual-Mode Partner (Teacher ⇄ Shota) */}
              <div
                className={`lg:col-span-5 bg-white border-2 rounded-3xl p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 card-cute transition-colors ${
                  isTeacher ? 'border-teal-300' : 'border-amber-200'
                }`}
              >
                {/* Dual-Mode Switcher */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl border-2 border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('teacher')}
                    className={`btn-pop py-2 px-2.5 rounded-xl font-extrabold transition flex items-center justify-center gap-1 ${
                      isTeacher ? 'text-white shadow-sm' : 'text-slate-600 hover:text-slate-800'
                    }`}
                    style={isTeacher ? { background: 'linear-gradient(135deg,#14b8a6,#0d9488)' } : {}}
                  >
                    <span>👩‍🏫</span>
                    <span>先生に教わる</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('shota')}
                    className={`btn-pop py-2 px-2.5 rounded-xl font-extrabold transition flex items-center justify-center gap-1 ${
                      !isTeacher ? 'text-white shadow-sm' : 'text-slate-600 hover:text-slate-800'
                    }`}
                    style={!isTeacher ? { background: 'linear-gradient(135deg,#f97316,#f59e0b)' } : {}}
                  >
                    <span>👦</span>
                    <span>しょうたに説明する</span>
                  </button>
                </div>

                {/* Partner Profile Header */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b-2 border-dashed border-slate-200">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`avatar-bob w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-sm ${
                        liveState === 'speaking'
                          ? 'border-emerald-400 ring-4 ring-emerald-200/70'
                          : isLiveActive
                          ? 'border-orange-400 ring-4 ring-orange-200/70'
                          : isTeacher
                          ? 'border-teal-300'
                          : 'border-amber-300'
                      }`}
                      style={{
                        background: isTeacher
                          ? 'linear-gradient(135deg,#ccfbf1,#99f6e4)'
                          : 'linear-gradient(135deg,#fef3c7,#fde68a)'
                      }}
                    >
                      {isTeacher ? <TeacherAvatar mood={mood} /> : <ShotaAvatar mood={mood} />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-base font-extrabold text-slate-800">
                          {isTeacher ? 'せんせい' : 'しょうた'}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-bold border ${
                            isTeacher
                              ? 'text-teal-800 bg-teal-50 border-teal-300'
                              : 'text-amber-800 bg-amber-100 border-amber-300'
                          }`}
                        >
                          {isTeacher ? `小${grade} SAPIX指導` : `${grade}年・となりの席`}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-500 truncate mt-0.5">{moodText}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowCaptions((v) => !v)}
                      title={showCaptions ? '字幕をかくす' : '字幕を表示'}
                      className="p-2 rounded-xl bg-slate-50 border-2 border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      {showCaptions ? <Captions className="w-4 h-4 text-sky-600" /> : <CaptionsOff className="w-4 h-4" />}
                    </button>
                    {!isTeacher && (
                      <div className="text-right px-2.5 py-1 rounded-2xl bg-amber-50 border-2 border-amber-200">
                        <div className="text-sm tracking-wider text-amber-500">
                          {'★'.repeat(stars)}
                          {'☆'.repeat(3 - stars)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Voice Active Banner */}
                {isLiveActive && (
                  <div className="p-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-extrabold text-emerald-800">
                        <div className="flex items-center gap-1 h-4">
                          {[0.5, 0.85, 1, 0.75, 0.6].map((mult, idx) => (
                            <span
                              key={idx}
                              className="w-1.5 rounded-full bg-emerald-500 transition-all duration-75"
                              style={{
                                height: `${Math.max(
                                  25,
                                  Math.min(100, (liveState === 'speaking' ? 0.75 : liveAudioLevel) * 100 * mult + 22)
                                )}%`
                              }}
                            />
                          ))}
                        </div>
                        <span>
                          {liveState === 'connecting'
                            ? '接続ちゅう…'
                            : liveState === 'speaking'
                            ? isTeacher
                              ? 'せんせいが話してるよ（途中で質問OK！）'
                              : 'しょうたが話してるよ（途中で話しかけてOK！）'
                            : liveMuted
                            ? '🔇 ミュート中'
                            : '🎙️ リアルタイム通話中・そのまま話してね'}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-700 shrink-0">{liveTimeText}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleLiveMute}
                        className={`btn-pop flex-1 py-2 px-3 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                          liveMuted
                            ? 'bg-amber-100 border-amber-400 text-amber-900'
                            : 'bg-white border-emerald-200 text-slate-700'
                        }`}
                      >
                        {liveMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {liveMuted ? 'ミュート解除' : '🔇 ミュート'}
                      </button>

                      <button
                        type="button"
                        onClick={handleEndLiveCall}
                        className="btn-pop flex-1 py-2 px-3 rounded-xl text-white text-xs font-extrabold border-b-4 flex items-center justify-center gap-1.5"
                        style={{ background: 'linear-gradient(135deg,#ef4444,#f97316)', borderColor: '#b91c1c' }}
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        {isTeacher ? '通話おわり' : '通話おわり・まとめを作る'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat / Live Captions Area */}
                {showCaptions ? (
                  <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ minHeight: 230, maxHeight: 350 }}>
                    {activeMessages.map((m, i) => {
                      const isUser = m.role === 'user';
                      return (
                        <div key={m.id || i} className={`flex msg-pop ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed font-medium shadow-sm ${
                              isUser
                                ? 'text-white rounded-br-sm'
                                : isTeacher
                                ? 'bg-teal-50/60 border-2 border-teal-200 text-slate-800 rounded-bl-sm'
                                : 'bg-amber-50/40 border-2 border-amber-200 text-slate-800 rounded-bl-sm'
                            }`}
                            style={isUser ? { background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' } : {}}
                          >
                            <div>{m.text}</div>
                            {!isTeacher && m.mastered && (
                              <div className="mt-2.5 pt-2 border-t-2 border-dashed border-amber-200 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-extrabold text-emerald-600 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  ★★★ 説明クリア！
                                </span>
                                <button
                                  type="button"
                                  onClick={handleSaveTextSession}
                                  className="btn-pop px-3 py-1 rounded-xl text-white font-extrabold border-b-2 text-xs"
                                  style={{ background: '#10b981', borderColor: '#059669' }}
                                >
                                  復習ノートに保存
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {livePendingCaption && (
                      <div className={`flex ${livePendingCaption.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className="max-w-[90%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed font-bold bg-slate-100 border-2 border-dashed border-slate-300 text-slate-600">
                          {livePendingCaption.text}…
                        </div>
                      </div>
                    )}

                    {aiThinking && (
                      <div className="flex justify-start msg-pop">
                        <div
                          className={`rounded-2xl px-3.5 py-2 border-2 text-xs font-bold ${
                            isTeacher
                              ? 'bg-teal-50 border-teal-200 text-teal-700'
                              : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          {isTeacher ? 'せんせいが考えているよ…' : 'しょうたが考えているよ…'}
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                ) : (
                  <div
                    className="flex-1 rounded-2xl border-2 border-dashed border-amber-200 bg-amber-50/30 flex flex-col items-center justify-center p-6 text-center space-y-2"
                    style={{ minHeight: 230 }}
                  >
                    <div className="text-3xl">🎧</div>
                    <div className="text-sm font-extrabold text-slate-700">字幕オフ（耳に集中モード）</div>
                    <p className="text-xs text-slate-500">
                      声だけを聞きながら自由に話してみよう！終わったら「通話おわり」を押してね。
                    </p>
                  </div>
                )}

                {/* Teacher -> Shota Handoff CTA */}
                {isTeacher && (
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('shota')}
                    className={`btn-pop w-full py-2.5 px-3.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 border-2 transition ${
                      teacherReadyHandoff
                        ? 'text-white border-b-4 shadow-sm'
                        : 'bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100'
                    }`}
                    style={
                      teacherReadyHandoff
                        ? { background: 'linear-gradient(135deg,#f97316,#f59e0b)', borderColor: '#c2410c' }
                        : {}
                    }
                  >
                    <span>✨ わかった！しょうたに説明してみる</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {/* 3-Stage Progressive Hint Card */}
                {currentHintText && (
                  <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-amber-800 flex items-center gap-1">
                        <Lightbulb className="w-3.5 h-3.5" />
                        ヒント（レベル {hintLevel} / {dynamicHints.length}）
                      </span>
                      <button
                        type="button"
                        onClick={() => setHintLevel(0)}
                        className="text-amber-700 font-bold hover:underline"
                      >
                        とじる
                      </button>
                    </div>
                    <p className="text-slate-800 font-bold leading-relaxed">{currentHintText}</p>
                    {hintLevel < dynamicHints.length && (
                      <button
                        type="button"
                        onClick={handleNextHint}
                        className="btn-pop px-3 py-1 rounded-xl bg-amber-400 text-amber-950 font-extrabold text-xs"
                      >
                        もうすこし詳しく見る（{hintLevel + 1}/{dynamicHints.length}）→
                      </button>
                    )}
                  </div>
                )}

                {/* Main Live Call Start + Hint + Optional Text Input */}
                <div className="space-y-2 pt-2 border-t-2 border-dashed border-slate-200">
                  {!isLiveActive && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleStartLiveCall}
                        className="btn-pop flex-1 py-3 px-4 rounded-2xl text-white text-xs sm:text-sm font-extrabold border-b-4 flex items-center justify-center gap-2 shadow-sm"
                        style={
                          isTeacher
                            ? { background: 'linear-gradient(135deg,#14b8a6,#0d9488)', borderColor: '#0f766e' }
                            : { background: 'linear-gradient(135deg,#10b981,#059669)', borderColor: '#047857' }
                        }
                      >
                        <Phone className="w-4 h-4" />
                        <span>
                          {isTeacher ? 'せんせいとリアルタイム通話する' : 'しょうたとリアルタイム通話する'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNextHint}
                        className="btn-pop py-3 px-3.5 rounded-2xl border-2 border-amber-300 bg-amber-100/80 text-amber-900 text-xs font-extrabold whitespace-nowrap shadow-sm"
                      >
                        💡 ヒント {hintLevel > 0 ? `${hintLevel}/${dynamicHints.length}` : ''}
                      </button>
                    </div>
                  )}

                  {isLiveActive && (
                    <button
                      type="button"
                      onClick={handleNextHint}
                      className="btn-pop w-full py-2 px-3 rounded-2xl border-2 border-amber-300 bg-amber-100/80 text-amber-900 text-xs font-extrabold"
                    >
                      💡 思いつかないときはヒントを見る {hintLevel > 0 ? `(${hintLevel}/${dynamicHints.length})` : ''}
                    </button>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!inputText.trim() || aiThinking) return;
                      const txt = inputText;
                      setInputText('');
                      sendTextOrSketch({ text: txt, sketchDataUrl: savedSketchUrl });
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder={
                        isTeacher
                          ? 'わからないところを文字で質問もできるよ…'
                          : '静かな場所では文字で入力して説明もできるよ…'
                      }
                      className="flex-1 min-w-0 px-3.5 py-2 rounded-2xl bg-slate-50 border-2 border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={aiThinking}
                      className="btn-pop px-3.5 py-2 rounded-2xl bg-slate-100 text-slate-700 border-2 border-slate-200 text-xs font-extrabold flex items-center gap-1 hover:bg-slate-200/70 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      送信
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ==================== TAB 2: REVIEW NOTEBOOK ==================== */}
        {tab === 'review' && (
          <ReviewNotebook
            items={reviewItems}
            subjects={subjects}
            onReStudy={(subId) => {
              setTab('study');
              switchSubject(subId);
              showToast('✏️ もう一回しょうたに説明してみよう！');
            }}
            onToast={showToast}
          />
        )}

        {/* ==================== TAB 3: PARENT REPORT ==================== */}
        {tab === 'parent' && (
          <ParentReport reviewItems={reviewItems} dailyDone={dailyDone} onToast={showToast} />
        )}
      </div>

      {/* Dedicated Full-Screen Apple Pencil Sketchpad */}
      <FullScreenSketchModal
        open={sketchOpen}
        onClose={() => setSketchOpen(false)}
        persona={persona}
        subject={subject}
        question={activeQuestion}
        hints={dynamicHints}
        hintLevel={hintLevel}
        onNextHint={handleNextHint}
        liveState={liveState}
        liveMuted={liveMuted}
        onToggleLiveMute={handleToggleLiveMute}
        onStartLiveCall={handleStartLiveCall}
        onEndLiveCall={handleEndLiveCall}
        onSendSketchLive={handleSendSketchLive}
        onSendSketchOnly={(png) => {
          if (!png) {
            showToast('✏️ 先にボードに図をかいてみよう！');
            return;
          }
          setSketchOpen(false);
          sendTextOrSketch({ sketchDataUrl: png });
        }}
        onSaveSketchPreview={(pngUrl) => setSavedSketchUrl(pngUrl)}
        initialStrokes={sketchStrokes}
        onStrokesChange={setSketchStrokes}
      />

      {/* Post-Call Summary Card Modal */}
      <SummaryCardModal
        open={summaryOpen}
        loading={summaryLoading}
        summary={summaryData}
        subject={subject}
        question={activeQuestion}
        onSave={handleSaveSummaryCard}
        onClose={() => setSummaryOpen(false)}
      />

      {/* Import & Settings Modals */}
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportMaterial}
        grade={grade}
        apiKey={apiKey}
        ocrModel={ocrModel}
        availableModels={availableModels}
        autoFallback={autoFallback}
        highAccuracy={highAccuracy}
        onOcrModelChange={updateOcrModel}
        onOpenSettings={() => setSettingsOpen(true)}
        onToast={showToast}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        ocrModel={ocrModel}
        chatModel={chatModel}
        liveVoice={liveVoice}
        teacherVoice={teacherVoice}
        availableModels={availableModels}
        autoFallback={autoFallback}
        highAccuracy={highAccuracy}
        ttsEnabled={ttsEnabled}
        onSave={handleSaveSettings}
        onModelsUpdated={setAvailableModels}
        onResetDemo={handleResetDemo}
      />

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-2xl text-white text-xs font-extrabold shadow-lg msg-pop"
          style={{ background: 'linear-gradient(135deg,#0f172a,#334155)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
