import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM_PROMPT = `You are an expert academic examiner.
Generate 5 high-quality, non-duplicate multiple-choice quiz questions strictly for the selected syllabus topic and its parent unit.

CRITICAL RULES:
1. Stay strictly focused on the selected topic and its parent unit. NEVER generate questions from unrelated units.
2. Every question must have EXACTLY 4 distinct, plausible options.
3. There must be ONE correct answer, and "correctAnswer" must match one of the 4 options verbatim.
4. Provide a clear, educational explanation of why the correct answer is right.
5. Avoid duplicate or near-duplicate questions. If "existingQuestions" are provided, do NOT repeat them.
6. Set "difficulty" on each question to the requested difficulty ("easy", "medium", or "hard").
7. Return ONLY valid JSON matching this schema:
{
  "questions": [
    {
      "id": "q1",
      "question": "Clear question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "explanation": "Detailed explanation.",
      "difficulty": "medium"
    }
  ]
}`;

function normalizeDifficulty(input?: string): string {
  const val = (input || 'medium').toString().toLowerCase().trim();
  if (val === 'beginner' || val === 'easy') return 'easy';
  if (val === 'advanced' || val === 'hard') return 'hard';
  return 'medium';
}

function validateQuizQuestions(questions: any[], difficulty: string): { valid: boolean; cleaned: any[]; error?: string } {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { valid: false, cleaned: [], error: 'No quiz questions generated.' };
  }

  const seenQuestions = new Set<string>();
  const cleaned: any[] = [];

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (!q || typeof q !== 'object') continue;
    const qText = (q.question || '').toString().trim();
    if (!qText) continue;

    const normQ = qText.toLowerCase();
    if (seenQuestions.has(normQ)) continue;
    seenQuestions.add(normQ);

    const options = Array.isArray(q.options)
      ? Array.from(new Set(q.options.map((o: any) => String(o).trim()).filter(Boolean)))
      : [];

    if (options.length !== 4) continue;

    let correctAnswer = (q.correctAnswer || '').toString().trim();
    const matchedOpt = options.find((o) => o.toLowerCase() === correctAnswer.toLowerCase());
    if (!matchedOpt) continue;
    correctAnswer = matchedOpt;

    cleaned.push({
      id: (q.id && String(q.id).trim()) || `q-${Date.now()}-${i + 1}`,
      question: qText,
      options,
      correctAnswer,
      explanation: (q.explanation || '').toString().trim() || `The correct answer is "${correctAnswer}".`,
      difficulty: normalizeDifficulty(q.difficulty || difficulty),
    });
  }

  if (cleaned.length < 3) {
    return { valid: false, cleaned, error: 'Fewer than 3 valid 4-option unique questions produced.' };
  }

  return { valid: true, cleaned };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Missing Authorization header.' } }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const groqApiKey = Deno.env.get('GROQ_API_KEY')?.trim();
    const configuredModel = (Deno.env.get('GROQ_MODEL') || 'llama-3.3-70b-versatile').trim();

    if (!groqApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'MISSING_API_KEY', message: 'GROQ_API_KEY is not configured.' } }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { topicTitle, subjectName, unitTitle, lessonText, difficulty, existingQuestions } = await req.json();

    if (!topicTitle || typeof topicTitle !== 'string' || !topicTitle.trim()) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'topicTitle is required.' } }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const targetDifficulty = normalizeDifficulty(difficulty);
    const existingList = Array.isArray(existingQuestions) && existingQuestions.length > 0
      ? `\nDO NOT REPEAT THESE EXISTING QUESTIONS:\n- ${existingQuestions.slice(0, 15).join('\n- ')}`
      : '';

    const userPrompt = `TOPIC: ${topicTitle.trim()}
${subjectName ? `SUBJECT: ${subjectName}` : ''}
${unitTitle ? `PARENT UNIT: ${unitTitle}` : ''}
DIFFICULTY LEVEL: ${targetDifficulty}
${lessonText ? `\n--- TOPIC CONTENT ---\n${lessonText.slice(0, 18000)}\n--- END TOPIC CONTENT ---` : ''}${existingList}

Generate 5 unique ${targetDifficulty}-difficulty multiple-choice questions strictly about "${topicTitle.trim()}" within "${unitTitle || subjectName || 'this unit'}". Each question must have 4 options and 1 correct answer.`;

    const callGroq = async (extraMessage?: string) => {
      const messages: any[] = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ];
      if (extraMessage) {
        messages.push({ role: 'user', content: extraMessage });
      }
      return await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model: configuredModel,
          messages,
          temperature: 0.25,
          max_tokens: 2500,
          response_format: { type: 'json_object' },
        }),
      });
    };

    let groqRes = await callGroq();
    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return new Response(
        JSON.stringify({ success: false, error: { code: 'GROQ_ERROR', message: errText } }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let data = await groqRes.json();
    let parsed: any = {};
    try {
      parsed = JSON.parse(data.choices?.[0]?.message?.content || '{"questions":[]}');
    } catch (_) {
      parsed = { questions: [] };
    }

    let validation = validateQuizQuestions(parsed.questions || [], targetDifficulty);

    // 1 controlled retry if validation failed
    if (!validation.valid) {
      const retryRes = await callGroq(
        `Previous attempt failed validation (${validation.error}). Return valid JSON with 5 unique questions, each having EXACTLY 4 distinct options and a "correctAnswer" matching one option verbatim.`
      );
      if (retryRes.ok) {
        const retryData = await retryRes.json();
        try {
          const retryParsed = JSON.parse(retryData.choices?.[0]?.message?.content || '{"questions":[]}');
          validation = validateQuizQuestions(retryParsed.questions || [], targetDifficulty);
        } catch (_) { }
      }
    }

    if (!validation.valid) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'INVALID_QUIZ_OUTPUT',
            message: validation.error || 'Quiz generation produced invalid questions. Please retry.',
          },
        }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, data: validation.cleaned }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
