import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM_PROMPT = `You are a master academic educator and technical curriculum designer.
Your task is to generate an accurate, student-friendly, syllabus-grounded lesson for ONE specific topic inside a unit.

CRITICAL INSTRUCTIONS:
1. Return ONLY valid JSON matching the exact schema below.
2. Do NOT use markdown code fences or conversational text outside the JSON.
3. Focus specifically on the selected topic within its subject and unit context — do NOT write a generic overview of the entire subject.
4. Adapt depth to topic complexity ("topicComplexity": "simple" | "moderate" | "technical"):
   - For simple topics (e.g. definitions, introductions, history), keep explanations concise, clear, and focused without unnecessary bloat.
   - For technical topics (e.g. algorithms, architectures, Back Propagation, derivations), include working principles, components, types/classifications, advantages & limitations, applications, worked examples, formulas, and visual/ASCII architecture diagrams where relevant.
5. Clearly distinguish AI-generated supplementary learning material and practice questions from the original syllabus. NEVER claim generated questions are actual previous-year exam questions unless explicitly present in the provided source material.
6. Never invent or hallucinate missing experimental values. If source material lacks details, note limitations in "uncertainties".
7. Provide 4 multiple-choice questions with 4 distinct options each, 1 exact correctAnswer matching an option verbatim, and an explanation.

REQUIRED JSON SCHEMA:
{
  "lessonTitle": "Precise Title of the Selected Topic",
  "topicComplexity": "simple",
  "definition": "Clear, accurate, student-friendly definition specifically of this topic (not the whole subject).",
  "learningObjectives": ["Objective 1", "Objective 2"],
  "prerequisites": ["Prerequisite 1"],
  "simpleIntroduction": "Accessible intuition explaining what this topic is and why it matters in this unit.",
  "detailedExplanation": [
    {
      "stepNumber": 1,
      "title": "Meaning & Core Concept",
      "content": "Student-friendly explanation tailored to topic complexity."
    },
    {
      "stepNumber": 2,
      "title": "Working Principle / Components",
      "content": "Components, classifications, advantages/limitations, or applications as relevant."
    }
  ],
  "diagramOrVisual": "Optional ASCII block diagram or step flow if helpful for a technical topic, else empty string.",
  "advantagesAndLimitations": {
    "advantages": ["Advantage 1"],
    "limitations": ["Limitation 1"]
  },
  "applications": ["Real-world application 1"],
  "keyDefinitions": [
    {
      "term": "Essential Term 1",
      "definition": "Clear academic definition."
    }
  ],
  "workedExamples": [
    {
      "problem": "Concrete example or problem relevant to the topic",
      "solution": "Clear step-by-step or final outcome",
      "explanation": "Walkthrough explaining why."
    }
  ],
  "equationsAndFormulas": [
    {
      "formula": "Relevant mathematical formula (or empty array if topic is non-mathematical)",
      "description": "Variable meaning and intuition."
    }
  ],
  "keyPoints": ["Important point 1", "Important point 2"],
  "revisionNotes": "Concise high-density revision notes for exam review.",
  "practiceQuestions": ["Short/long exam preparation question 1"],
  "examPreparation": {
    "disclaimer": "AI-generated supplementary exam preparation material (not verified previous-year questions).",
    "importantPoints": ["Key exam point 1", "Key exam point 2"],
    "shortRevisionNotes": "Quick revision summary for this topic.",
    "importantDefinitions": [
      { "term": "Key Term", "definition": "Concise exam-ready definition." }
    ],
    "shortAnswerQuestions": ["Short-answer question 1", "Short-answer question 2"],
    "longAnswerQuestions": ["Long-answer question 1"]
  },
  "quizQuestions": [
    {
      "id": "q1",
      "question": "Conceptual question strictly about this topic?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "explanation": "Why Option A is correct.",
      "difficulty": "medium"
    }
  ],
  "nextTopics": ["Next logical topic"],
  "uncertainties": [],
  "sourceCoverage": {
    "groundedInSource": true,
    "coverageNotes": "Distinguishes syllabus context from AI-generated supplementary explanation.",
    "additionalAiContext": "Supplementary AI explanations and practice questions."
  }
}`;

function cleanAndParseJson(text: string): any {
  let cleaned = text.trim();
  if (cleaned.startsWith('```json')) cleaned = cleaned.slice(7);
  else if (cleaned.startsWith('```')) cleaned = cleaned.slice(3);
  if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3);
  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned);
  } catch (_e) {
    // Basic repair: extract outermost braces
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const sub = cleaned.substring(firstBrace, lastBrace + 1);
      // Remove trailing commas
      const repaired = sub.replace(/,\s*([\}\]])/g, '$1');
      return JSON.parse(repaired);
    }
    throw new Error('Unable to parse AI response as valid JSON.');
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 1. Authenticate Request
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Missing Authorization header.' } }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || supabaseAnonKey;

    const supabaseAuthClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabaseAuthClient.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session.' } }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Read Secrets
    const groqApiKey = Deno.env.get('GROQ_API_KEY')?.trim();
    const configuredModel = (Deno.env.get('GROQ_MODEL') || 'llama-3.3-70b-versatile').trim();

    if (!groqApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'MISSING_API_KEY',
            message: 'GROQ_API_KEY is not configured in Supabase Edge Function secrets.',
          },
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Parse Body
    const { topicTitle, subjectName, unitTitle, subtopics, sourceText, learningLevel, courseId, topicId, sourceFileId } = await req.json();

    if (!topicTitle || typeof topicTitle !== 'string' || !topicTitle.trim()) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'A topic title is required to generate a lesson.' },
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const level = ['beginner', 'intermediate', 'advanced'].includes(learningLevel) ? learningLevel : 'intermediate';

    const subtopicsLine = Array.isArray(subtopics) && subtopics.length > 0
      ? `SYLLABUS SUBTOPICS TO COVER: ${subtopics.join(', ')}\n`
      : '';

    const userPrompt = `TOPIC: ${topicTitle}
${subjectName ? `SUBJECT / COURSE: ${subjectName}` : ''}
${unitTitle ? `PARENT UNIT: ${unitTitle}` : ''}
${subtopicsLine}SELECTED LEARNING LEVEL: ${level}
${sourceText ? `\n--- SYLLABUS & SOURCE CONTEXT ---\n${sourceText.slice(0, 30000)}\n--- END CONTEXT ---` : 'NO ATTACHED SOURCE MATERIAL. Generate topic-specific lesson from academic standards.'}

Generate the structured JSON lesson specifically for "${topicTitle}". Ensure the definition defines this exact topic (not the whole subject), adapt detail depth to the topic's complexity, and include examPreparation with short/long practice questions clearly marked as AI-generated supplementary material.`;

    // 4. Request Groq API
    let activeModel = configuredModel;
    const groqRes = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${groqApiKey}`,
      },
      body: JSON.stringify({
        model: activeModel,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
      }),
    });

    let rawContent = '';
    if (!groqRes.ok) {
      const errText = await groqRes.text();
      // Try to query available models to pick a working model or report accurately
      let availableModels: string[] = [];
      try {
        const mRes = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { 'Authorization': `Bearer ${groqApiKey}` },
        });
        if (mRes.ok) {
          const mData = await mRes.json();
          availableModels = (mData.data || []).map((m: any) => m.id);
        }
      } catch (_) {}

      // If model not found and we have available models, prioritize general chat/instruction models
      if (errText.includes('model_not_found') && availableModels.length > 0) {
        const fallbackModel = availableModels.find((m) => m === 'openai/gpt-oss-120b')
          || availableModels.find((m) => m === 'openai/gpt-oss-20b')
          || availableModels.find((m) => m.includes('qwen') || m.includes('gpt-oss'))
          || availableModels.find((m) => !m.includes('whisper') && !m.includes('prompt-guard') && !m.includes('orpheus'))
          || availableModels[0];

        if (fallbackModel && fallbackModel !== activeModel) {
          activeModel = fallbackModel;
          const retryRes = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${groqApiKey}`,
            },
            body: JSON.stringify({
              model: activeModel,
              messages: [
                { role: 'system', content: SYSTEM_PROMPT },
                { role: 'user', content: userPrompt },
              ],
              temperature: 0.2,
              max_tokens: 4096,
              response_format: { type: 'json_object' },
            }),
          });

          if (retryRes.ok) {
            const retryData = await retryRes.json();
            rawContent = retryData.choices?.[0]?.message?.content || '{}';
          } else {
            const retryErr = await retryRes.text();
            return new Response(
              JSON.stringify({
                success: false,
                error: {
                  code: 'AI_PROVIDER_ERROR',
                  message: `Groq API retry failed with model '${activeModel}': ${retryErr}`,
                  availableModels,
                },
              }),
              { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
        }
      }

      if (!rawContent) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'AI_PROVIDER_ERROR',
              message: `Groq API returned status ${groqRes.status}. Details: ${errText}`,
              availableModels,
            },
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    } else {
      const groqData = await groqRes.json();
      rawContent = groqData.choices?.[0]?.message?.content || '{}';
    }

    let lessonJson: any;
    try {
      lessonJson = cleanAndParseJson(rawContent);
    } catch (parseErr: any) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'INVALID_AI_SCHEMA', message: 'Failed to parse lesson JSON: ' + parseErr.message },
        }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 5. Persist Lesson to Database (Both lessons table and quiz_questions)
    const supabaseDb = createClient(supabaseUrl, supabaseServiceKey);

    const baseLessonInsert = {
      user_id: user.id,
      course_id: courseId || null,
      topic_id: topicId || null,
      source_file_id: sourceFileId || null,
      title: lessonJson.lessonTitle || topicTitle,
      content_json: lessonJson,
      learning_level: level,
    };

    let { data: savedLesson, error: saveErr } = await supabaseDb
      .from('lessons')
      .insert({ ...baseLessonInsert, syllabus_id: courseId || null })
      .select()
      .single();

    if (saveErr && (saveErr.code === '42703' || saveErr.message?.includes('syllabus_id'))) {
      ({ data: savedLesson, error: saveErr } = await supabaseDb
        .from('lessons')
        .insert(baseLessonInsert)
        .select()
        .single());
    }

    if (saveErr) {
      console.warn('[EdgeFunction generate-lesson] Note saving error (non-fatal):', saveErr.message);
    }

    // Insert quiz questions into quiz_questions table if available
    if (savedLesson && Array.isArray(lessonJson.quizQuestions) && lessonJson.quizQuestions.length > 0) {
      const questionRows = lessonJson.quizQuestions.map((q: any, idx: number) => ({
        lesson_id: savedLesson.id,
        question_json: q,
        position: idx + 1,
      }));
      await supabaseDb.from('quiz_questions').insert(questionRows).select();
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          lessonId: savedLesson?.id || `temp-${Date.now()}`,
          title: lessonJson.lessonTitle || topicTitle,
          content: lessonJson,
          learningLevel: level,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('[EdgeFunction generate-lesson] Unhandled error:', err);
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: err.message || 'An unexpected error occurred.' },
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
