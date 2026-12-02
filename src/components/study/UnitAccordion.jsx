import React, { useState } from 'react';
import TopicItem from './TopicItem';
import ProgressBar from '../common/ProgressBar';
import { ChevronDown, ChevronUp } from 'lucide-react';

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

export default function UnitAccordion({
  unit,
  subjectId,
  defaultOpen = false,
  isOpen: controlledOpen,
  onToggle,
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = typeof controlledOpen === 'boolean' ? controlledOpen : internalOpen;

  const handleToggle = () => {
    if (onToggle) {
      onToggle();
    } else {
      setInternalOpen((prev) => !prev);
    }
  };

  const romanNum = toRoman(unit.unitNumber || 1);
  const rawTitle = unit.title || unit.name || 'Unit Module';
  // Strip duplicate leading "UNIT [I|V|X|0-9]+[:\-– ]*" or "Module [0-9]+[:\-– ]*" if present
  const cleanedTitle =
    rawTitle.replace(/^(?:UNIT|MODULE|CHAPTER)\s+[IVXL0-9]+[:\s\-–]*/i, '').trim() || rawTitle;
  const unitHeaderTitle = `UNIT ${romanNum} – ${cleanedTitle}`;

  const topics = unit.topics || [];
  const completedCount = unit.completedCount ?? topics.filter((t) => t.completed).length;
  const topicsCount = unit.topicsCount ?? topics.length;
  const progressPercent = topicsCount > 0 ? Math.round((completedCount / topicsCount) * 100) : 0;

  return (
    <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] overflow-hidden mb-4 transition-all shadow-xs">
      {/* Accordion Header */}
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="w-full text-left p-4 sm:p-5 cursor-pointer select-none hover:bg-swiss-surface/80 dark:hover:bg-[#1f1f1f] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-swiss-border dark:border-[#262626]"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-swiss-black dark:text-white bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] shrink-0 text-xs">
            {isOpen ? (
              <ChevronUp className="w-4 h-4 text-crimson" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#737373]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 font-mono">
              <span className="text-[10px] uppercase font-bold tracking-wider text-crimson">
                Unit {romanNum}
              </span>
              <span className="text-swiss-border dark:text-[#333333]">•</span>
              <span className="text-[11px] text-[#737373] tabular-nums font-semibold">
                {topicsCount} {topicsCount === 1 ? 'Topic' : 'Topics'}
              </span>
            </div>
            <h3 className="font-headline text-sm sm:text-base font-bold text-swiss-black dark:text-white tracking-tight">
              {unitHeaderTitle}
            </h3>
          </div>
        </div>

        {/* Right side: Progress & Chevron */}
        <div className="flex items-center justify-between sm:justify-end gap-4 pl-11 sm:pl-0">
          <div className="w-40 sm:w-48 font-mono">
            <ProgressBar
              value={progressPercent}
              showLabel
              label={`${completedCount}/${topicsCount} Completed`}
              variant="crimson"
              size="sm"
            />
          </div>
          <span className="text-xs font-mono text-[#737373] hover:text-crimson transition-colors hidden sm:inline">
            {isOpen ? 'Collapse' : 'Expand'}
          </span>
        </div>
      </button>

      {/* Accordion Content */}
      {isOpen && (
        <div className="p-3 sm:p-5 bg-swiss-surface/30 dark:bg-[#121212]/50 space-y-2.5 animate-fadeIn border-t border-swiss-border dark:border-[#262626]">
          {unit.description && (
            <p className="text-xs text-[#737373] mb-3 px-1 leading-relaxed">
              {unit.description}
            </p>
          )}

          {topics.length > 0 ? (
            topics.map((topic, idx) => (
              <TopicItem
                key={topic.id || `topic-${idx}`}
                topic={topic}
                subjectId={subjectId}
                unitId={unit.id}
                isCurrent={topic.isCurrent}
                index={idx + 1}
              />
            ))
          ) : (
            <div className="p-4 text-center text-xs text-[#737373] font-mono">
              No topics listed in this unit yet.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
