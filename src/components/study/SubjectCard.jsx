import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ProgressBar from '../common/ProgressBar';
import {
  BookOpen,
  ArrowRight,
  Clock,
  CheckCircle2,
  Trash2,
  AlertCircle,
  Layers,
} from 'lucide-react';

export default function SubjectCard({ subject, onDelete }) {
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (e) => {
    e.stopPropagation();
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async (e) => {
    e.stopPropagation();
    if (onDelete) {
      setIsDeleting(true);
      await onDelete(subject.id);
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleCancelDelete = (e) => {
    e.stopPropagation();
    setShowDeleteModal(false);
  };

  const unitsCount = subject.unitsCount || subject.units?.length || 0;
  const topicsCount = subject.topicsCount || 0;
  const completedCount = subject.completedTopics || 0;
  const progressPercent = typeof subject.progress === 'number' ? subject.progress : (
    topicsCount > 0 ? Math.round((completedCount / topicsCount) * 100) : 0
  );

  return (
    <>
      <div
        onClick={() => navigate(`/study/${subject.id}`)}
        className="bg-white dark:bg-[#171717] rounded-lg p-5 sm:p-6 border border-swiss-border dark:border-[#262626] hover:border-swiss-black dark:hover:border-white transition-all cursor-pointer flex flex-col justify-between group shadow-2xs hover:shadow-sm relative"
      >
        <div>
          {/* Top Bar with Code & Actions */}
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson font-bold">
                {subject.code || 'CS'}
              </span>
              <span className="text-[11px] text-[#737373] font-mono">
                {unitsCount} Units | {topicsCount} Topics
              </span>
            </div>

            {onDelete && (
              <button
                type="button"
                onClick={handleDeleteClick}
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-[#fef2f2] dark:hover:bg-crimson/20 text-[#737373] hover:text-crimson transition-all"
                title="Delete Subject"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Subject Name */}
          <h3 className="font-headline text-base sm:text-lg font-bold text-swiss-black dark:text-white group-hover:text-crimson transition-colors mb-1.5 tracking-tight line-clamp-1">
            {subject.name || subject.title}
          </h3>

          {/* Scope description */}
          <p className="text-xs text-[#737373] line-clamp-2 leading-relaxed mb-4">
            {subject.description || `Syllabus covering ${unitsCount} units and ${topicsCount} topics.`}
          </p>

          {/* Units and Topics Metric Line */}
          <div className="flex items-center gap-4 text-xs text-[#737373] mb-4 pb-3 border-b border-swiss-border dark:border-[#262626]">
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-crimson" />
              <span className="tabular-nums font-mono font-bold text-swiss-black dark:text-white">
                {unitsCount} Units
              </span>
            </div>
            <span className="text-[#737373]">•</span>
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-crimson" />
              <span className="tabular-nums font-mono font-bold text-swiss-black dark:text-white">
                {topicsCount} Topics
              </span>
            </div>
            <span className="text-[#737373]">•</span>
            <div className="flex items-center gap-1 text-[11px] font-mono text-[#737373] ml-auto">
              <CheckCircle2 className="w-3 h-3 text-crimson" />
              <span>{completedCount} Done</span>
            </div>
          </div>
        </div>

        {/* Progress & Bottom Action */}
        <div className="space-y-3">
          <ProgressBar
            value={progressPercent}
            showLabel
            label="Learning Progress"
            variant="crimson"
            size="sm"
          />

          <div className="flex items-center justify-between text-xs pt-1 border-t border-swiss-border dark:border-[#262626]">
            <span className="text-[#737373] flex items-center gap-1 font-mono text-[11px]">
              <Clock className="w-3 h-3 text-[#737373]" />
              {subject.lastStudied ? `Last accessed: ${subject.lastStudied}` : 'Recently'}
            </span>

            <span className="font-headline text-xs font-bold text-crimson uppercase tracking-wider flex items-center gap-1 group-hover:translate-x-1 transition-transform">
              View Subject →
            </span>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn"
          onClick={handleCancelDelete}
        >
          <div
            className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-6 max-w-sm w-full space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-lg bg-[#fef2f2] dark:bg-crimson/10 text-crimson flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>

            <div>
              <h4 className="font-headline text-base font-bold text-swiss-black dark:text-white">
                Delete "{subject.name}"?
              </h4>
              <p className="text-xs text-[#737373] mt-1 leading-relaxed">
                This will permanently remove this syllabus, its units, topics, and saved learning progress from Supabase.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancelDelete}
                className="px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold text-[#737373] hover:text-swiss-black dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-1.5 rounded-lg text-xs font-mono font-bold bg-crimson text-white hover:bg-crimson-hover disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Syllabus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
