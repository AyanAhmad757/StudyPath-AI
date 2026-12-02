import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { documentParser } from '../services/documentParser';
import { syllabusService } from '../services/syllabusService';
import { aiService } from '../services/aiService';
import UploadDropzone from '../components/study/UploadDropzone';
import SyllabusReviewConfirm from '../components/study/SyllabusReviewConfirm';
import Button from '../components/common/Button';
import {
  Sparkles,
  ArrowLeft,
  AlertCircle,
  FileText,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Layers,
  BookOpen,
  ArrowRight,
  Cpu,
  Eye,
} from 'lucide-react';

export default function UploadSyllabusPage() {
  const { refreshUserData, showToast } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  // State Machine: 'idle' | 'analyzing' | 'review' | 'saving' | 'success' | 'error'
  const [currentState, setCurrentState] = useState('idle');
  const [selectedFile, setSelectedFile] = useState(null);
  const [progressData, setProgressData] = useState({ stage: 'idle', progress: 0, message: '' });
  const [extractedHierarchy, setExtractedHierarchy] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [savedSubject, setSavedSubject] = useState(null);

  const handleFileSelect = (file) => {
    setSelectedFile(file);
    setErrorMessage(null);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setErrorMessage(null);
    setProgressData({ stage: 'idle', progress: 0, message: '' });
    setCurrentState('idle');
  };

  // Step 1: Start Analysis for File Upload (PDF, DOCX, Images)
  const handleStartFileAnalysis = async () => {
    if (!selectedFile) return;

    setCurrentState('analyzing');
    setErrorMessage(null);
    setProgressData({ stage: 'extracting', progress: 20, message: 'Extracting text and tables from document...' });

    try {
      // 1. Extract text page-by-page or via OCR
      const extractionResult = await documentParser.extractTextFromFile(selectedFile, (p) => {
        setProgressData({
          stage: p.stage || 'extracting',
          progress: Math.min(60, p.progress || 30),
          message: p.message || 'Extracting document text...',
        });
      });

      const extractedText = extractionResult.fullText || extractionResult.rawCleanText || '';
      const detectedSubject = extractionResult.detectedSubject || selectedFile.name.replace(/\.[^/.]+$/, '');

      setProgressData({ stage: 'ai', progress: 75, message: 'Deconstructing syllabus with Groq AI...' });

      // 2. Invoke Groq AI without persisting to DB yet (persist: false)
      const structuredData = await aiService.analyzeSyllabus(
        extractedText,
        detectedSubject,
        {
          fileName: selectedFile.name,
          fileType: selectedFile.name.split('.').pop()?.toLowerCase(),
          persist: false,
        }
      );

      // Preserve raw metadata & extraction warnings for review screen and final save
      structuredData.rawText = extractedText;
      structuredData.fileName = selectedFile.name;
      structuredData.fileType = selectedFile.name.split('.').pop()?.toLowerCase();
      structuredData.pageCount = extractionResult.pageCount || 1;
      structuredData.wordCount = extractionResult.wordCount || 0;
      structuredData.characterCount = extractionResult.characterCount || extractedText.length;
      structuredData.isOcr = Boolean(extractionResult.isOcr);
      structuredData.extractionWarnings = extractionResult.warnings || [];
      structuredData.extractionConfidence = extractionResult.confidence || 'high';

      setExtractedHierarchy(structuredData);
      setCurrentState('review');
    } catch (err) {
      console.error('File analysis failed:', err);
      setErrorMessage(err.message || 'Failed to analyze syllabus document. Please check the file and try again.');
      setCurrentState('error');
    }
  };

  // Step 1 (Alt): Start Analysis for Manual Syllabus Entry
  const handleStartManualAnalysis = async ({ subjectName, syllabusText }) => {
    setCurrentState('analyzing');
    setErrorMessage(null);
    setProgressData({ stage: 'ai', progress: 40, message: 'Analyzing manual syllabus structure with Groq AI...' });

    try {
      const structuredData = await aiService.analyzeSyllabus(
        syllabusText,
        subjectName,
        {
          fileName: 'Manual Entry',
          fileType: 'manual',
          persist: false,
        }
      );

      structuredData.rawText = syllabusText;
      structuredData.fileName = 'Manual Entry';
      structuredData.fileType = 'manual';

      setExtractedHierarchy(structuredData);
      setCurrentState('review');
    } catch (err) {
      console.error('Manual analysis failed:', err);
      setErrorMessage(err.message || 'Failed to analyze manual syllabus. Please check formatting and try again.');
      setCurrentState('error');
    }
  };

  // Step 3: User Confirmed on Review Screen -> Save Permanently to Supabase
  const handleConfirmSave = async (finalData) => {
    setCurrentState('saving');
    setErrorMessage(null);

    try {
      // 1. Upload original document to Supabase Storage if file was provided
      let uploadedFileMeta = null;
      if (selectedFile) {
        try {
          uploadedFileMeta = await syllabusService.uploadSyllabusFile(selectedFile, user?.id);
        } catch (storageErr) {
          console.warn('Storage upload notice:', storageErr.message);
        }
      }

      const payloadToSave = {
        ...finalData,
        fileUrl: uploadedFileMeta?.fileUrl || null,
        fileName: uploadedFileMeta?.fileName || finalData.fileName || selectedFile?.name || 'Syllabus',
        fileType: finalData.fileType || (selectedFile ? selectedFile.name.split('.').pop()?.toLowerCase() : 'manual'),
      };

      // 2. Persist syllabus, units, and topics in Supabase
      const saved = await syllabusService.saveStructuredSyllabus(
        null, // Generates/upserts syllabus cleanly
        payloadToSave,
        user?.id
      );

      setSavedSubject(saved);

      if (refreshUserData) {
        await refreshUserData();
      }

      setCurrentState('success');
      showToast(`🎉 "${finalData.subject.name}" confirmed & saved to your dashboard!`, 'success');
    } catch (err) {
      console.error('Error confirming and saving syllabus:', err);
      setErrorMessage(err.message || 'Failed to save syllabus to database. Please retry.');
      setCurrentState('error');
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setExtractedHierarchy(null);
    setErrorMessage(null);
    setSavedSubject(null);
    setProgressData({ stage: 'idle', progress: 0, message: '' });
    setCurrentState('idle');
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn max-w-6xl mx-auto">
      {/* Return Navigation */}
      <div>
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#737373] hover:text-crimson transition-colors mb-3 uppercase tracking-wider"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Return to Dashboard
        </button>

        <div className="flex items-center gap-2 mb-1">
          <span className="text-[10px] font-mono uppercase tracking-widest text-crimson bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/20 px-2.5 py-0.5 rounded flex items-center gap-1 font-bold">
            <Sparkles className="w-3.5 h-3.5 text-crimson" />
            Curriculum Ingestion Engine
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
          Upload & Deconstruct Syllabus
        </h1>
        <p className="text-xs sm:text-sm text-[#737373] mt-1 max-w-3xl">
          Upload institutional syllabus specifications (PDF, DOCX, or scanned photos) or enter topics manually. Groq AI extracts authoritative units and topics for you to review and edit before saving.
        </p>
      </div>

      {/* STATE 1: IDLE / FILE SELECTION OR MANUAL ENTRY */}
      {currentState === 'idle' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left 7 Columns: Dropzone & Manual Switcher */}
            <div className="lg:col-span-7">
              <UploadDropzone
                onFileSelected={handleFileSelect}
                selectedFile={selectedFile}
                onRemoveFile={handleRemoveFile}
                onExtract={handleStartFileAnalysis}
                onManualSubmit={handleStartManualAnalysis}
                isExtracting={false}
              />
            </div>

            {/* Right 5 Columns: Guide Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 sm:p-6 rounded-lg bg-white dark:bg-[#171717] border border-swiss-border dark:border-[#262626] space-y-4">
                <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-swiss-black dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-crimson" />
                  Syllabus Workflow Guide
                </h3>

                <div className="space-y-3 text-xs text-swiss-black dark:text-white">
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333]">
                    <span className="w-5 h-5 rounded bg-crimson text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <h4 className="font-headline font-bold text-swiss-black dark:text-white">Upload or Enter Syllabus</h4>
                      <p className="text-[#737373] text-[11px] mt-0.5 font-normal">
                        Upload PDF, DOCX, PNG/JPG image, or type units manually.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333]">
                    <span className="w-5 h-5 rounded bg-swiss-black text-white dark:bg-white dark:text-swiss-black font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div>
                      <h4 className="font-headline font-bold text-swiss-black dark:text-white">Groq AI Extraction</h4>
                      <p className="text-[#737373] text-[11px] mt-0.5 font-normal">
                        AI decomposes subject name, units, and topics in exact original order without inventing missing items.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-lg bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333]">
                    <span className="w-5 h-5 rounded bg-crimson text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div>
                      <h4 className="font-headline font-bold text-swiss-black dark:text-white">Review & Confirm Screen</h4>
                      <p className="text-[#737373] text-[11px] mt-0.5 font-normal">
                        Inspect, edit, reorder, add or delete units and topics before confirming to save.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-swiss-border dark:border-[#262626] flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#737373]">
                  <span className="bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-2 py-0.5 rounded font-bold text-swiss-black dark:text-white">PDF</span>
                  <span className="bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-2 py-0.5 rounded font-bold text-swiss-black dark:text-white">DOCX</span>
                  <span className="bg-swiss-surface dark:bg-[#262626] border border-swiss-border dark:border-[#333333] px-2 py-0.5 rounded font-bold text-swiss-black dark:text-white">JPG / PNG</span>
                  <span>• Limit 10 MB</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STATE 2: ANALYZING SPINNER & PROGRESS */}
      {currentState === 'analyzing' && (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-10 sm:p-14 text-center max-w-lg mx-auto space-y-6 animate-fadeIn">
          <div className="w-14 h-14 rounded-lg bg-crimson text-white mx-auto flex items-center justify-center">
            <Sparkles className="w-7 h-7 animate-pulse" />
          </div>

          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-crimson bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/20 px-3 py-1 rounded inline-block mb-2">
              Groq AI Analysis Engine
            </span>
            <h3 className="text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Deconstructing syllabus architecture...
            </h3>
            <p className="text-xs sm:text-sm text-[#737373] mt-2 max-w-xs mx-auto">
              Extracting subject, units, and topics in original sequence.
            </p>
          </div>

          <div className="space-y-2 max-w-xs mx-auto">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-crimson font-bold flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {progressData.message || 'Extracting syllabus hierarchy...'}
              </span>
              <span className="tabular-nums font-bold text-swiss-black dark:text-white">{progressData.progress}%</span>
            </div>
            <div className="w-full h-2 bg-swiss-surface dark:bg-[#262626] rounded-full overflow-hidden border border-swiss-border dark:border-[#333333]">
              <div
                className="h-full bg-crimson rounded-full transition-all duration-300"
                style={{ width: `${progressData.progress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* STATE 3: REVIEW AND CONFIRM SCREEN */}
      {currentState === 'review' && extractedHierarchy && (
        <SyllabusReviewConfirm
          structuredData={extractedHierarchy}
          onBackReanalyze={handleReset}
          onConfirmSave={handleConfirmSave}
          isSaving={false}
        />
      )}

      {/* STATE 4: SAVING TO SUPABASE */}
      {currentState === 'saving' && (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-10 sm:p-14 text-center max-w-lg mx-auto space-y-6 animate-fadeIn">
          <div className="w-14 h-14 rounded-lg bg-crimson text-white mx-auto flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>

          <div>
            <h3 className="text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Saving Syllabus to Supabase Registry...
            </h3>
            <p className="text-xs sm:text-sm text-[#737373] mt-2 max-w-xs mx-auto">
              Persisting subject, units, topics, and initial learning telemetry.
            </p>
          </div>
        </div>
      )}

      {/* STATE 5: CONFIRMATION SUCCESS */}
      {currentState === 'success' && (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-swiss-border dark:border-[#262626] p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-6 animate-fadeIn">
          <div className="w-14 h-14 rounded-lg bg-crimson text-white mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 stroke-[2.5]" />
          </div>

          <div>
            <span className="text-[10px] uppercase font-mono font-bold tracking-widest text-crimson bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/20 px-3 py-1 rounded inline-block mb-2">
              Syllabus Confirmed & Saved
            </span>
            <h2 className="text-xl sm:text-2xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              {savedSubject?.name || 'Syllabus Ready'}
            </h2>
            <p className="text-xs sm:text-sm text-[#737373] mt-1.5 max-w-md mx-auto">
              Your syllabus has been saved permanently to your dashboard with all units and topics ready for learning.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="bg-swiss-surface dark:bg-[#1f1f1f] rounded-lg p-5 text-left border border-swiss-border dark:border-[#262626] space-y-2.5 text-xs font-mono">
            <div className="flex justify-between py-1 border-b border-swiss-border dark:border-[#262626]">
              <span className="text-[#737373]">Subject Name:</span>
              <span className="font-bold text-swiss-black dark:text-white font-headline text-sm">{savedSubject?.name}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-swiss-border dark:border-[#262626]">
              <span className="text-[#737373]">Course Code:</span>
              <span className="font-bold text-crimson">{savedSubject?.code || 'CS701'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-swiss-border dark:border-[#262626]">
              <span className="text-[#737373]">Units Count:</span>
              <span className="font-bold text-swiss-black dark:text-white tabular-nums">{savedSubject?.unitsCount || savedSubject?.units?.length || 0} Units</span>
            </div>
            <div className="flex justify-between py-1 border-b border-swiss-border dark:border-[#262626]">
              <span className="text-[#737373]">Topics Count:</span>
              <span className="font-bold text-swiss-black dark:text-white tabular-nums">{savedSubject?.topicsCount || 0} Topics</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#737373]">Saved Status:</span>
              <span className="font-bold text-crimson flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Permanently Saved to Supabase
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              onClick={() => navigate('/dashboard')}
              variant="outline"
              size="md"
              className="w-full sm:w-auto"
            >
              Go to Dashboard
            </Button>
            <Button
              onClick={() => navigate(`/study/${savedSubject?.id}`)}
              variant="primary"
              size="md"
              icon={ArrowRight}
              iconPosition="right"
              className="w-full sm:w-auto"
            >
              Examine Course Units
            </Button>
          </div>
        </div>
      )}

      {/* STATE 6: ERROR (WITH RETRY SUPPORT) */}
      {currentState === 'error' && (
        <div className="bg-white dark:bg-[#171717] rounded-lg border border-crimson/30 p-8 sm:p-10 max-w-xl mx-auto text-center space-y-5 animate-fadeIn">
          <div className="w-12 h-12 rounded-lg bg-[#fef2f2] dark:bg-crimson/10 border border-crimson/30 text-crimson mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>

          <div>
            <h3 className="text-lg sm:text-xl font-headline font-bold text-swiss-black dark:text-white tracking-tight">
              Syllabus Analysis Exception
            </h3>
            <p className="text-xs sm:text-sm text-crimson mt-2 max-w-md mx-auto font-mono leading-relaxed">
              {errorMessage}
            </p>
          </div>

          <div className="bg-swiss-surface dark:bg-[#1f1f1f] rounded-lg p-4 text-xs text-[#737373] text-left space-y-1.5 border border-swiss-border dark:border-[#262626] font-mono">
            <p className="font-bold text-swiss-black dark:text-white">Troubleshooting Suggestions:</p>
            <ul className="list-disc list-inside space-y-1 text-[11px]">
              <li>Ensure the document contains readable syllabus content (Units, Modules, Topics).</li>
              <li>For images, ensure the photo is sharp, right-side up, and text is clearly visible.</li>
              <li>You can also switch to <strong>"Enter Syllabus Manually"</strong> to type or paste the syllabus directly.</li>
            </ul>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              onClick={handleReset}
              variant="primary"
              size="md"
              icon={RotateCcw}
              className="w-full sm:w-auto"
            >
              Start Over
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
