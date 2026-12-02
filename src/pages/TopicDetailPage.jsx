import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../services/supabase';
import { syllabusService } from '../services/syllabusService';
import { lessonService } from '../services/api/lessonService';
import { aiTeachingEngine } from '../services/api/aiTeachingEngine';
import { videoDiscoveryService } from '../services/api/videoDiscoveryService';
import { quizEngineService } from '../services/api/quizEngineService';
import confetti from 'canvas-confetti';
import {
  BookOpen,
  Check,
  Clock,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Video,
  FileText,
  Award,
  HelpCircle,
  Send,
  Layers,
  ChevronRight,
  Flame,
  ListOrdered,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';

function toRoman(num) {
  const romanMap = [
    { value: 50, numeral: 'L' },
    { value: 40, numeral: 'XL' },
    { value: 10, numeral: 'X' },
    { value: 9, numeral: 'IX' },
    { value: 5, numeral: 'V' },
    { value: 4, numeral: 'IV' },
    { value: 1, numeral: 'I' },
  ];
  let n = parseInt(num, 10);
  if (isNaN(n) || n <= 0) return String(num || 1);
  let res = '';
  for (const { value, numeral } of romanMap) {
    while (n >= value) {
      res += numeral;
      n -= value;
    }
  }
  return res || String(num);
}

export default function TopicDetailPage() {
  const { syllabusId: paramSyllabusId, courseId, topicId } = useParams();
  const syllabusId = paramSyllabusId || courseId;
  const { subjects, toggleTopicCompletion, markTopicInProgress } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Keep latest subjects ref without re-triggering lesson reload loop
  const subjectsRef = useRef(subjects);
  subjectsRef.current = subjects;

  // Subject and Topic Hierarchy State
  const [subject, setSubject] = useState(null);
  const [topic, setTopic] = useState(null);
  const [unit, setUnit] = useState(null);
  const [prevTopic, setPrevTopic] = useState(null);
  const [nextTopic, setNextTopic] = useState(null);
  const [isCompleted, setIsCompleted] = useState(false);

  // Lesson Content State
  const [lessonContent, setLessonContent] = useState(null);
  const [lessonId, setLessonId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [error, setError] = useState(null);
  const [learningLevel] = useState('intermediate');
  const [reloadNonce, setReloadNonce] = useState(0);

  // YouTube Videos State
  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videoNotice, setVideoNotice] = useState(null);

  // Topic-Specific Interactive Quiz State
  const [quizDifficulty, setQuizDifficulty] = useState('medium');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  // Contextual AI Doubt Solver State
  const [doubtInput, setDoubtInput] = useState('');
  const [doubts, setDoubts] = useState([]);
  const [isAnsweringDoubt, setIsAnsweringDoubt] = useState(false);

  // 1. Load Subject, Topic Metadata, Progress Status, and Cached/Generated Lesson
  useEffect(() => {
    let isMounted = true;

    async function loadSubjectAndTopic() {
      setLoading(true);
      setError(null);
      setLessonContent(null);
      setSelectedAnswers({});
      setQuizSubmitted(false);
      setQuizResult(null);
      setQuizError(null);
      setDoubts([]);

      try {
        // Find subject from context ref or database
        let currentSubject = subjectsRef.current.find((s) => s.id === syllabusId);
        if (!currentSubject && syllabusId) {
          currentSubject = await syllabusService.getSubjectById(syllabusId, user?.id);
        }

        if (!currentSubject) {
          if (isMounted) {
            setError('Subject could not be located. Please return to your subjects dashboard.');
            setLoading(false);
          }
          return;
        }

        if (isMounted) setSubject(currentSubject);

        // Find topic and unit in exact syllabus order
        const units = currentSubject.units || [];
        let foundTopic = null;
        let foundUnit = null;
        const flatTopics = [];

        for (const u of units) {
          for (const t of u.topics || []) {
            flatTopics.push({ ...t, unitId: u.id, unitTitle: u.title, unitNumber: u.unitNumber });
            if (t.id === topicId) {
              foundTopic = t;
              foundUnit = u;
            }
          }
        }

        if (!foundTopic) {
          if (isMounted) {
            setError('Topic could not be found in this syllabus.');
            setLoading(false);
          }
          return;
        }

        // Preserve expanded unit in sessionStorage for smooth back navigation
        if (currentSubject.id && foundUnit?.id) {
          sessionStorage.setItem(`studypath_expanded_unit_${currentSubject.id}`, foundUnit.id);
        }

        // Sequential Prev/Next topic
        const currentIndex = flatTopics.findIndex((t) => t.id === topicId);
        const pTopic = currentIndex > 0 ? flatTopics[currentIndex - 1] : null;
        const nTopic = currentIndex < flatTopics.length - 1 ? flatTopics[currentIndex + 1] : null;

        if (isMounted) {
          setTopic(foundTopic);
          setUnit(foundUnit);
          setPrevTopic(pTopic);
          setNextTopic(nTopic);
          setIsCompleted(Boolean(foundTopic.completed));
        }

        // Mark topic as 'in_progress' on open (unless already completed)
        if (!foundTopic.completed && markTopicInProgress) {
          markTopicInProgress(currentSubject.id, foundTopic.id).catch(() => {});
        }

        // 2. Load from cache or generate topic content
        await loadOrGenerateContent({
          topicObj: foundTopic,
          subjectObj: currentSubject,
          unitObj: foundUnit,
          userId: user?.id,
          level: learningLevel,
          isMounted,
        });
      } catch (err) {
        console.error('[TopicDetailPage] Initialization error:', err);
        if (isMounted) {
          setError(err.message || 'Error initializing topic learning page.');
          setLoading(false);
        }
      }
    }

    loadSubjectAndTopic();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    return () => {
      isMounted = false;
    };
  }, [syllabusId, topicId, user?.id, reloadNonce]);

  const loadOrGenerateContent = async ({
    topicObj,
    subjectObj,
    unitObj,
    userId,
    level,
    isMounted = true,
  }) => {
    const topicName = topicObj.name || topicObj.title;
    const subjectName = subjectObj.name || subjectObj.title;
    const unitTitle = unitObj?.title || '';

    try {
      // Step A: Check cached lesson in Supabase / localStorage
      const cached = await lessonService.getLessonByTopicId(topicObj.id, userId);
      if (cached && cached.content_json) {
        const parsed =
          typeof cached.content_json === 'string'
            ? JSON.parse(cached.content_json)
            : cached.content_json;

        if (isMounted) {
          setLessonContent(parsed);
          setLessonId(cached.id);
          setQuizQuestions(Array.isArray(parsed.quizQuestions) ? parsed.quizQuestions : []);
          setLoading(false);
        }

        loadYouTubeVideos(topicName, subjectName, unitTitle, cached.id);
        return;
      }

      // Step B: Generate on-demand via Groq Edge Function (single request, persisted by Edge Function)
      if (isMounted) setGeneratingAi(true);

      const sourceContext = [
        `Subject: ${subjectName}`,
        unitTitle ? `Unit: ${unitTitle}` : '',
        topicObj.description ? `Topic Notes: ${topicObj.description}` : '',
        Array.isArray(topicObj.subtopics) && topicObj.subtopics.length > 0
          ? `Subtopics: ${topicObj.subtopics.join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const generated = await aiTeachingEngine.generateLesson({
        topicTitle: topicName,
        subjectName,
        unitTitle,
        subtopics: topicObj.subtopics || [],
        sourceText: sourceContext,
        learningLevel: level || 'intermediate',
        courseId: subjectObj.id,
        topicId: topicObj.id,
        strictRemote: isSupabaseConfigured(),
      });

      const parsedContent = generated.content;
      const isPersistedUuid =
        generated.lessonId &&
        !String(generated.lessonId).startsWith('lesson-') &&
        !String(generated.lessonId).startsWith('temp-');

      let resolvedLessonId = generated.lessonId;

      // Only save via lessonService if Edge Function didn't already persist it (e.g. offline mode)
      if (!isPersistedUuid) {
        const saved = await lessonService.saveLesson({
          title: topicName,
          content: parsedContent,
          learningLevel: level || 'intermediate',
          syllabusId: subjectObj.id,
          topicId: topicObj.id,
          userId,
        });
        resolvedLessonId = saved?.id || resolvedLessonId;
      } else {
        // Cache locally without creating a duplicate Supabase row
        try {
          const local = JSON.parse(localStorage.getItem('study_saved_lessons') || '[]');
          const entry = {
            id: resolvedLessonId,
            title: topicName,
            content_json: parsedContent,
            learning_level: level || 'intermediate',
            course_id: subjectObj.id,
            syllabus_id: subjectObj.id,
            topic_id: topicObj.id,
            created_at: new Date().toISOString(),
          };
          const filtered = local.filter((l) => l.topic_id !== topicObj.id && l.id !== resolvedLessonId);
          filtered.unshift(entry);
          localStorage.setItem('study_saved_lessons', JSON.stringify(filtered.slice(0, 50)));
        } catch (_) {}
      }

      if (isMounted) {
        setLessonContent(parsedContent);
        setLessonId(resolvedLessonId);
        setQuizQuestions(Array.isArray(parsedContent.quizQuestions) ? parsedContent.quizQuestions : []);
        setLoading(false);
        setGeneratingAi(false);
      }

      loadYouTubeVideos(topicName, subjectName, unitTitle, resolvedLessonId);
    } catch (genErr) {
      console.error('[TopicDetailPage] Content generation error:', genErr);
      if (isMounted) {
        setError(genErr.message || 'Failed to generate learning content. Please retry.');
        setLoading(false);
        setGeneratingAi(false);
      }
    }
  };

  // 3. Load YouTube Videos using Topic + Subject + Unit Context
  const loadYouTubeVideos = async (topicTitle, subjectName, unitTitle, currentLessonId) => {
    setVideosLoading(true);
    setVideoNotice(null);
    try {
      const res = await videoDiscoveryService.searchVideos({
        topicTitle,
        subjectName,
        unitTitle,
        lessonId: currentLessonId,
      });

      setVideos(res.videos || []);
      if (!res.isConfigured || res.error) {
        setVideoNotice(res.error || 'YouTube Data API is not configured.');
      }
    } catch (vErr) {
      setVideoNotice(vErr.message);
    } finally {
      setVideosLoading(false);
    }
  };

  // 4. Toggle Topic Completion
  const handleToggleCompleted = async () => {
    if (!syllabusId || !topicId) return;
    const res = await toggleTopicCompletion(syllabusId, topicId);
    if (res?.success) {
      const newStatus = res.completed;
      setIsCompleted(newStatus);
      if (topic) {
        setTopic({ ...topic, completed: newStatus, status: newStatus ? 'completed' : 'in_progress' });
      }
      if (newStatus) {
        confetti({
          particleCount: 75,
          spread: 60,
          origin: { y: 0.7 },
        });
      }
    }
  };

  // 5. Generate Topic-Specific Quiz by Difficulty (Easy / Medium / Hard)
  const handleGenerateDifficultyQuiz = async (targetDifficulty = quizDifficulty) => {
    const topicTitle = topic?.name || lessonContent?.lessonTitle || '';
    if (!topicTitle || quizLoading) return;

    setQuizDifficulty(targetDifficulty);
    setQuizLoading(true);
    setQuizError(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);

    try {
      const lessonSummary = [
        lessonContent?.definition || '',
        lessonContent?.simpleIntroduction || '',
        ...(lessonContent?.detailedExplanation || []).map((s) => `${s.title}: ${s.content}`),
      ]
        .filter(Boolean)
        .join('\n');

      const generated = await aiTeachingEngine.generateQuiz({
        topicTitle,
        subjectName: subject?.name || subject?.title || '',
        unitTitle: unit?.title || '',
        lessonText: lessonSummary,
        difficulty: targetDifficulty,
        existingQuestions: quizQuestions.map((q) => q.question),
        strictRemote: isSupabaseConfigured(),
      });

      if (!Array.isArray(generated) || generated.length === 0) {
        throw new Error('Quiz generation returned no questions. Please retry.');
      }

      setQuizQuestions(generated);
    } catch (qErr) {
      console.error('[TopicDetailPage] Quiz generation error:', qErr);
      setQuizError(qErr.message || 'Failed to generate quiz questions for this topic.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSelectQuizOption = (qKey, optionText) => {
    if (quizSubmitted) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [qKey]: optionText,
    }));
  };

  const handleSubmitQuiz = async () => {
    if (isSubmittingQuiz || quizQuestions.length === 0) return;
    setIsSubmittingQuiz(true);
    try {
      const evaluation = await quizEngineService.submitQuizAttempt({
        lessonId: lessonId || `temp-${topicId}`,
        topicId: topic?.id || topicId,
        answers: selectedAnswers,
        quizQuestions,
        userId: user?.id || null,
        updateTopicStatus: false, // Keep "Mark as Completed" explicit
      });
      setQuizResult(evaluation);
      setQuizSubmitted(true);
      if (evaluation.percentage >= 80) {
        confetti({
          particleCount: 70,
          spread: 60,
          origin: { y: 0.7 },
        });
      }
    } catch (err) {
      setQuizError(err.message || 'Unable to score quiz. Please try again.');
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const handleRetryQuiz = () => {
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);
  };

  // 6. Ask Follow-up Doubt
  const handleAskDoubt = async (e) => {
    e.preventDefault();
    const q = doubtInput.trim();
    if (!q || isAnsweringDoubt) return;

    setDoubtInput('');
    setIsAnsweringDoubt(true);

    const newDoubt = {
      id: `doubt-${Date.now()}`,
      question: q,
      answer: null,
      loading: true,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setDoubts((prev) => [...prev, newDoubt]);

    try {
      const res = await aiTeachingEngine.askDoubt({
        question: q,
        topicTitle: topic?.name || 'Topic',
        lessonContext: lessonContent?.definition || lessonContent?.simpleIntroduction || '',
        sourceExcerpt: unit?.title || '',
        learningLevel,
      });

      setDoubts((prev) =>
        prev.map((d) =>
          d.id === newDoubt.id
            ? {
                ...d,
                answer: res.answer,
                suggestedFollowUps: res.suggestedFollowUps || [],
                loading: false,
              }
            : d
        )
      );
    } catch (dErr) {
      setDoubts((prev) =>
        prev.map((d) =>
          d.id === newDoubt.id
            ? {
                ...d,
                answer: `Unable to retrieve answer: ${dErr.message}.`,
                loading: false,
              }
            : d
        )
      );
    } finally {
      setIsAnsweringDoubt(false);
    }
  };

  // Loading Screen
  if (loading || generatingAi) {
    return (
      <div className="max-w-4xl mx-auto py-20 px-4 text-center space-y-4">
        <RefreshCw className="w-9 h-9 text-crimson animate-spin mx-auto" />
        <h2 className="text-xl sm:text-2xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
          {generatingAi ? 'Generating Topic Lesson Content...' : 'Loading Topic...'}
        </h2>
        <p className="text-xs sm:text-sm text-[#737373] max-w-lg mx-auto leading-relaxed">
          Synthesizing topic definition, detailed explanation, exam preparation notes, and topic quiz grounded in your syllabus.
        </p>
      </div>
    );
  }

  // Error Screen with Retry
  if (error || !lessonContent) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto border border-red-200 dark:border-red-900/50">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-headline font-bold text-swiss-black dark:text-white">Topic Learning Unavailable</h2>
        <p className="text-xs sm:text-sm text-[#737373] leading-relaxed">{error || 'Could not load topic content.'}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-crimson hover:bg-crimson-hover text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Retry Generation
          </button>
          <button
            type="button"
            onClick={() => navigate(unit?.id ? `/study/${syllabusId}?unit=${unit.id}` : `/study/${syllabusId}`)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 text-xs font-headline font-bold uppercase tracking-wider transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Syllabus
          </button>
        </div>
      </div>
    );
  }

  const topicTitle = topic?.name || lessonContent.lessonTitle || 'Topic Learning';
  const unitRoman = toRoman(unit?.unitNumber || 1);
  const cleanUnitTitle = (unit?.title || `Unit ${unitRoman}`)
    .replace(/^(?:UNIT|MODULE|CHAPTER)\s+[IVXL0-9]+[:\s\-–]*/i, '')
    .trim();
  const unitDisplayLabel = cleanUnitTitle ? `Unit ${unitRoman} – ${cleanUnitTitle}` : `Unit ${unitRoman}`;
  const unitBreadcrumbLabel = `Unit ${unitRoman}`;
  const subjectName = subject?.name || subject?.title || 'Subject';
  const returnToUnitUrl = unit?.id ? `/study/${syllabusId}?unit=${unit.id}` : `/study/${syllabusId}`;

  const topicDefinition = lessonContent.definition || lessonContent.simpleIntroduction;
  const examPrep = lessonContent.examPreparation || {};
  const importantPoints = examPrep.importantPoints?.length ? examPrep.importantPoints : lessonContent.keyPoints || [];
  const shortRevisionNotes = examPrep.shortRevisionNotes || lessonContent.revisionNotes || '';
  const importantDefinitions = examPrep.importantDefinitions?.length
    ? examPrep.importantDefinitions
    : lessonContent.keyDefinitions || [];
  const shortQuestions = examPrep.shortAnswerQuestions?.length
    ? examPrep.shortAnswerQuestions
    : lessonContent.practiceQuestions || [];
  const longQuestions = examPrep.longAnswerQuestions || [];

  const allQuestionsAnswered =
    quizQuestions.length > 0 &&
    quizQuestions.every((q) => Boolean(selectedAnswers[q.id || q.question]));

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8 space-y-8 animate-fadeIn">
      {/* Top Breadcrumb & Return Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border dark:border-[#262626]">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#737373] font-medium font-headline flex-wrap">
          <Link to={returnToUnitUrl} className="hover:text-crimson transition-colors truncate max-w-[180px]">
            {subjectName}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#737373]" />
          <Link to={returnToUnitUrl} className="hover:text-crimson transition-colors truncate max-w-[160px]">
            {unitBreadcrumbLabel}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#737373]" />
          <span className="text-swiss-black dark:text-white font-bold truncate max-w-[220px]">
            {topicTitle}
          </span>
        </nav>

        <button
          type="button"
          onClick={() => navigate(returnToUnitUrl)}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#737373] hover:text-crimson transition-colors uppercase tracking-wider self-start sm:self-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to {unitBreadcrumbLabel}
        </button>
      </div>

      {/* A. TOPIC HEADER CARD */}
      <div className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson">
              {subjectName}
            </span>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-swiss-black dark:text-white">
              {unitDisplayLabel}
            </span>
            {lessonContent.topicComplexity && (
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-neutral-100 dark:bg-[#222222] text-[#737373]">
                {lessonContent.topicComplexity} depth
              </span>
            )}
          </div>

          <span
            className={`text-xs font-mono font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
              isCompleted
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800'
            }`}
          >
            {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
            <span>{isCompleted ? 'Completed' : 'In Progress'}</span>
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-headline font-bold text-swiss-black dark:text-white tracking-tight leading-tight">
            {topicTitle}
          </h1>
          {Array.isArray(topic?.subtopics) && topic.subtopics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-mono text-[#737373]">Syllabus subtopics:</span>
              {topic.subtopics.map((st, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-mono px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#222222] border border-swiss-border dark:border-[#333333] text-swiss-black dark:text-[#d4d4d4]"
                >
                  {st}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Header Navigation & Mark as Completed */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-4 border-t border-swiss-border dark:border-[#262626]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!prevTopic}
              onClick={() => prevTopic && navigate(`/study/${syllabusId}/topic/${prevTopic.id}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-swiss-border dark:border-[#333333] hover:border-crimson disabled:opacity-40 disabled:cursor-not-allowed text-xs font-headline font-bold text-swiss-black dark:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous Topic</span>
            </button>
            <button
              type="button"
              disabled={!nextTopic}
              onClick={() => nextTopic && navigate(`/study/${syllabusId}/topic/${nextTopic.id}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-swiss-border dark:border-[#333333] hover:border-crimson disabled:opacity-40 disabled:cursor-not-allowed text-xs font-headline font-bold text-swiss-black dark:text-white transition-colors"
            >
              <span>Next Topic</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleCompleted}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-headline font-bold uppercase tracking-wider transition-all shadow-xs ${
              isCompleted
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-crimson hover:bg-crimson-hover text-white'
            }`}
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>{isCompleted ? 'Completed ✓ (Undo)' : 'Mark as Completed'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* B. TOPIC DEFINITION                                                       */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-swiss-border dark:border-[#262626]">
          <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
            B
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Definition
            </h2>
            <p className="text-xs text-[#737373]">Clear academic definition of {topicTitle}</p>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-lg bg-swiss-surface/70 dark:bg-[#1f1f1f] border-l-4 border-crimson">
          <p className="text-sm sm:text-base text-swiss-black dark:text-[#e5e5e5] leading-relaxed font-medium">
            {topicDefinition}
          </p>
        </div>

        {lessonContent.simpleIntroduction &&
          lessonContent.definition &&
          lessonContent.simpleIntroduction !== lessonContent.definition && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                Context & Intuition
              </h3>
              <p className="text-xs sm:text-sm text-[#525252] dark:text-[#b3b3b3] leading-relaxed">
                {lessonContent.simpleIntroduction}
              </p>
            </div>
          )}

        {lessonContent.learningObjectives && lessonContent.learningObjectives.length > 0 && (
          <div className="pt-3 border-t border-swiss-border dark:border-[#262626] space-y-2.5">
            <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#737373]">
              Learning Objectives
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {lessonContent.learningObjectives.map((obj, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-[#fafafa] dark:bg-[#141414] border border-swiss-border dark:border-[#262626] text-xs text-swiss-black dark:text-[#d4d4d4]"
                >
                  <CheckCircle2 className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
                  <span>{obj}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* C. DETAILED EXPLANATION                                                   */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 pb-3 border-b border-swiss-border dark:border-[#262626]">
          <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
            C
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Detailed Explanation
            </h2>
            <p className="text-xs text-[#737373]">
              Core concepts, working principles, examples, and formulas tailored to topic complexity
            </p>
          </div>
        </div>

        {/* Structured Steps */}
        <div className="space-y-4">
          {(lessonContent.detailedExplanation || []).map((step, idx) => (
            <div
              key={idx}
              className="p-5 sm:p-6 rounded-lg bg-swiss-surface/60 dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] space-y-3"
            >
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-md bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                  {step.stepNumber || idx + 1}
                </span>
                <h3 className="font-headline font-bold text-base text-swiss-black dark:text-white tracking-tight">
                  {step.title}
                </h3>
              </div>
              <div className="text-xs sm:text-sm text-swiss-black dark:text-[#d4d4d4] leading-relaxed whitespace-pre-wrap pl-10">
                {step.content}
              </div>
            </div>
          ))}
        </div>

        {/* Optional Visual / Architecture Diagram */}
        {lessonContent.diagramOrVisual && lessonContent.diagramOrVisual.trim().length > 0 && (
          <div className="pt-2 space-y-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-2">
              <Layers className="w-4 h-4 text-crimson" />
              Visual / Architecture Diagram
            </h3>
            <pre className="p-4 rounded-lg bg-swiss-surface dark:bg-[#121212] border border-swiss-border dark:border-[#262626] text-xs font-mono text-swiss-black dark:text-[#e5e5e5] overflow-x-auto leading-relaxed">
              {lessonContent.diagramOrVisual}
            </pre>
          </div>
        )}

        {/* Advantages & Limitations + Applications (when relevant) */}
        {((lessonContent.advantagesAndLimitations?.advantages?.length > 0) ||
          (lessonContent.advantagesAndLimitations?.limitations?.length > 0) ||
          (lessonContent.applications?.length > 0)) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {(lessonContent.advantagesAndLimitations?.advantages?.length > 0 ||
              lessonContent.advantagesAndLimitations?.limitations?.length > 0) && (
              <div className="p-4 rounded-lg bg-swiss-surface/60 dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] space-y-3">
                {lessonContent.advantagesAndLimitations?.advantages?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                      Advantages
                    </h4>
                    <ul className="space-y-1 text-xs text-swiss-black dark:text-[#d4d4d4] list-disc list-inside">
                      {lessonContent.advantagesAndLimitations.advantages.map((adv, idx) => (
                        <li key={idx}>{adv}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {lessonContent.advantagesAndLimitations?.limitations?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson mb-1.5">
                      Limitations
                    </h4>
                    <ul className="space-y-1 text-xs text-swiss-black dark:text-[#d4d4d4] list-disc list-inside">
                      {lessonContent.advantagesAndLimitations.limitations.map((lim, idx) => (
                        <li key={idx}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {lessonContent.applications?.length > 0 && (
              <div className="p-4 rounded-lg bg-swiss-surface/60 dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] space-y-2">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson">
                  Key Applications
                </h4>
                <ul className="space-y-1.5 text-xs text-swiss-black dark:text-[#d4d4d4] list-disc list-inside">
                  {lessonContent.applications.map((app, idx) => (
                    <li key={idx}>{app}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Worked Examples */}
        {lessonContent.workedExamples && lessonContent.workedExamples.length > 0 && (
          <div className="pt-4 border-t border-swiss-border dark:border-[#262626] space-y-4">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-crimson" />
              Examples & Worked Walkthroughs
            </h3>
            <div className="space-y-3">
              {lessonContent.workedExamples.map((ex, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-lg bg-white dark:bg-[#141414] border border-swiss-border dark:border-[#262626] space-y-3"
                >
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-crimson/10 text-crimson">
                    Example {idx + 1}
                  </span>
                  <p className="font-headline font-bold text-sm text-swiss-black dark:text-white">
                    {ex.problem}
                  </p>
                  <div className="p-3.5 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] font-mono text-xs text-swiss-black dark:text-[#e5e5e5] border border-swiss-border dark:border-[#333333] whitespace-pre-wrap">
                    <span className="text-[#737373] font-sans font-semibold block mb-1">Solution:</span>
                    {ex.solution}
                  </div>
                  {ex.explanation && (
                    <p className="text-xs text-[#737373] dark:text-[#a3a3a3] leading-relaxed">
                      <strong className="text-swiss-black dark:text-white font-semibold">Walkthrough:</strong> {ex.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Formulas & Equations (when relevant) */}
        {lessonContent.equationsAndFormulas && lessonContent.equationsAndFormulas.length > 0 && (
          <div className="pt-4 border-t border-swiss-border dark:border-[#262626] space-y-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
              <ListOrdered className="w-3.5 h-3.5" />
              Important Formulas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {lessonContent.equationsAndFormulas.map((eq, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-white dark:bg-[#141414] border border-swiss-border dark:border-[#262626] space-y-2"
                >
                  <div className="font-mono text-xs font-bold text-swiss-black dark:text-white bg-swiss-surface dark:bg-[#1f1f1f] p-2.5 rounded border border-swiss-border dark:border-[#333333]">
                    {eq.formula}
                  </div>
                  <p className="text-xs text-[#737373] leading-relaxed">{eq.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* D. EXAM PREPARATION (AI-GENERATED SUPPLEMENTARY MATERIAL)                 */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-swiss-border dark:border-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
              D
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
                Exam Preparation & Revision Notes
              </h2>
              <p className="text-xs text-[#737373]">
                Important points, revision notes, definitions, and practice questions
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 self-start sm:self-auto">
            <ShieldAlert className="w-3.5 h-3.5" />
            AI-Generated Supplementary Material
          </span>
        </div>

        <p className="text-[11px] font-mono text-[#737373] bg-swiss-surface dark:bg-[#1a1a1a] px-3 py-2 rounded border border-swiss-border dark:border-[#262626]">
          Note: The revision notes and practice questions below are AI-generated study aids aligned to your syllabus topic—not verified previous-year university question papers.
        </p>

        {/* Short Revision Notes */}
        {shortRevisionNotes && (
          <div className="p-5 rounded-lg bg-swiss-surface dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-crimson uppercase tracking-wider">
              <FileText className="w-4 h-4" />
              <span>Short Revision Notes</span>
            </div>
            <div className="text-xs sm:text-sm text-swiss-black dark:text-[#d4d4d4] leading-relaxed whitespace-pre-wrap">
              {shortRevisionNotes}
            </div>
          </div>
        )}

        {/* Important Points */}
        {importantPoints.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              Important Points
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-swiss-black dark:text-[#d4d4d4]">
              {importantPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-crimson mt-1.5 shrink-0" />
                  <span className="leading-relaxed">{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Important Definitions */}
        {importantDefinitions.length > 0 && (
          <div className="pt-3 border-t border-swiss-border dark:border-[#262626] space-y-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Important Definitions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {importantDefinitions.map((def, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#262626] space-y-1"
                >
                  <div className="font-mono text-xs font-bold text-crimson uppercase tracking-wider">
                    {def.term}
                  </div>
                  <p className="text-xs text-swiss-black dark:text-[#d4d4d4] leading-relaxed">
                    {def.definition}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Possible Short-Answer & Long-Answer Questions */}
        {(shortQuestions.length > 0 || longQuestions.length > 0) && (
          <div className="pt-3 border-t border-swiss-border dark:border-[#262626] grid grid-cols-1 md:grid-cols-2 gap-4">
            {shortQuestions.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  Possible Short-Answer Questions
                </h3>
                <div className="space-y-2">
                  {shortQuestions.map((pq, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-swiss-surface dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] text-xs text-swiss-black dark:text-[#d4d4d4] flex items-start gap-2"
                    >
                      <span className="font-mono font-bold text-crimson shrink-0">S{idx + 1}:</span>
                      <span>{pq}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {longQuestions.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  Possible Long-Answer Questions
                </h3>
                <div className="space-y-2">
                  {longQuestions.map((lq, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-swiss-surface dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] text-xs text-swiss-black dark:text-[#d4d4d4] flex items-start gap-2"
                    >
                      <span className="font-mono font-bold text-crimson shrink-0">L{idx + 1}:</span>
                      <span>{lq}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* E. TOPIC-SPECIFIC QUIZ                                                    */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-swiss-border dark:border-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
              E
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
                Topic Practice Quiz
              </h2>
              <p className="text-xs text-[#737373]">
                Test understanding of {topicTitle} ({unitBreadcrumbLabel})
              </p>
            </div>
          </div>

          {/* Difficulty Selector (Easy / Medium / Hard) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-lg bg-swiss-surface dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626]">
              {['easy', 'medium', 'hard'].map((diff) => (
                <button
                  key={diff}
                  type="button"
                  disabled={quizLoading}
                  onClick={() => handleGenerateDifficultyQuiz(diff)}
                  className={`px-3 py-1 text-xs font-mono font-bold uppercase rounded-md transition-all ${
                    quizDifficulty === diff
                      ? 'bg-crimson text-white'
                      : 'text-[#737373] hover:text-swiss-black dark:hover:text-white'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={quizLoading}
              onClick={() => handleGenerateDifficultyQuiz(quizDifficulty)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-swiss-border dark:border-[#333333] hover:border-crimson text-xs font-mono font-bold text-swiss-black dark:text-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quizLoading ? 'animate-spin text-crimson' : ''}`} />
              <span>New Quiz</span>
            </button>
          </div>
        </div>

        {/* Quiz Loading */}
        {quizLoading ? (
          <div className="py-10 text-center space-y-3">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto text-crimson" />
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#737373]">
              Generating {quizDifficulty} difficulty questions for {topicTitle}...
            </p>
          </div>
        ) : quizError ? (
          <div className="p-6 rounded-lg bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/30 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-crimson mx-auto" />
            <p className="text-xs sm:text-sm text-crimson font-mono">{quizError}</p>
            <button
              type="button"
              onClick={() => handleGenerateDifficultyQuiz(quizDifficulty)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-crimson hover:bg-crimson-hover text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry Quiz Generation
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Quiz Score Summary (shown ONLY after submit) */}
            {quizSubmitted && quizResult && (
              <div className="p-5 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-crimson">
                    Quiz Evaluation Result
                  </span>
                  <h3 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white">
                    Score: {quizResult.score} / {quizResult.totalQuestions} ({quizResult.percentage}%)
                  </h3>
                  <p className="text-xs text-[#737373]">
                    {quizResult.passed
                      ? 'Strong grasp of this topic. Click "Mark as Completed" when you finish studying.'
                      : 'Review the explanations below and retry the quiz to reinforce your understanding.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryQuiz}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-900 hover:bg-crimson dark:bg-white dark:text-neutral-900 dark:hover:bg-crimson dark:hover:text-white text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retry Quiz
                </button>
              </div>
            )}

            {/* Question Cards (Answers NEVER revealed before submission) */}
            {quizQuestions.map((q, qIdx) => {
              const qKey = q.id || q.question;
              const selectedOpt = selectedAnswers[qKey];
              const isCorrect = quizSubmitted && selectedOpt?.trim().toLowerCase() === q.correctAnswer?.trim().toLowerCase();

              return (
                <div
                  key={qKey || qIdx}
                  className={`p-5 sm:p-6 rounded-lg border space-y-4 transition-all ${
                    quizSubmitted
                      ? isCorrect
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                        : 'bg-red-50/40 dark:bg-red-950/20 border-red-300 dark:border-red-800'
                      : 'bg-white dark:bg-[#171717] border-swiss-border dark:border-[#262626]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded bg-swiss-surface dark:bg-[#262626] text-swiss-black dark:text-white font-mono font-bold text-xs flex items-center justify-center shrink-0 border border-swiss-border dark:border-[#333333] mt-0.5">
                        {qIdx + 1}
                      </span>
                      <h3 className="font-headline font-bold text-sm sm:text-base text-swiss-black dark:text-white leading-snug">
                        {q.question}
                      </h3>
                    </div>

                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-[#737373] shrink-0">
                      {q.difficulty || quizDifficulty}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 pl-9">
                    {(q.options || []).map((opt, optIdx) => {
                      const isOptionSelected = selectedOpt === opt;
                      const isOptionCorrect = opt?.trim().toLowerCase() === q.correctAnswer?.trim().toLowerCase();

                      let optionStyle =
                        'bg-white dark:bg-[#121212] border-swiss-border dark:border-[#262626] text-swiss-black dark:text-[#d4d4d4] hover:border-crimson';

                      if (!quizSubmitted && isOptionSelected) {
                        optionStyle =
                          'bg-swiss-surface dark:bg-[#242424] border-crimson text-swiss-black dark:text-white font-semibold';
                      } else if (quizSubmitted) {
                        if (isOptionCorrect) {
                          optionStyle =
                            'bg-emerald-100 dark:bg-emerald-900/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold';
                        } else if (isOptionSelected) {
                          optionStyle =
                            'bg-red-100 dark:bg-red-900/40 border-red-500 text-red-900 dark:text-red-200 font-bold';
                        } else {
                          optionStyle =
                            'bg-neutral-50 dark:bg-[#1a1a1a] border-swiss-border/50 dark:border-[#262626] opacity-60 text-[#737373]';
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => handleSelectQuizOption(qKey, opt)}
                          className={`p-3 rounded-lg text-left text-xs sm:text-sm font-medium border transition-all flex items-center justify-between ${optionStyle}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[#737373] font-bold">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span>{opt}</span>
                          </div>
                          {quizSubmitted && isOptionCorrect && (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Feedback & Explanation shown ONLY after submission */}
                  {quizSubmitted && (
                    <div className="ml-9 p-4 rounded-lg bg-white dark:bg-[#121212] border border-swiss-border dark:border-[#262626] space-y-1.5 animate-fadeIn">
                      <div className="flex items-center gap-2 text-xs font-headline font-bold">
                        <span className={isCorrect ? 'text-emerald-600' : 'text-crimson'}>
                          {isCorrect ? '✓ Correct Answer!' : '✗ Incorrect Answer'}
                        </span>
                        <span className="text-swiss-border dark:text-[#333333]">•</span>
                        <span className="text-[#737373]">
                          Correct: <strong className="text-swiss-black dark:text-white">{q.correctAnswer}</strong>
                        </span>
                      </div>
                      {q.explanation && (
                        <p className="text-xs text-[#525252] dark:text-[#a3a3a3] leading-relaxed">
                          <strong className="text-swiss-black dark:text-white">Explanation:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Submit Quiz Action Bar */}
            {!quizSubmitted && quizQuestions.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <span className="text-xs font-mono text-[#737373]">
                  Answered {Object.keys(selectedAnswers).length} of {quizQuestions.length} questions
                </span>
                <div className="flex items-center gap-3">
                  {lessonId && !String(lessonId).startsWith('lesson-') && (
                    <Link
                      to={`/lessons/${lessonId}/quiz`}
                      className="text-xs font-mono font-bold text-[#737373] hover:text-crimson underline underline-offset-4"
                    >
                      Open Full-Screen Quiz
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={isSubmittingQuiz || !allQuestionsAnswered}
                    onClick={handleSubmitQuiz}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-crimson hover:bg-crimson-hover disabled:opacity-40 text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors shadow-xs"
                  >
                    {isSubmittingQuiz ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" /> Evaluating...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Submit Quiz
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* F. VIDEO LECTURES                                                         */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-swiss-border dark:border-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
              F
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
                Video Lectures
              </h2>
              <p className="text-xs text-[#737373]">
                Lectures matching "{topicTitle}" in {subjectName}
              </p>
            </div>
          </div>

          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson">
            YouTube Data API v3
          </span>
        </div>

        {videosLoading ? (
          <div className="py-12 text-center text-[#737373] space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-crimson" />
            <p className="text-xs font-mono font-bold uppercase tracking-wider">
              Searching lectures for {topicTitle}...
            </p>
          </div>
        ) : videos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {videos.map((vid, idx) => (
              <div
                key={vid.videoId || vid.id || idx}
                className="group rounded-lg bg-white dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#262626] hover:border-swiss-black dark:hover:border-white transition-all overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="relative aspect-video bg-black/10 overflow-hidden">
                    <img
                      src={vid.thumbnailUrl || vid.thumbnail}
                      alt={vid.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors" />
                    {vid.duration && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] font-bold">
                        {vid.duration}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <h4 className="font-headline font-bold text-xs sm:text-sm text-swiss-black dark:text-white line-clamp-2 leading-snug group-hover:text-crimson transition-colors">
                      {vid.title}
                    </h4>
                    <p className="text-xs text-crimson font-mono font-bold">
                      {vid.channelTitle || vid.channel || 'Educational Channel'}
                    </p>
                    {vid.relevanceExplanation && (
                      <p className="text-[11px] text-[#737373] line-clamp-2 leading-relaxed">
                        {vid.relevanceExplanation}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-4 pt-0">
                  <a
                    href={vid.url || `https://www.youtube.com/watch?v=${vid.videoId || vid.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-neutral-900 hover:bg-crimson dark:bg-neutral-100 dark:hover:bg-crimson text-white dark:text-neutral-900 dark:hover:text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors"
                  >
                    <span>Watch on YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 rounded-lg bg-swiss-surface dark:bg-[#1a1a1a] border border-swiss-border dark:border-[#262626] text-center space-y-2">
            <Video className="w-8 h-8 text-[#737373] mx-auto" />
            <h4 className="text-xs font-headline font-bold text-swiss-black dark:text-white uppercase tracking-wider">
              Video Recommendations Unavailable
            </h4>
            <p className="text-xs text-[#737373] max-w-md mx-auto leading-relaxed">
              {videoNotice ||
                'Configure YOUTUBE_API_KEY in your Supabase Edge Function secrets to discover verified topic lectures.'}
            </p>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* AI RESEARCH DOUBT SOLVER                                                  */}
      {/* ========================================================================= */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-swiss-border dark:border-[#262626]">
          <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/15 text-crimson flex items-center justify-center font-bold text-xs border border-crimson/25">
            <HelpCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Ask AI Doubt Solver
            </h2>
            <p className="text-xs text-[#737373]">
              Ask a question about {topicTitle} for a contextual explanation
            </p>
          </div>
        </div>

        {doubts.length > 0 && (
          <div className="space-y-3">
            {doubts.map((d) => (
              <div key={d.id} className="space-y-2">
                <div className="flex justify-end">
                  <div className="max-w-xl p-3.5 rounded-lg bg-neutral-900 text-white text-xs sm:text-sm">
                    {d.question}
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="max-w-xl p-4 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#262626] text-xs sm:text-sm text-swiss-black dark:text-[#d4d4d4] space-y-2">
                    {d.loading ? (
                      <div className="flex items-center gap-2 text-crimson text-xs py-1 font-mono font-bold">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Analyzing lesson context and formulating response...
                      </div>
                    ) : (
                      <p className="leading-relaxed whitespace-pre-wrap">{d.answer}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAskDoubt} className="flex gap-2 pt-2">
          <input
            type="text"
            value={doubtInput}
            onChange={(e) => setDoubtInput(e.target.value)}
            placeholder={`Ask a question about ${topicTitle}...`}
            className="flex-1 px-4 py-2.5 rounded-lg bg-white dark:bg-[#121212] border border-swiss-border dark:border-[#262626] text-swiss-black dark:text-white placeholder-[#737373] text-xs sm:text-sm focus:outline-none focus:border-crimson transition-colors"
            disabled={isAnsweringDoubt}
          />
          <button
            type="submit"
            disabled={!doubtInput.trim() || isAnsweringDoubt}
            className="px-5 py-2.5 rounded-lg bg-crimson hover:bg-crimson-hover disabled:opacity-40 text-white font-headline font-bold text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </section>

      {/* ========================================================================= */}
      {/* BOTTOM ACTION BAR & SEQUENTIAL TOPIC NAVIGATION                           */}
      {/* ========================================================================= */}
      <div className="pt-6 border-t border-swiss-border dark:border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {prevTopic ? (
          <button
            type="button"
            onClick={() => navigate(`/study/${syllabusId}/topic/${prevTopic.id}`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-swiss-border dark:border-[#333333] hover:border-crimson text-xs font-headline font-bold uppercase tracking-wider text-swiss-black dark:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <div className="text-left">
              <span className="block text-[9px] text-[#737373] font-mono">Previous Topic</span>
              <span className="truncate max-w-[150px] inline-block">{prevTopic.name || prevTopic.title}</span>
            </div>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggleCompleted}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-lg text-xs font-headline font-bold uppercase tracking-wider transition-all shadow-xs ${
              isCompleted
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-crimson hover:bg-crimson-hover text-white'
            }`}
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>{isCompleted ? 'Marked as Completed ✓' : 'Mark as Completed'}</span>
          </button>

          {nextTopic && (
            <button
              type="button"
              onClick={() => navigate(`/study/${syllabusId}/topic/${nextTopic.id}`)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-900 text-xs font-headline font-bold uppercase tracking-wider transition-colors shadow-xs"
            >
              <div className="text-left">
                <span className="block text-[9px] text-neutral-400 dark:text-neutral-500 font-mono">Next Topic</span>
                <span className="truncate max-w-[150px] inline-block">{nextTopic.name || nextTopic.title}</span>
              </div>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
