import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { syllabusService } from '../services/syllabusService';
import { lessonService } from '../services/api/lessonService';
import { learningProgressService } from '../services/api/learningProgressService';
import SubjectCard from '../components/study/SubjectCard';
import {
  Sparkles,
  BookOpen,
  FileText,
  CheckCircle2,
  Play,
  ArrowRight,
  Award,
  Upload,
  Search,
  Plus,
  Layers,
} from 'lucide-react';

export default function DashboardPage() {
  const { user, profile } = useAuth();
  const { subjects, loadingSubjects, deleteSubject, refreshUserData } = useApp();
  const navigate = useNavigate();

  const [lessons, setLessons] = useState([]);
  const [progressData, setProgressData] = useState({ topicProgress: [], quizAttempts: [] });
  const [loading, setLoading] = useState(true);
  const [quickTopic, setQuickTopic] = useState('');

  const fullName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Student';
  const displayName = fullName.split(' ')[0];

  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);
      try {
        const [lList, pData] = await Promise.all([
          lessonService.getLessons(user?.id),
          learningProgressService.getUserProgress(user?.id),
        ]);
        setLessons(lList || []);
        setProgressData(pData || { topicProgress: [], quizAttempts: [] });
      } catch (err) {
        console.error('Error loading dashboard:', err);
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [user?.id]);

  const handleQuickLearn = (e) => {
    e.preventDefault();
    if (!quickTopic.trim()) return;
    navigate(`/learn?topic=${encodeURIComponent(quickTopic.trim())}`);
  };

  const handleDeleteSubject = async (subjectId) => {
    if (deleteSubject) {
      await deleteSubject(subjectId);
    }
  };

  const lastLesson = lessons[0] || null;

  // Compute metrics
  const totalSubjects = subjects.length;
  const totalUnits = subjects.reduce((acc, s) => acc + (s.unitsCount || s.units?.length || 0), 0);
  const totalTopics = subjects.reduce((acc, s) => acc + (s.topicsCount || 0), 0);
  const completedTopicsCount = subjects.reduce((acc, s) => acc + (s.completedTopics || 0), 0);
  const totalLessons = lessons.length;

  const quizAttempts = progressData.quizAttempts || [];
  const averageScore = quizAttempts.length > 0
    ? Math.round(
        quizAttempts.reduce((acc, a) => acc + (a.score / (a.total_questions || 1)) * 100, 0) /
          quizAttempts.length
      )
    : 0;

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8 space-y-8 animate-fade-in">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5e5e5] dark:border-[#262626] pb-6">
        <div>
          <span className="text-[10px] uppercase font-headline font-bold tracking-wider text-crimson">
            Academic Research & Learning Dashboard
          </span>
          <h1 className="text-2xl sm:text-3xl font-headline font-bold text-[#0a0a0a] dark:text-white tracking-tight mt-1">
            Welcome, {displayName}
          </h1>
          <p className="text-xs sm:text-sm text-[#737373] mt-1">
            Track syllabus mastery, research syntheses, and continuous learning telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/study/upload"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-crimson hover:bg-crimson-hover text-white font-headline font-bold text-xs uppercase tracking-wider transition-colors shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Syllabus
          </Link>
          <Link
            to="/learn"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#171717] hover:bg-[#f4f4f4] dark:hover:bg-[#262626] text-[#0a0a0a] dark:text-white border border-[#0a0a0a] dark:border-white/80 font-headline font-semibold text-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-crimson" />
            Learn Anything
          </Link>
        </div>
      </div>

      {/* Prominent Instant Learning Entry Bar */}
      <div className="p-5 sm:p-6 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#fef2f2] dark:bg-crimson/20 text-crimson border border-crimson/30 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <h3 className="font-headline font-bold text-[#0a0a0a] dark:text-white text-xs uppercase tracking-wider">
            Mode B • Instant Academic Learning
          </h3>
        </div>
        <form onSubmit={handleQuickLearn} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickTopic}
              onChange={(e) => setQuickTopic(e.target.value)}
              placeholder="Enter any research concept or topic (e.g. Paxos Consensus, B-Trees, Backpropagation)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#fafafa] dark:bg-[#121212] border border-[#e5e5e5] dark:border-[#262626] text-[#0a0a0a] dark:text-white placeholder-[#737373] text-sm focus:outline-none focus:border-[#0a0a0a] dark:focus:border-white transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={!quickTopic.trim()}
            className="px-5 py-2.5 rounded-lg bg-crimson hover:bg-crimson-hover disabled:opacity-40 text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors shrink-0 flex items-center justify-center gap-2"
          >
            <span>Generate Lesson</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Analytical Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] space-y-1">
          <div className="flex items-center justify-between text-[#737373] text-xs font-headline uppercase tracking-wider">
            <span>Enrolled Subjects</span>
            <BookOpen className="w-4 h-4 text-crimson" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-bold text-[#0a0a0a] dark:text-white tabular-nums tracking-tight">
            {totalSubjects}
          </div>
          <p className="text-[11px] text-[#737373]">{totalUnits} units • {totalTopics} topics</p>
        </div>

        <div className="p-5 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] space-y-1">
          <div className="flex items-center justify-between text-[#737373] text-xs font-headline uppercase tracking-wider">
            <span>Topics Completed</span>
            <CheckCircle2 className="w-4 h-4 text-crimson" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-bold text-[#0a0a0a] dark:text-white tabular-nums tracking-tight">
            {completedTopicsCount}
          </div>
          <p className="text-[11px] text-[#737373]">
            {totalTopics > 0 ? `${Math.round((completedTopicsCount / totalTopics) * 100)}% syllabus mastery` : '0% complete'}
          </p>
        </div>

        <div className="p-5 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] space-y-1">
          <div className="flex items-center justify-between text-[#737373] text-xs font-headline uppercase tracking-wider">
            <span>Saved Lessons</span>
            <FileText className="w-4 h-4 text-[#737373]" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-bold text-[#0a0a0a] dark:text-white tabular-nums tracking-tight">
            {totalLessons}
          </div>
          <p className="text-[11px] text-[#737373]">Interactive syntheses</p>
        </div>

        <div className="p-5 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] space-y-1">
          <div className="flex items-center justify-between text-[#737373] text-xs font-headline uppercase tracking-wider">
            <span>Average Score</span>
            <Award className="w-4 h-4 text-crimson" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-bold text-[#0a0a0a] dark:text-white tabular-nums tracking-tight">
            {quizAttempts.length > 0 ? `${averageScore}%` : 'N/A'}
          </div>
          <p className="text-[11px] text-[#737373]">{quizAttempts.length} evaluations recorded</p>
        </div>
      </div>

      {/* Continue Learning Priority Banner */}
      {lastLesson && (
        <div className="p-5 sm:p-6 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <span className="text-[10px] uppercase font-headline font-bold tracking-wider text-crimson">
              Priority Resume
            </span>
            <h3 className="text-base sm:text-lg font-headline font-bold text-[#0a0a0a] dark:text-white">
              {lastLesson.title}
            </h3>
            <p className="text-xs text-[#737373]">
              {lastLesson.courses?.title
                ? `Course: ${lastLesson.courses.title}`
                : 'Interactive lesson'}
            </p>
          </div>
          <Link
            to={
              lastLesson.topic_id && (lastLesson.syllabus_id || lastLesson.course_id)
                ? `/study/${lastLesson.syllabus_id || lastLesson.course_id}/topic/${lastLesson.topic_id}`
                : `/lessons/${lastLesson.id}`
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-crimson hover:bg-crimson-hover text-white font-headline font-bold text-xs uppercase tracking-wider transition-colors shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Resume Study
          </Link>
        </div>
      )}

      {/* ============================================================================== */}
      {/* SECTION 4: SUBJECT DASHBOARD (Core Syllabus Display)                           */}
      {/* ============================================================================== */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#e5e5e5] dark:border-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#fef2f2] dark:bg-crimson/20 text-crimson border border-crimson/30 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-headline font-bold text-[#0a0a0a] dark:text-white uppercase tracking-wider">
                  SUBJECTS
                </h2>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson">
                  {subjects.length} Total
                </span>
              </div>
              <p className="text-xs text-[#737373]">
                Your saved syllabus curriculums, units, and learning progress
              </p>
            </div>
          </div>

          <Link
            to="/study/upload"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-crimson hover:bg-crimson-hover text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors self-start sm:self-auto shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload New Subject</span>
          </Link>
        </div>

        {loadingSubjects ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-6 rounded-lg bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] animate-pulse space-y-4">
                <div className="h-4 bg-swiss-surface dark:bg-[#262626] rounded w-1/3" />
                <div className="h-6 bg-swiss-surface dark:bg-[#262626] rounded w-3/4" />
                <div className="h-3 bg-swiss-surface dark:bg-[#262626] rounded w-full" />
                <div className="h-2 bg-swiss-surface dark:bg-[#262626] rounded-full w-full" />
              </div>
            ))}
          </div>
        ) : subjects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {subjects.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                onDelete={handleDeleteSubject}
              />
            ))}
          </div>
        ) : (
          <div className="p-8 sm:p-12 rounded-lg bg-white dark:bg-[#171717] border border-dashed border-swiss-border dark:border-[#333333] text-center space-y-4">
            <div className="w-12 h-12 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson mx-auto flex items-center justify-center">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-headline text-base font-bold text-swiss-black dark:text-white">
                No Subjects Saved Yet
              </h3>
              <p className="text-xs text-[#737373] mt-1 max-w-sm mx-auto">
                Upload your course syllabus (PDF, DOCX, or Image) or enter topics manually to start structured learning.
              </p>
            </div>
            <Link
              to="/study/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-crimson hover:bg-crimson-hover text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Syllabus
            </Link>
          </div>
        )}
      </div>

      {/* Secondary Recent Lessons Section */}
      <div className="space-y-3 pt-4 border-t border-[#e5e5e5] dark:border-[#262626]">
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-sm font-headline font-bold text-[#0a0a0a] dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-crimson" />
            Recent Interactive Topic Lessons
          </h2>
          <Link to="/library" className="text-xs font-semibold text-[#737373] hover:text-[#0a0a0a] dark:hover:text-white">
            View All ({lessons.length})
          </Link>
        </div>

        {lessons.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {lessons.slice(0, 4).map((l) => (
              <Link
                key={l.id}
                to={`/lessons/${l.id}`}
                className="p-4 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] hover:border-[#0a0a0a] dark:hover:border-white transition-all flex flex-col justify-between group"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#fef2f2] dark:bg-crimson/20 text-crimson border border-crimson/30">
                      {l.learning_level || 'Intermediate'}
                    </span>
                    <span className="text-[10px] text-[#737373] font-mono tabular-nums">
                      {new Date(l.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <h4 className="font-headline font-bold text-[#0a0a0a] dark:text-white text-xs line-clamp-2 group-hover:text-crimson transition-colors">
                    {l.title}
                  </h4>
                </div>
                <div className="pt-3 flex items-center justify-between text-[11px] font-headline font-bold text-crimson">
                  <span>Resume →</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="p-6 rounded-lg bg-white dark:bg-[#171717] border border-[#e5e5e5] dark:border-[#262626] text-center space-y-2">
            <p className="text-xs text-[#737373]">No standalone topic lessons generated yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
