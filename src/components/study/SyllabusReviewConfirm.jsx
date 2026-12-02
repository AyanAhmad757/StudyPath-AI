import React, { useState } from 'react';
import Button from '../common/Button';
import {
  BookOpen,
  Layers,
  FileText,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  HelpCircle,
  Edit2,
  Check,
  X,
} from 'lucide-react';

export default function SyllabusReviewConfirm({
  structuredData,
  onBackReanalyze,
  onConfirmSave,
  isSaving = false,
}) {
  const initialSubject = structuredData?.subject || {};
  const [subjectName, setSubjectName] = useState(
    initialSubject.name || initialSubject.title || 'Curriculum Subject'
  );
  const [subjectDescription, setSubjectDescription] = useState(
    initialSubject.description || ''
  );
  const [subjectCode, setSubjectCode] = useState(initialSubject.code || '');

  const uncertainSections = structuredData?.analysisMetadata?.uncertainSections || [];
  const analysisNotes = structuredData?.analysisMetadata?.notes || [];
  const extractionWarnings = structuredData?.extractionWarnings || [];
  const analysisConfidence = structuredData?.analysisMetadata?.confidence || 'high';
  const hasReviewAlerts =
    uncertainSections.length > 0 ||
    extractionWarnings.length > 0 ||
    analysisConfidence === 'low' ||
    analysisConfidence === 'uncertain';

  // Deep clone units so mutations are cleanly isolated
  const [units, setUnits] = useState(() => {
    const rawUnits = structuredData?.units || [];
    return rawUnits.map((u, uIdx) => ({
      unitNumber: typeof u.unitNumber === 'number' ? u.unitNumber : uIdx + 1,
      title: u.title || u.name || `Unit ${uIdx + 1}`,
      description: u.description || '',
      topics: (u.topics || []).map((t, tIdx) => ({
        id: t.id || `topic-${uIdx + 1}-${tIdx + 1}`,
        title: t.title || t.name || `Topic ${tIdx + 1}`,
        topicNumber: t.topicNumber || `${u.unitNumber || uIdx + 1}.${tIdx + 1}`,
        difficulty: t.difficulty || 'Intermediate',
        estimatedMinutes: t.estimatedMinutes || 35,
        subtopics: t.subtopics || [],
        prerequisites: t.prerequisites || [],
        learningObjectives: t.learningObjectives || [],
      })),
    }));
  });

  // State for inline adding of topic: { unitIndex: number, title: string }
  const [newTopicInputs, setNewTopicInputs] = useState({});
  const [validationError, setValidationError] = useState(null);

  // --- UNIT ACTIONS ---
  const handleUnitTitleChange = (unitIndex, newTitle) => {
    setUnits((prev) =>
      prev.map((u, idx) => (idx === unitIndex ? { ...u, title: newTitle } : u))
    );
  };

  const handleAddUnit = () => {
    const nextNumber = units.length + 1;
    const newUnit = {
      unitNumber: nextNumber,
      title: `Unit ${nextNumber}: New Unit Title`,
      description: '',
      topics: [
        {
          id: `topic-${nextNumber}-1`,
          title: 'First Topic',
          topicNumber: `${nextNumber}.1`,
          difficulty: 'Intermediate',
          estimatedMinutes: 35,
        },
      ],
    };
    setUnits((prev) => [...prev, newUnit]);
  };

  const handleDeleteUnit = (unitIndex) => {
    if (units.length <= 1) {
      setValidationError('Syllabus must contain at least one unit.');
      return;
    }
    setUnits((prev) => {
      const filtered = prev.filter((_, idx) => idx !== unitIndex);
      // Re-number units
      return filtered.map((u, idx) => ({
        ...u,
        unitNumber: idx + 1,
        topics: u.topics.map((t, tIdx) => ({
          ...t,
          topicNumber: `${idx + 1}.${tIdx + 1}`,
        })),
      }));
    });
    setValidationError(null);
  };

  const handleMoveUnitUp = (unitIndex) => {
    if (unitIndex === 0) return;
    setUnits((prev) => {
      const copy = [...prev];
      const temp = copy[unitIndex - 1];
      copy[unitIndex - 1] = copy[unitIndex];
      copy[unitIndex] = temp;
      // Re-number
      return copy.map((u, idx) => ({
        ...u,
        unitNumber: idx + 1,
        topics: u.topics.map((t, tIdx) => ({
          ...t,
          topicNumber: `${idx + 1}.${tIdx + 1}`,
        })),
      }));
    });
  };

  const handleMoveUnitDown = (unitIndex) => {
    if (unitIndex === units.length - 1) return;
    setUnits((prev) => {
      const copy = [...prev];
      const temp = copy[unitIndex + 1];
      copy[unitIndex + 1] = copy[unitIndex];
      copy[unitIndex] = temp;
      // Re-number
      return copy.map((u, idx) => ({
        ...u,
        unitNumber: idx + 1,
        topics: u.topics.map((t, tIdx) => ({
          ...t,
          topicNumber: `${idx + 1}.${tIdx + 1}`,
        })),
      }));
    });
  };

  // --- TOPIC ACTIONS ---
  const handleTopicTitleChange = (unitIndex, topicIndex, newTitle) => {
    setUnits((prev) =>
      prev.map((u, uIdx) => {
        if (uIdx !== unitIndex) return u;
        const updatedTopics = u.topics.map((t, tIdx) =>
          tIdx === topicIndex ? { ...t, title: newTitle } : t
        );
        return { ...u, topics: updatedTopics };
      })
    );
  };

  const handleAddTopic = (unitIndex) => {
    const rawVal = newTopicInputs[unitIndex]?.trim();
    if (!rawVal) return;

    setUnits((prev) =>
      prev.map((u, uIdx) => {
        if (uIdx !== unitIndex) return u;
        const nextTopicIndex = u.topics.length + 1;
        const newTopic = {
          id: `topic-${u.unitNumber}-${Date.now()}`,
          title: rawVal,
          topicNumber: `${u.unitNumber}.${nextTopicIndex}`,
          difficulty: 'Intermediate',
          estimatedMinutes: 35,
          subtopics: [],
          prerequisites: [],
          learningObjectives: [],
        };
        return { ...u, topics: [...u.topics, newTopic] };
      })
    );

    setNewTopicInputs((prev) => ({ ...prev, [unitIndex]: '' }));
    setValidationError(null);
  };

  const handleDeleteTopic = (unitIndex, topicIndex) => {
    setUnits((prev) =>
      prev.map((u, uIdx) => {
        if (uIdx !== unitIndex) return u;
        if (u.topics.length <= 1) {
          setValidationError(`Unit ${u.unitNumber} must contain at least one topic.`);
          return u;
        }
        const filtered = u.topics.filter((_, tIdx) => tIdx !== topicIndex);
        const renumbered = filtered.map((t, tIdx) => ({
          ...t,
          topicNumber: `${u.unitNumber}.${tIdx + 1}`,
        }));
        return { ...u, topics: renumbered };
      })
    );
  };

  const handleMoveTopicUp = (unitIndex, topicIndex) => {
    if (topicIndex === 0) return;
    setUnits((prev) =>
      prev.map((u, uIdx) => {
        if (uIdx !== unitIndex) return u;
        const copy = [...u.topics];
        const temp = copy[topicIndex - 1];
        copy[topicIndex - 1] = copy[topicIndex];
        copy[topicIndex] = temp;
        return {
          ...u,
          topics: copy.map((t, idx) => ({ ...t, topicNumber: `${u.unitNumber}.${idx + 1}` })),
        };
      })
    );
  };

  const handleMoveTopicDown = (unitIndex, topicIndex) => {
    setUnits((prev) =>
      prev.map((u, uIdx) => {
        if (uIdx !== unitIndex) return u;
        if (topicIndex === u.topics.length - 1) return u;
        const copy = [...u.topics];
        const temp = copy[topicIndex + 1];
        copy[topicIndex + 1] = copy[topicIndex];
        copy[topicIndex] = temp;
        return {
          ...u,
          topics: copy.map((t, idx) => ({ ...t, topicNumber: `${u.unitNumber}.${idx + 1}` })),
        };
      })
    );
  };

  // --- CONFIRM & SAVE ---
  const handleConfirmAndSave = () => {
    if (!subjectName.trim()) {
      setValidationError('Please specify a Subject Name before confirming.');
      return;
    }

    if (units.length === 0) {
      setValidationError('Syllabus must have at least one unit.');
      return;
    }

    for (const unit of units) {
      if (!unit.title.trim()) {
        setValidationError(`Unit ${unit.unitNumber} cannot have an empty name.`);
        return;
      }
      if (!unit.topics || unit.topics.length === 0) {
        setValidationError(`Unit "${unit.title}" must have at least one topic.`);
        return;
      }
      for (const topic of unit.topics) {
        if (!topic.title.trim()) {
          setValidationError(`Topic in Unit ${unit.unitNumber} cannot have an empty name.`);
          return;
        }
      }
    }

    // Call the parent handler to save structured data
    onConfirmSave({
      subject: {
        name: subjectName.trim(),
        description: subjectDescription.trim(),
        code: subjectCode.trim(),
      },
      units: units.map((u, uIdx) => ({
        unitNumber: u.unitNumber || uIdx + 1,
        title: u.title.trim(),
        description: u.description || '',
        topics: u.topics.map((t, tIdx) => ({
          title: t.title.trim(),
          topicNumber: `${u.unitNumber || uIdx + 1}.${tIdx + 1}`,
          difficulty: t.difficulty || 'Intermediate',
          estimatedMinutes: t.estimatedMinutes || 35,
          recommendedOrder: tIdx + 1,
          subtopics: t.subtopics || [],
          prerequisites: t.prerequisites || [],
          learningObjectives: t.learningObjectives || [],
        })),
      })),
      fileName: structuredData?.fileName,
      fileType: structuredData?.fileType,
      rawText: structuredData?.rawText,
      pageCount: structuredData?.pageCount,
      wordCount: structuredData?.wordCount,
      characterCount: structuredData?.characterCount,
    });
  };

  const totalTopicsCount = units.reduce((acc, u) => acc + (u.topics?.length || 0), 0);

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn max-w-5xl mx-auto">
      {/* Step Indicator Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-swiss-border dark:border-[#262626] pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono uppercase tracking-widest text-crimson bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/20 px-2.5 py-0.5 rounded font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              AI Extraction Complete • Review Step
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
            Review & Edit Syllabus Hierarchy
          </h2>
          <p className="text-xs sm:text-sm text-[#737373] mt-1 max-w-2xl">
            Inspect the extracted structure. You can edit names, add or remove units and topics, and reorder elements before saving permanently to your dashboard.
          </p>
        </div>

        {/* Quick Metrics */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="px-3.5 py-1.5 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] text-center font-mono">
            <span className="text-[10px] uppercase text-[#737373] block">Units</span>
            <span className="text-sm font-bold text-swiss-black dark:text-white tabular-nums">{units.length}</span>
          </div>
          <div className="px-3.5 py-1.5 rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] text-center font-mono">
            <span className="text-[10px] uppercase text-[#737373] block">Topics</span>
            <span className="text-sm font-bold text-crimson tabular-nums">{totalTopicsCount}</span>
          </div>
        </div>
      </div>

      {/* UNCERTAIN CONTENT / EXTRACTION WARNING BANNER */}
      {hasReviewAlerts && (
        <div className="p-4 sm:p-5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-mono text-xs font-bold uppercase tracking-wider">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Review Needed • Uncertain or OCR-Extracted Content Detected</span>
          </div>
          <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
            Some parts of the syllabus were flagged for review instead of guessing. Please verify unit titles and topic wording below before saving.
          </p>
          {(extractionWarnings.length > 0 || uncertainSections.length > 0 || analysisNotes.length > 0) && (
            <ul className="list-disc list-inside text-xs text-amber-900 dark:text-amber-200 space-y-1 font-mono">
              {extractionWarnings.map((w, i) => (
                <li key={`w-${i}`}>{w}</li>
              ))}
              {uncertainSections.map((u, i) => (
                <li key={`u-${i}`}>Uncertain: {u}</li>
              ))}
              {analysisNotes.map((n, i) => (
                <li key={`n-${i}`}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SUBJECT LEVEL METADATA CARD */}
      <div className="p-5 sm:p-6 rounded-lg bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-crimson flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-crimson" />
            Subject Configuration
          </h3>
          <span className="text-[10px] font-mono text-[#737373]">Editable</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-8 space-y-1.5">
            <label className="block text-xs font-mono font-bold text-swiss-black dark:text-white">
              Subject Name
            </label>
            <input
              type="text"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g. Computer Networks"
              className="w-full px-3.5 py-2 text-sm sm:text-base font-headline font-bold rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] focus:border-swiss-black dark:focus:border-white focus:outline-none text-swiss-black dark:text-white transition-colors"
            />
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label className="block text-xs font-mono font-bold text-swiss-black dark:text-white">
              Course Code (Optional)
            </label>
            <input
              type="text"
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="e.g. CS701"
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] focus:border-swiss-black dark:focus:border-white focus:outline-none text-swiss-black dark:text-white transition-colors"
            />
          </div>

          <div className="sm:col-span-12 space-y-1.5">
            <label className="block text-xs font-mono font-bold text-swiss-black dark:text-white">
              Subject Scope & Description (Optional)
            </label>
            <input
              type="text"
              value={subjectDescription}
              onChange={(e) => setSubjectDescription(e.target.value)}
              placeholder="Concise overview of curriculum scope and prerequisites..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-lg bg-swiss-surface dark:bg-[#1f1f1f] border border-swiss-border dark:border-[#333333] focus:border-swiss-black dark:focus:border-white focus:outline-none text-swiss-black dark:text-white transition-colors"
            />
          </div>
        </div>
      </div>

      {/* HIERARCHICAL TREE VIEW: SUBJECT -> UNITS -> TOPICS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-crimson" />
            <h3 className="font-headline text-base font-bold text-swiss-black dark:text-white tracking-tight">
              Curriculum Architecture Tree
            </h3>
          </div>
          <span className="text-xs font-mono text-[#737373]">
            Reorder or edit nodes in the tree
          </span>
        </div>

        {/* Tree Root Visual Connector */}
        <div className="relative pl-3 sm:pl-6 space-y-6 border-l-2 border-crimson/30 dark:border-crimson/40 ml-4 sm:ml-6">
          {/* Root Subject Marker */}
          <div className="absolute -left-2.5 -top-2 w-5 h-5 rounded-full bg-crimson text-white flex items-center justify-center text-[10px] font-bold">
            •
          </div>

          {units.map((unit, uIdx) => (
            <div
              key={unit.unitNumber || uIdx}
              className="relative p-5 rounded-lg bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] space-y-4 transition-all hover:border-swiss-black dark:hover:border-white group/unit"
            >
              {/* Branch connecting line */}
              <div className="absolute -left-3 sm:-left-6 top-6 w-3 sm:w-6 h-0.5 bg-crimson/30 dark:border-crimson/40" />

              {/* Unit Header Bar with Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-swiss-border dark:border-[#262626]">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="px-2.5 py-1 rounded bg-crimson text-white text-xs font-mono font-bold shrink-0">
                    UNIT {unit.unitNumber}
                  </span>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={unit.title}
                      onChange={(e) => handleUnitTitleChange(uIdx, e.target.value)}
                      placeholder="Unit Title"
                      className="w-full text-sm sm:text-base font-headline font-bold text-swiss-black dark:text-white bg-transparent border-b border-dashed border-swiss-border dark:border-[#333333] focus:border-crimson focus:outline-none py-0.5"
                    />
                  </div>
                </div>

                {/* Unit Reorder & Delete Actions */}
                <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0 font-mono text-xs">
                  <button
                    type="button"
                    onClick={() => handleMoveUnitUp(uIdx)}
                    disabled={uIdx === 0}
                    className="p-1.5 rounded hover:bg-swiss-surface dark:hover:bg-[#262626] text-[#737373] disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Move Unit Up"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveUnitDown(uIdx)}
                    disabled={uIdx === units.length - 1}
                    className="p-1.5 rounded hover:bg-swiss-surface dark:hover:bg-[#262626] text-[#737373] disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Move Unit Down"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteUnit(uIdx)}
                    className="p-1.5 rounded hover:bg-[#fef2f2] dark:hover:bg-crimson/20 text-[#737373] hover:text-crimson transition-colors"
                    title="Delete Unit"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Topics Under Unit (Tree Children) */}
              <div className="space-y-2 pl-2 sm:pl-4 border-l-2 border-swiss-border dark:border-[#262626] ml-2">
                <div className="text-[11px] font-mono text-[#737373] uppercase tracking-wider mb-2">
                  Topics in Unit {unit.unitNumber} ({unit.topics.length})
                </div>

                {unit.topics.map((topic, tIdx) => (
                  <div
                    key={topic.id || tIdx}
                    className="p-2.5 rounded-lg bg-swiss-surface/60 dark:bg-[#1f1f1f]/60 border border-swiss-border dark:border-[#262626] hover:border-swiss-black dark:hover:border-white transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <span className="w-6 h-6 rounded bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-swiss-black dark:text-white font-mono text-xs flex items-center justify-center shrink-0 tabular-nums">
                          {tIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={topic.title}
                          onChange={(e) => handleTopicTitleChange(uIdx, tIdx, e.target.value)}
                          placeholder="Topic Title"
                          className="w-full text-xs sm:text-sm font-headline text-swiss-black dark:text-white bg-transparent border-b border-dashed border-transparent hover:border-swiss-border focus:border-crimson focus:outline-none py-0.5"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0 text-[#737373]">
                        <button
                          type="button"
                          onClick={() => handleMoveTopicUp(uIdx, tIdx)}
                          disabled={tIdx === 0}
                          className="p-1 rounded hover:bg-swiss-surface dark:hover:bg-[#262626] disabled:opacity-20"
                          title="Move Topic Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveTopicDown(uIdx, tIdx)}
                          disabled={tIdx === unit.topics.length - 1}
                          className="p-1 rounded hover:bg-swiss-surface dark:hover:bg-[#262626] disabled:opacity-20"
                          title="Move Topic Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(uIdx, tIdx)}
                          className="p-1 rounded hover:bg-[#fef2f2] dark:hover:bg-crimson/20 hover:text-crimson transition-colors"
                          title="Delete Topic"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {Array.isArray(topic.subtopics) && topic.subtopics.length > 0 && (
                      <div className="pl-8 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono uppercase text-[#737373]">Subtopics:</span>
                        {topic.subtopics.map((st, sIdx) => (
                          <span
                            key={sIdx}
                            className="text-[11px] px-2 py-0.5 rounded bg-white dark:bg-[#141414] border border-swiss-border dark:border-[#333333] text-swiss-black dark:text-[#d4d4d4]"
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Inline Add Topic Input */}
                <div className="pt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={newTopicInputs[uIdx] || ''}
                    onChange={(e) =>
                      setNewTopicInputs((prev) => ({ ...prev, [uIdx]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTopic(uIdx);
                      }
                    }}
                    placeholder={`+ Add a topic to Unit ${unit.unitNumber}...`}
                    className="flex-1 px-3 py-1.5 text-xs font-headline rounded-lg bg-white dark:bg-[#121212] border border-swiss-border dark:border-[#333333] focus:border-crimson focus:outline-none text-swiss-black dark:text-white"
                  />
                  <Button
                    onClick={() => handleAddTopic(uIdx)}
                    variant="outline"
                    size="sm"
                    disabled={!newTopicInputs[uIdx]?.trim()}
                    icon={Plus}
                  >
                    Add Topic
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {/* Add New Unit Button in Tree */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleAddUnit}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed border-swiss-border dark:border-[#333333] hover:border-crimson hover:text-crimson bg-white dark:bg-[#171717] text-xs font-mono font-bold uppercase tracking-wider text-swiss-black dark:text-white transition-all w-full justify-center"
            >
              <Plus className="w-4 h-4 text-crimson" />
              <span>+ Add New Unit (UNIT {units.length + 1})</span>
            </button>
          </div>
        </div>
      </div>

      {/* VALIDATION ALERT */}
      {validationError && (
        <div className="p-3.5 rounded-lg bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/30 text-crimson text-xs flex items-center gap-2 font-mono animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* ACTION FOOTER: BACK / RE-ANALYZE & CONFIRM & SAVE */}
      <div className="sticky bottom-4 z-20 bg-white/95 dark:bg-[#171717]/95 backdrop-blur-md p-4 sm:p-5 rounded-lg border border-swiss-border dark:border-[#262626] shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
        <button
          type="button"
          id="btn-back-reanalyze"
          onClick={onBackReanalyze}
          disabled={isSaving}
          className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#737373] hover:text-crimson transition-colors uppercase tracking-wider order-2 sm:order-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back / Re-analyze</span>
        </button>

        <div className="flex items-center gap-3 w-full sm:w-auto order-1 sm:order-2 justify-end">
          <Button
            id="btn-confirm-save"
            onClick={handleConfirmAndSave}
            variant="primary"
            size="lg"
            loading={isSaving}
            icon={CheckCircle2}
            className="w-full sm:w-auto"
          >
            Confirm & Save Syllabus
          </Button>
        </div>
      </div>
    </div>
  );
}
