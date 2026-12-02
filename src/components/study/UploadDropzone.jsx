import React, { useState, useRef, useEffect } from 'react';
import Button from '../common/Button';
import {
  UploadCloud,
  FileText,
  X,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Image as ImageIcon,
  Edit3,
  Layers,
  FileCode,
  ArrowRight,
  Loader2,
} from 'lucide-react';

export default function UploadDropzone({
  onFileSelected,
  selectedFile,
  onRemoveFile,
  onExtract,
  onManualSubmit,
  isExtracting = false,
  progressData = null,
}) {
  const [activeTab, setActiveTab] = useState('upload'); // 'upload' | 'manual'
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(null);
  const fileInputRef = useRef(null);

  // Manual entry state
  const [manualSubjectName, setManualSubjectName] = useState('');
  const [manualSyllabusText, setManualSyllabusText] = useState('');

  // Generate image preview when file changes
  useEffect(() => {
    if (selectedFile && selectedFile.type?.startsWith('image/')) {
      const url = URL.createObjectURL(selectedFile);
      setImagePreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setImagePreviewUrl(null);
    }
  }, [selectedFile]);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const validateAndProcessFile = (file) => {
    setError(null);
    if (!file) return;

    const maxSize = 10 * 1024 * 1024; // 10 MB
    if (file.size > maxSize) {
      setError('File is too large. Maximum supported file size is 10 MB.');
      return;
    }

    const validExtensions = ['pdf', 'docx', 'doc', 'jpg', 'jpeg', 'png', 'webp', 'txt'];
    const ext = file.name.split('.').pop()?.toLowerCase();

    if (!validExtensions.includes(ext)) {
      setError('Unsupported file type. Please upload a PDF, DOCX, JPG, PNG, or TXT syllabus document.');
      return;
    }

    onFileSelected(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndProcessFile(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndProcessFile(e.target.files[0]);
    }
  };

  const handleManualAnalyzeClick = () => {
    setError(null);
    if (!manualSubjectName.trim()) {
      setError('Please provide a Subject / Course name for your syllabus.');
      return;
    }
    if (!manualSyllabusText.trim() || manualSyllabusText.trim().length < 25) {
      setError('Please enter your syllabus units and topics (at least 25 characters).');
      return;
    }

    if (onManualSubmit) {
      onManualSubmit({
        subjectName: manualSubjectName.trim(),
        syllabusText: manualSyllabusText.trim(),
      });
    } else if (onExtract) {
      // Fallback
      onExtract();
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const isImageFile = selectedFile && (
    selectedFile.type?.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp'].includes(selectedFile.name.split('.').pop()?.toLowerCase())
  );

  return (
    <div className="w-full space-y-4">
      {/* Mode Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-swiss-border dark:border-[#262626] pb-3">
        <button
          type="button"
          id="tab-upload-doc"
          onClick={() => {
            setActiveTab('upload');
            setError(null);
          }}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
            activeTab === 'upload'
              ? 'bg-crimson text-white shadow-xs'
              : 'text-[#737373] hover:text-swiss-black dark:hover:text-white bg-swiss-surface dark:bg-[#262626]'
          }`}
        >
          <UploadCloud className="w-3.5 h-3.5" />
          <span>Upload Document (PDF, DOCX, Image)</span>
        </button>

        <button
          type="button"
          id="tab-manual-entry"
          onClick={() => {
            setActiveTab('manual');
            setError(null);
          }}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
            activeTab === 'manual'
              ? 'bg-crimson text-white shadow-xs'
              : 'text-[#737373] hover:text-swiss-black dark:hover:text-white bg-swiss-surface dark:bg-[#262626]'
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Enter Syllabus Manually</span>
        </button>
      </div>

      {/* MODE 1: FILE UPLOAD */}
      {activeTab === 'upload' && (
        <>
          {!selectedFile ? (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-8 sm:p-12 text-center transition-all cursor-pointer ${
                isDragOver
                  ? 'border-crimson bg-[#fef2f2] dark:bg-crimson/10'
                  : 'border-swiss-border dark:border-[#333333] bg-white dark:bg-[#171717] hover:border-swiss-black dark:hover:border-white'
              }`}
            >
              <input
                ref={fileInputRef}
                id="syllabus-file-input"
                type="file"
                accept=".pdf,.docx,.doc,.jpg,.jpeg,.png,.webp,.txt"
                onChange={handleInputChange}
                className="hidden"
              />

              <div className="w-14 h-14 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-swiss-black dark:text-white mx-auto flex items-center justify-center mb-4">
                <UploadCloud className="w-7 h-7 text-crimson" />
              </div>

              <h3 className="font-headline text-base sm:text-lg font-bold text-swiss-black dark:text-white mb-1 tracking-tight">
                Select or drag your syllabus file
              </h3>
              <p className="text-xs sm:text-sm text-[#737373] mb-4 max-w-md mx-auto">
                Supports <span className="font-bold text-swiss-black dark:text-white">PDF</span>, <span className="font-bold text-swiss-black dark:text-white">DOCX</span>, and image photos (<span className="font-bold text-swiss-black dark:text-white">JPG, PNG</span>). Click to <span className="text-crimson font-bold underline underline-offset-4">Browse Files</span>
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#737373]">
                <span className="inline-flex items-center gap-1.5 bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-3 py-1 rounded font-mono text-[11px] text-swiss-black dark:text-white">
                  <FileText className="w-3.5 h-3.5 text-crimson" />
                  PDF, DOCX
                </span>
                <span className="inline-flex items-center gap-1.5 bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-3 py-1 rounded font-mono text-[11px] text-swiss-black dark:text-white">
                  <ImageIcon className="w-3.5 h-3.5 text-crimson" />
                  JPG, JPEG, PNG
                </span>
                <span className="bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-2.5 py-1 rounded font-mono text-[10px] text-[#737373]">
                  MAX 10 MB
                </span>
              </div>

              <div className="mt-4 pt-4 border-t border-swiss-border dark:border-[#262626] flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono text-[#737373]">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3 text-crimson" /> Scanned OCR & PDF parser
                </span>
                <span>•</span>
                <span>Review & edit hierarchy before saving</span>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-5 sm:p-6 space-y-4">
              {/* Header with File Meta */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] text-crimson flex items-center justify-center shrink-0">
                    {isImageFile ? <ImageIcon className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
                  </div>

                  <div className="truncate">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-crimson block">
                      Uploaded File
                    </span>
                    <h4 className="font-headline text-sm sm:text-base font-bold text-swiss-black dark:text-white truncate">
                      {selectedFile.name}
                    </h4>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#737373] mt-1 font-mono">
                      <span>{formatFileSize(selectedFile.size)}</span>
                      <span>•</span>
                      <span className="text-crimson font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready to Analyze
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {!isExtracting && (
                    <button
                      type="button"
                      onClick={onRemoveFile}
                      className="p-2 text-[#737373] hover:text-crimson hover:bg-swiss-surface dark:hover:bg-[#262626] rounded-lg transition-colors flex items-center gap-1 text-xs font-mono"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                      <span className="hidden sm:inline">Change File</span>
                    </button>
                  )}
                </div>
              </div>

              {/* FILE PREVIEW (where supported) */}
              {isImageFile && imagePreviewUrl && (
                <div className="rounded-lg border border-swiss-border dark:border-[#262626] p-3 bg-swiss-surface/40 dark:bg-[#121212] flex flex-col items-center gap-2">
                  <div className="flex items-center justify-between w-full text-xs font-mono text-[#737373] px-1">
                    <span className="flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-crimson" />
                      Image Syllabus Preview
                    </span>
                    <span>Tesseract OCR will parse text</span>
                  </div>
                  <div className="max-h-64 overflow-hidden rounded border border-swiss-border dark:border-[#333333] flex items-center justify-center bg-black/5 dark:bg-black/30 w-full">
                    <img
                      src={imagePreviewUrl}
                      alt="Uploaded Syllabus Preview"
                      className="max-h-64 w-auto object-contain"
                    />
                  </div>
                </div>
              )}

              {!isImageFile && (
                <div className="rounded-lg border border-swiss-border dark:border-[#262626] p-4 bg-swiss-surface/40 dark:bg-[#121212] space-y-1.5 text-xs font-mono">
                  <div className="flex items-center justify-between text-[#737373]">
                    <span className="flex items-center gap-1.5 text-swiss-black dark:text-white font-bold">
                      <FileText className="w-3.5 h-3.5 text-crimson" />
                      {selectedFile.name.endsWith('.pdf') ? 'PDF Document Preview' : 'Word Document Preview'}
                    </span>
                    <span className="text-[11px]">Format: {selectedFile.name.split('.').pop()?.toUpperCase()}</span>
                  </div>
                  <p className="text-[11px] text-[#737373] leading-relaxed">
                    Page layout, tables, units, and topic listings will be extracted and structured by Groq AI.
                  </p>
                </div>
              )}

              {/* PROGRESS INDICATOR */}
              {isExtracting && (
                <div className="space-y-2 pt-2 border-t border-swiss-border dark:border-[#262626] animate-fadeIn">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-crimson font-bold flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {progressData?.message || 'Extracting document content and analyzing...'}
                    </span>
                    <span className="tabular-nums font-bold text-swiss-black dark:text-white">
                      {progressData?.progress || 45}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-swiss-surface dark:bg-[#262626] rounded-full overflow-hidden border border-swiss-border dark:border-[#333333]">
                    <div
                      className="h-full bg-crimson rounded-full transition-all duration-300"
                      style={{ width: `${progressData?.progress || 45}%` }}
                    />
                  </div>
                </div>
              )}

              {/* ACTION FOOTER */}
              <div className="pt-4 border-t border-swiss-border dark:border-[#262626] flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-[#737373] font-mono">
                  AI will decompose this syllabus into units and topics for your review.
                </p>

                <Button
                  onClick={onExtract}
                  variant="primary"
                  size="lg"
                  loading={isExtracting}
                  icon={Sparkles}
                  className="w-full sm:w-auto shrink-0"
                >
                  Analyze Syllabus
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE 2: ENTER SYLLABUS MANUALLY */}
      {activeTab === 'manual' && (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-5 sm:p-6 space-y-4 animate-fadeIn">
          <div className="border-b border-swiss-border dark:border-[#262626] pb-3">
            <h3 className="font-headline text-base font-bold text-swiss-black dark:text-white flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-crimson" />
              Manual Syllabus Entry
            </h3>
            <p className="text-xs text-[#737373] mt-0.5">
              Don't have a syllabus document? Type or paste your subject and units directly below.
            </p>
          </div>

          {/* Subject Name Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-swiss-black dark:text-white">
              Subject Name <span className="text-crimson">*</span>
            </label>
            <input
              type="text"
              id="manual-subject-name"
              value={manualSubjectName}
              onChange={(e) => setManualSubjectName(e.target.value)}
              placeholder="e.g. Computer Networks, Database Management Systems, Operating Systems"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-lg bg-swiss-surface dark:bg-[#121212] border border-swiss-border dark:border-[#333333] focus:border-swiss-black dark:focus:border-white focus:outline-none text-swiss-black dark:text-white font-headline transition-colors"
            />
          </div>

          {/* Syllabus Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-swiss-black dark:text-white">
                Syllabus Units & Topics <span className="text-crimson">*</span>
              </label>
              <span className="text-[11px] font-mono text-[#737373]">
                {manualSyllabusText.length} characters
              </span>
            </div>
            <textarea
              rows={12}
              id="manual-syllabus-text"
              value={manualSyllabusText}
              onChange={(e) => setManualSyllabusText(e.target.value)}
              placeholder={`UNIT I: Introduction to Computer Networks\n- Introduction to Networks\n- Network Components\n- Network Topologies\n- Types of Networks\n\nUNIT II: Network Models\n- OSI Model\n- TCP/IP Model\n- Network Protocols\n\nUNIT III: Data Link Layer\n- Framing\n- Error Detection and Correction\n- Flow Control`}
              className="w-full p-4 text-xs sm:text-sm font-mono leading-relaxed rounded-lg bg-swiss-surface dark:bg-[#121212] border border-swiss-border dark:border-[#333333] focus:border-swiss-black dark:focus:border-white focus:outline-none text-swiss-black dark:text-white resize-y"
            />
            <p className="text-[11px] text-[#737373] font-mono">
              Tip: List each unit with its unit number and title, followed by topics on separate lines.
            </p>
          </div>

          {/* PROGRESS INDICATOR (Manual Mode) */}
          {isExtracting && (
            <div className="space-y-2 pt-2 border-t border-swiss-border dark:border-[#262626] animate-fadeIn">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-crimson font-bold flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing manual syllabus structure with Groq AI...
                </span>
                <span className="tabular-nums font-bold text-swiss-black dark:text-white">
                  {progressData?.progress || 60}%
                </span>
              </div>
              <div className="w-full h-2 bg-swiss-surface dark:bg-[#262626] rounded-full overflow-hidden border border-swiss-border dark:border-[#333333]">
                <div
                  className="h-full bg-crimson rounded-full transition-all duration-300"
                  style={{ width: `${progressData?.progress || 60}%` }}
                />
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t border-swiss-border dark:border-[#262626] flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-[#737373] font-mono">
              AI will extract and organize your units & topics for review.
            </span>

            <Button
              id="btn-analyze-manual"
              onClick={handleManualAnalyzeClick}
              variant="primary"
              size="lg"
              loading={isExtracting}
              icon={Sparkles}
              disabled={!manualSubjectName.trim() || !manualSyllabusText.trim()}
              className="w-full sm:w-auto shrink-0"
            >
              Analyze Syllabus
            </Button>
          </div>
        </div>
      )}

      {/* ERROR ALERT */}
      {error && (
        <div className="p-3.5 rounded-lg bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/30 text-crimson text-xs flex items-center gap-2 font-mono">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
