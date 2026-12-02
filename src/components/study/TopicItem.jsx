import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Check, Clock, ChevronRight, Sparkles } from 'lucide-react';

export default function TopicItem({ topic, subjectId, unitId, isCurrent, index }) {
  const navigate = useNavigate();
  const { toggleTopicCompletion } = useApp();

  const handleCheckboxClick = (e) => {
    e.stopPropagation();
    toggleTopicCompletion(subjectId, topic.id);
  };

  const handleOpenTopic = (e) => {
    e.stopPropagation();
    if (subjectId && unitId) {
      sessionStorage.setItem(`studypath_expanded_unit_${subjectId}`, unitId);
    }
    navigate(`/study/${subjectId}/topic/${topic.id}`);
  };

  // Determine status: Completed, In Progress, or Not Started
  let status = 'Not Started';
  if (topic.completed || topic.status === 'completed') {
    status = 'Completed';
  } else if (
    topic.status === 'in_progress' ||
    topic.status === 'needs_revision' ||
    (topic.progress && topic.progress > 0) ||
    isCurrent
  ) {
    status = 'In Progress';
  }

  // Format display name with clean topic number
  const topicTitleRaw = topic.name || topic.title || 'Untitled Topic';
  const hasLeadingNumber = /^\d+[\.\)]\s*/.test(topicTitleRaw);
  const displayName = hasLeadingNumber
    ? topicTitleRaw
    : `${index ? `${index}. ` : ''}${topicTitleRaw}`;

  return (
    <div
      onClick={handleOpenTopic}
      className={`group flex flex-col sm:flex-row sm:items-center justify-between p-3.5 sm:p-4 rounded-lg transition-all cursor-pointer border gap-3 ${
        isCurrent
          ? 'bg-[#fef2f2] dark:bg-crimson/10 border-crimson'
          : topic.completed
          ? 'bg-swiss-surface/60 dark:bg-[#1a1a1a]/80 border-swiss-border dark:border-[#262626]'
          : 'bg-white dark:bg-[#171717] border-swiss-border dark:border-[#262626] hover:border-swiss-black dark:hover:border-white shadow-xs'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        {/* Completion checkbox */}
        <button
          type="button"
          onClick={handleCheckboxClick}
          className={`w-5 h-5 rounded flex items-center justify-center shrink-0 transition-colors ${
            topic.completed
              ? 'bg-emerald-600 text-white border border-emerald-600'
              : 'border border-swiss-border dark:border-[#333333] hover:border-crimson text-transparent'
          }`}
          title={topic.completed ? 'Mark incomplete' : 'Mark completed'}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </button>

        {/* Topic Title with index */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-headline text-xs sm:text-sm font-semibold transition-colors ${
                topic.completed
                  ? 'text-[#737373] line-through font-normal'
                  : 'text-swiss-black dark:text-white group-hover:text-crimson'
              }`}
            >
              {displayName}
            </span>
            {isCurrent && (
              <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-crimson text-white">
                <Sparkles className="w-2.5 h-2.5" />
                Current
              </span>
            )}
          </div>
          {Array.isArray(topic.subtopics) && topic.subtopics.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {topic.subtopics.map((sub, sIdx) => (
                <span
                  key={sIdx}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-swiss-surface dark:bg-[#222222] border border-swiss-border dark:border-[#333333] text-[#525252] dark:text-[#a3a3a3]"
                >
                  {sub}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right side: Learning Status badge, meta & Open Topic button */}
      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-swiss-border/50 dark:border-[#262626]/50">
        {/* Learning Status Badge */}
        <span
          className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
            status === 'Completed'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
              : status === 'In Progress'
              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {status}
        </span>

        {/* Estimated Time (if available) */}
        {topic.estimatedTime && (
          <div className="hidden md:flex items-center gap-1 text-[11px] font-mono text-[#737373] tabular-nums">
            <Clock className="w-3 h-3" />
            <span>{topic.estimatedTime}</span>
          </div>
        )}

        {/* Explicit Open Topic Button */}
        <button
          type="button"
          onClick={handleOpenTopic}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-900 hover:bg-crimson dark:bg-neutral-100 dark:hover:bg-crimson text-white dark:text-neutral-900 dark:hover:text-white font-headline font-bold text-xs uppercase tracking-wider transition-colors shadow-xs"
        >
          <span>Open Topic</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
