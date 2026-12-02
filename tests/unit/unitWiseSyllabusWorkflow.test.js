import { describe, it, expect, beforeEach } from 'vitest';
import { validateSyllabusStructureStrict } from '../../src/schemas/validationSchemas';
import { documentParser } from '../../src/services/documentParser';
import { syllabusService } from '../../src/services/syllabusService';
import { progressService } from '../../src/services/progressService';
import { aiTeachingEngine } from '../../src/services/api/aiTeachingEngine';
import { quizEngineService } from '../../src/services/api/quizEngineService';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

describe('Unit-Wise Syllabus Learning System Workflow', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
  });

  it('recognizes Roman numerals, Arabic numerals, and Module unit headings', () => {
    expect(documentParser.isSyllabusHeading('UNIT I – Introduction to ANN')).toBe(true);
    expect(documentParser.isSyllabusHeading('UNIT IV: Associative Memory Networks')).toBe(true);
    expect(documentParser.isSyllabusHeading('Unit 1: Foundations')).toBe(true);
    expect(documentParser.isSyllabusHeading('Module 2: Supervised Learning')).toBe(true);
    expect(documentParser.isSyllabusHeading('Chapter 5: Optimization')).toBe(true);
  });

  it('validates dynamic multi-unit syllabi (3, 4, 5, 6+ units) and rejects duplicates or empty titles', () => {
    const neuralNetworksSyllabus = {
      subject: {
        name: 'Neural Networks',
        code: '',
        description: 'Artificial neural networks, models, learning rules, and associative memory.',
      },
      units: [
        {
          unitNumber: 1,
          title: 'Introduction to ANN',
          topics: [
            { title: 'Need of Artificial Neural Network', recommendedOrder: 1 },
            { title: 'Biological Neurons and Memory', recommendedOrder: 2 },
            { title: 'Structure and Function of a Single Neuron', recommendedOrder: 3 },
            { title: 'Biological Neuron Equivalencies to Artificial Neuron Model', recommendedOrder: 4 },
            { title: 'Evolution of Neural Network', recommendedOrder: 5 },
            { title: 'Application of Artificial Neural Network', recommendedOrder: 6 },
            { title: 'Models of Artificial Neuron', recommendedOrder: 7 },
            { title: 'Activation Functions', subtopics: ['Threshold', 'Sigmoid', 'Linear'], recommendedOrder: 8 },
          ],
        },
        {
          unitNumber: 2,
          title: 'McCulloch and Pitts Neural Network, Hebb Model, Supervised Learning Network and Adaptive Linear Neuron',
          topics: [
            { title: 'McCulloch-Pitts Neuron Model', recommendedOrder: 1 },
            { title: 'Hebb Network', recommendedOrder: 2 },
            { title: 'Perceptron Networks', recommendedOrder: 3 },
            { title: 'Adaptive Linear Neuron (Adaline)', recommendedOrder: 4 },
          ],
        },
        {
          unitNumber: 3,
          title: 'Learning Rules and Back Propagation Network',
          topics: [
            { title: 'Learning Rules', recommendedOrder: 1 },
            { title: 'Back Propagation Network', recommendedOrder: 2 },
          ],
        },
        {
          unitNumber: 4,
          title: 'Associative Memory Networks',
          topics: [
            { title: 'Auto-associative Memory Network', recommendedOrder: 1 },
            { title: 'Hetero-associative Memory Network', recommendedOrder: 2 },
            { title: 'Bidirectional Associative Memory (BAM)', recommendedOrder: 3 },
            { title: 'Hopfield Networks', recommendedOrder: 4 },
          ],
        },
      ],
    };

    const nnResult = validateSyllabusStructureStrict(neuralNetworksSyllabus);
    expect(nnResult.valid).toBe(true);
    expect(nnResult.errors).toEqual([]);

    // 6-unit dynamic syllabus
    const sixUnitSyllabus = {
      subject: { name: 'Deep Learning', code: 'DL601', description: '' },
      units: Array.from({ length: 6 }, (_, i) => ({
        unitNumber: i + 1,
        title: `Module ${i + 1}`,
        topics: [{ title: `Core Topic ${i + 1}.1`, recommendedOrder: 1 }],
      })),
    };
    expect(validateSyllabusStructureStrict(sixUnitSyllabus).valid).toBe(true);

    // Reject duplicate unit number
    const dupUnit = {
      subject: { name: 'Test Subject' },
      units: [
        { unitNumber: 1, title: 'Unit A', topics: [{ title: 'Topic 1' }] },
        { unitNumber: 1, title: 'Unit B', topics: [{ title: 'Topic 2' }] },
      ],
    };
    const dupUnitResult = validateSyllabusStructureStrict(dupUnit);
    expect(dupUnitResult.valid).toBe(false);
    expect(dupUnitResult.errors.some((e) => e.includes('Duplicate unit number'))).toBe(true);

    // Reject duplicate topics inside the same unit
    const dupTopic = {
      subject: { name: 'Test Subject' },
      units: [
        {
          unitNumber: 1,
          title: 'Unit A',
          topics: [{ title: 'Activation Functions' }, { title: 'activation functions' }],
        },
      ],
    };
    const dupTopicResult = validateSyllabusStructureStrict(dupTopic);
    expect(dupTopicResult.valid).toBe(false);
    expect(dupTopicResult.errors.some((e) => e.includes('Duplicate topic'))).toBe(true);

    // Reject empty topic title
    const emptyTopic = {
      subject: { name: 'Test Subject' },
      units: [{ unitNumber: 1, title: 'Unit A', topics: [{ title: '   ' }] }],
    };
    expect(validateSyllabusStructureStrict(emptyTopic).valid).toBe(false);
  });

  it('tracks topic in-progress on open, completes on toggle, preserves existing syllabi, and calculates unit & overall progress dynamically', async () => {
    const savedNN = await syllabusService.saveStructuredSyllabus(
      null,
      {
        subject: { name: 'Neural Networks', code: '', description: 'NN Syllabus' },
        units: [
          {
            unitNumber: 1,
            title: 'Introduction to ANN',
            topics: [
              { title: 'Need of Artificial Neural Network', recommendedOrder: 1 },
              { title: 'Biological Neurons and Memory', recommendedOrder: 2 },
            ],
          },
          {
            unitNumber: 2,
            title: 'Neural Network Models',
            topics: [
              { title: 'McCulloch-Pitts Neuron', recommendedOrder: 1 },
              { title: 'Hebb Model', recommendedOrder: 2 },
            ],
          },
          {
            unitNumber: 3,
            title: 'Learning Rules',
            topics: [{ title: 'Back Propagation Network', recommendedOrder: 1 }],
          },
          {
            unitNumber: 4,
            title: 'Associative Memory Networks',
            topics: [{ title: 'Hopfield Networks', recommendedOrder: 1 }],
          },
        ],
      },
      null
    );

    // Save a second syllabus with 3 units and verify first syllabus is NOT deleted
    const saved3Unit = await syllabusService.saveStructuredSyllabus(
      null,
      {
        subject: { name: 'Compiler Design', code: 'CD301' },
        units: [
          { unitNumber: 1, title: 'Lexical Analysis', topics: [{ title: 'Finite Automata' }] },
          { unitNumber: 2, title: 'Syntax Analysis', topics: [{ title: 'LL(1) Parsing' }] },
          { unitNumber: 3, title: 'Code Generation', topics: [{ title: 'DAGs' }] },
        ],
      },
      null
    );

    const allSubjects = syllabusService.getSubjects();
    expect(allSubjects.some((s) => s.id === savedNN.id)).toBe(true);
    expect(allSubjects.some((s) => s.id === saved3Unit.id)).toBe(true);

    const topic1Id = savedNN.units[0].topics[0].id;
    const topic2Id = savedNN.units[0].topics[1].id;

    // Opening topic 1 marks it 'in_progress', NOT 'completed'
    const openRes = await syllabusService.markTopicInProgress(savedNN.id, topic1Id, null);
    let refreshedNN = openRes.subjects.find((s) => s.id === savedNN.id);
    expect(refreshedNN.units[0].topics[0].status).toBe('in_progress');
    expect(refreshedNN.units[0].topics[0].completed).toBe(false);
    expect(refreshedNN.progress).toBe(0);

    // Clicking "Mark as Completed" on topic 1 updates Unit I (1/2 = 50%) and overall (1/6 = 17%)
    const toggleRes = await syllabusService.toggleTopicCompletion(savedNN.id, topic1Id, null);
    expect(toggleRes.completed).toBe(true);

    // Re-opening an already completed topic keeps it completed
    await syllabusService.markTopicInProgress(savedNN.id, topic1Id, null);

    refreshedNN = syllabusService.getSubjects().find((s) => s.id === savedNN.id);
    expect(refreshedNN.units[0].topics[0].completed).toBe(true);
    expect(refreshedNN.units[0].completedCount).toBe(1);
    expect(refreshedNN.units[0].progress).toBe(50);
    expect(refreshedNN.completedTopics).toBe(1);
    expect(refreshedNN.progress).toBe(17);

    // Opening topic 2 sets it to in_progress without affecting topic 1
    await syllabusService.markTopicInProgress(savedNN.id, topic2Id, null);
    refreshedNN = syllabusService.getSubjects().find((s) => s.id === savedNN.id);
    expect(refreshedNN.units[0].topics[1].status).toBe('in_progress');
    expect(refreshedNN.units[0].topics[0].completed).toBe(true);

    const stats = progressService.recalculateStatsFromSubjects([refreshedNN]);
    expect(stats.topicsCompleted).toBe(1);
    expect(stats.totalTopics).toBe(6);
    expect(stats.overallProgress).toBe(17);
  });

  it('generates topic-specific quizzes across Easy/Medium/Hard difficulties and evaluates deterministically', async () => {
    const easyQuiz = await aiTeachingEngine.generateQuiz({
      topicTitle: 'Activation Functions',
      subjectName: 'Neural Networks',
      unitTitle: 'Introduction to ANN',
      difficulty: 'easy',
      strictRemote: false,
    });

    expect(Array.isArray(easyQuiz)).toBe(true);
    expect(easyQuiz.length).toBeGreaterThanOrEqual(3);
    easyQuiz.forEach((q) => {
      expect(q.options.length).toBe(4);
      expect(q.options).toContain(q.correctAnswer);
      expect(q.explanation).toBeTruthy();
    });

    const answers = {};
    easyQuiz.forEach((q) => {
      answers[q.id] = q.correctAnswer;
    });

    const evalResult = await quizEngineService.submitQuizAttempt({
      lessonId: 'lesson-local-1',
      topicId: 'topic-local-1',
      answers,
      quizQuestions: easyQuiz,
      updateTopicStatus: false,
    });

    expect(evalResult.score).toBe(easyQuiz.length);
    expect(evalResult.percentage).toBe(100);
    expect(evalResult.passed).toBe(true);
  });
});
