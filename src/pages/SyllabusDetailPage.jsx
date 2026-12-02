import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { syllabusService } from '../services/syllabusService';
import UnitAccordion from '../components/study/UnitAccordion';
import ProgressBar from '../components/common/ProgressBar';
import Button from '../components/common/Button';
import {
  BookOpen,
  CheckCircle2,
  Play,
  Upload,
  ArrowLeft,
  Layers,
  Loader2,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

export default function SyllabusDetailPage() {
  const { syllabusId: paramSyllabusId, courseId } = useParams();
  const syllabusId = paramSyllabusId || courseId;
  const [searchParams, setSearchParams] = useSearchParams();
  const { subjects, deleteSubject } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [subject, setSubject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expandedUnitId, setExpandedUnitId] = useState(null);

  const handleDelete = async () => {
    if (!subject?.id) return;
    setIsDeleting(true);
    try {
      if (deleteSubject) {
        await deleteSubject(subject.id);
      } else {
        await syllabusService.deleteSyllabus(subject.id, user?.id);
      }
      setShowDeleteModal(false);
      navigate('/dashboard');
    } catch (err) {
      console.error('Failed to delete syllabus:', err);
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function loadSyllabus() {
      setLoading(true);

      // 1. Check in already loaded subjects
      const found = subjects.find((s) => s.id === syllabusId);
      if (found) {
        if (isMounted) {
          setSubject(found);
          setLoading(false);
        }
        return;
      }

      // 2. Fetch directly from syllabusService by ID if not in context yet
      if (syllabusId) {
        try {
          const direct = await syllabusService.getSubjectById(syllabusId, user?.id);
          if (isMounted) {
            setSubject(direct);
            setLoading(false);
          }
        } catch (_) {
          if (isMounted) {
            setSubject(null);
            setLoading(false);
          }
        }
      } else {
        if (isMounted) {
          setSubject(null);
          setLoading(false);
        }
      }
    }

    loadSyllabus();
    return () => {
      isMounted = false;
    };
  }, [syllabusId, subjects, user?.id]);

  // Restore previously expanded unit from query param or sessionStorage (single unit open at a time)
  useEffect(() => {
    if (!subject?.units || subject.units.length === 0) return;

    const unitFromQuery = searchParams.get('unit');
    const storageKey = `studypath_expanded_unit_${subject.id}`;
    const savedUnit = sessionStorage.getItem(storageKey);

    const candidateId = unitFromQuery || savedUnit;
    if (candidateId && subject.units.some((u) => u.id === candidateId)) {
      setExpandedUnitId(candidateId);
    } else if (expandedUnitId && subject.units.some((u) => u.id === expandedUnitId)) {
      // Keep current valid expanded unit
    } else {
      setExpandedUnitId(null);
    }
  }, [subject?.id, subject?.units, searchParams]);

  const handleToggleUnit = (unitId) => {
    setExpandedUnitId((prev) => {
      const next = prev === unitId ? null : unitId;
      if (subject?.id) {
        const storageKey = `studypath_expanded_unit_${subject.id}`;
        if (next) {
          sessionStorage.setItem(storageKey, next);
          setSearchParams({ unit: next }, { replace: true });
        } else {
          sessionStorage.removeItem(storageKey);
          setSearchParams({}, { replace: true });
        }
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="p-16 text-center text-on-surface-variant font-headline space-y-3">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
        <p className="text-sm font-semibold">Loading syllabus details...</p>
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="p-16 text-center text-on-surface-variant font-headline space-y-4 max-w-md mx-auto">
        <h3 className="text-lg font-bold text-on-surface">Syllabus Not Found</h3>
        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          The requested syllabus could not be found or has not been analyzed yet.
        </p>
        <Button onClick={() => navigate('/study')} variant="primary" size="md">
          Back to My Study
        </Button>
      </div>
    );
  }

  const units = subject.units || [];

  // Find topic to continue: prefer most recently studied in-progress topic, else first incomplete topic
  let nextTopic = null;
  let mostRecentInProgress = null;
  let mostRecentTs = 0;

  for (const unit of units) {
    for (const t of unit?.topics || []) {
      if (!t.completed && t.status === 'in_progress') {
        const ts = t.lastStudiedAt ? new Date(t.lastStudiedAt).getTime() : 1;
        if (ts >= mostRecentTs) {
          mostRecentTs = ts;
          mostRecentInProgress = t;
        }
      }
      if (!nextTopic && !t.completed) {
        nextTopic = t;
      }
    }
  }
  if (mostRecentInProgress) {
    nextTopic = mostRecentInProgress;
  }
  if (!nextTopic && units[0]?.topics?.[0]) {
    nextTopic = units[0].topics[0];
  }

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn">
      {/* Back button */}
      <button
        onClick={() => navigate('/study')}
        className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#737373] hover:text-crimson transition-colors uppercase tracking-wider"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Return to Curriculum Hub
      </button>

      {/* Header Card with Subject Metrics */}
      <div className="p-6 sm:p-8 rounded-lg bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2">
              {subject.code && (
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson">
                  {subject.code}
                </span>
              )}
              <span className="text-xs font-mono text-[#737373]">
                {subject.university || 'Structured Syllabus'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              {subject.name || subject.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#737373] leading-relaxed">
              {subject.description || 'Verified syllabus document.'}
            </p>

            {/* Quick Metrics Bar */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-2 text-xs font-mono text-[#737373]">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-crimson" />
                <span className="text-swiss-black dark:text-white tabular-nums font-bold">{units.length} Units</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-crimson" />
                <span className="text-swiss-black dark:text-white tabular-nums font-bold">{subject.topicsCount || 0} Topics</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-crimson" />
                <span className="text-swiss-black dark:text-white tabular-nums font-bold">{subject.completedTopics || 0} Completed</span>
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            {nextTopic && (
              <Button
                onClick={() => navigate(`/study/${subject.id}/topic/${nextTopic.id}`)}
                variant="primary"
                size="md"
                icon={Play}
              >
                Proceed With Curriculum
              </Button>
            )}
            <Button
              onClick={() => navigate('/study/upload')}
              variant="outline"
              size="md"
              icon={Upload}
            >
              Upload New Syllabus
            </Button>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 font-headline font-bold text-xs uppercase tracking-wider transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Syllabus</span>
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-8 pt-6 border-t border-swiss-border dark:border-[#262626]">
          <ProgressBar
            value={subject.progress || 0}
            showLabel
            label="Overall Course Completion"
            variant="crimson"
            size="md"
          />
        </div>
      </div>

      {/* Unit Accordions List or Raw Extracted Text */}
      {units.length > 0 ? (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Curriculum Units & Learning Modules
            </h2>
            <span className="text-xs font-mono text-[#737373]">
              Snap modules to expand topics
            </span>
          </div>

          <div className="space-y-4">
            {units.map((unit) => (
              <UnitAccordion
                key={unit.id}
                unit={unit}
                subjectId={subject.id}
                isOpen={expandedUnitId === unit.id}
                onToggle={() => handleToggleUnit(unit.id)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between border-b border-swiss-border dark:border-[#262626] pb-3">
            <h2 className="text-base font-headline font-bold text-swiss-black dark:text-white flex items-center gap-2 tracking-tight">
              <BookOpen className="w-4 h-4 text-crimson" />
              Verified Syllabus Document Text
            </h2>
            <span className="text-[10px] font-mono uppercase tracking-wider text-crimson bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/20 px-2 py-0.5 rounded font-bold">
              Ready for Unit Deconstruction
            </span>
          </div>

          {subject.rawText || subject.raw_text ? (
            <pre className="p-4 rounded-lg bg-swiss-surface dark:bg-[#121212] font-mono text-xs leading-relaxed text-swiss-black dark:text-[#d4d4d4] whitespace-pre-wrap break-words max-h-96 overflow-y-auto border border-swiss-border dark:border-[#262626]">
              {subject.rawText || subject.raw_text}
            </pre>
          ) : (
            <p className="text-xs text-[#737373] font-mono">
              Syllabus text verified. Units will be structured during AI ingestion.
            </p>
          )}
        </div>
      )}
      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#1a1a1a] rounded-xl border border-swiss-border dark:border-[#262626] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/50 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-headline font-bold text-base text-swiss-black dark:text-white">
                  Delete Saved Syllabus?
                </h3>
                <p className="text-xs text-[#737373]">
                  Permanent action. This cannot be undone.
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#525252] dark:text-[#a3a3a3] leading-relaxed">
              Are you sure you want to delete <strong className="text-swiss-black dark:text-white">{subject.name || subject.title}</strong> and all of its associated units, topics, and recorded learning progress?
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-swiss-border dark:border-[#262626]">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg border border-swiss-border dark:border-[#333333] hover:bg-swiss-surface dark:hover:bg-[#262626] text-xs font-headline font-bold uppercase tracking-wider text-swiss-black dark:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-headline font-bold uppercase tracking-wider transition-colors shadow-xs"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
