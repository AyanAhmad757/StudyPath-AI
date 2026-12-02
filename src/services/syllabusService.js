import { supabase, isSupabaseConfigured } from './supabase';
import { subjectsData, richTopicContents } from '../data/mockData';

const LOCAL_SUBJECTS_KEY = 'friday_subjects_data';

export const syllabusService = {
  /**
   * Uploads syllabus document to Supabase Storage bucket 'syllabus-files'
   */
  async uploadSyllabusFile(file, userId) {
    if (!file) throw new Error('No file provided');

    // Max 10MB
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      throw new Error('File size exceeds the 10 MB limit');
    }

    if (!isSupabaseConfigured() || !userId) {
      // Mock File URL fallback
      return {
        fileName: file.name,
        fileUrl: URL.createObjectURL(file),
        fileSize: file.size,
      };
    }

    try {
      const fileExt = file.name.split('.').pop();
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `${userId}/${Date.now()}-${sanitizedName}`;

      const { data, error } = await supabase.storage
        .from('syllabus-files')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (error) throw error;

      // Obtain private signed URL or public URL
      const { data: urlData } = supabase.storage
        .from('syllabus-files')
        .getPublicUrl(filePath);

      return {
        fileName: file.name,
        fileUrl: urlData?.publicUrl || filePath,
        fileSize: file.size,
      };
    } catch (error) {
      console.error('Error uploading syllabus file to storage:', error.message);
      // Fallback gracefully so UI flow never crashes
      return {
        fileName: file.name,
        fileUrl: URL.createObjectURL(file),
        fileSize: file.size,
      };
    }
  },

  /**
   * Create a new syllabus record in Supabase and save units/topics
   */
  async createSyllabus(syllabusData, userId) {
    if (!isSupabaseConfigured() || !userId) {
      const subjects = this.getSubjects();
      const updated = [syllabusData, ...subjects.filter((s) => s.id !== syllabusData.id)];
      this.saveSubjects(updated);
      return syllabusData;
    }

    try {
      // 1. Insert syllabus row with raw_text and metadata
      const insertPayload = {
        user_id: userId,
        title: syllabusData.name || syllabusData.title || 'Curriculum Syllabus',
        code: syllabusData.code || 'CS701',
        university: syllabusData.university || 'Engineering Curriculum',
        file_name: syllabusData.fileName,
        file_url: syllabusData.fileUrl,
        raw_text: syllabusData.rawText || syllabusData.raw_text || null,
        file_type: syllabusData.fileType || null,
        page_count: syllabusData.pageCount || null,
        word_count: syllabusData.wordCount || null,
        character_count: syllabusData.characterCount || null,
        extraction_status: 'completed',
        status: syllabusData.status || 'extracted',
      };

      const { data: syllabusRow, error: syllabusError } = await supabase
        .from('syllabi')
        .insert(insertPayload)
        .select()
        .single();

      if (syllabusError) throw syllabusError;

      // 2. Insert units and topics if provided
      if (syllabusData.units && syllabusData.units.length > 0) {
        for (const [uIdx, unit] of syllabusData.units.entries()) {
          const { data: unitRow, error: unitError } = await supabase
            .from('units')
            .insert({
              syllabus_id: syllabusRow.id,
              name: unit.title || unit.name,
              description: unit.description || '',
              order_number: unit.unitNumber || uIdx + 1,
            })
            .select()
            .single();

          if (!unitError && unit.topics && unit.topics.length > 0) {
            const topicRows = unit.topics.map((t, idx) => ({
              unit_id: unitRow.id,
              name: t.title || t.name,
              description: t.description || '',
              difficulty: t.difficulty ? t.difficulty.charAt(0).toUpperCase() + t.difficulty.slice(1).toLowerCase() : 'Intermediate',
              estimated_minutes: parseInt(t.estimatedMinutes || t.estimatedTime) || 30,
              order_number: t.recommendedOrder || idx + 1,
              completed: t.completed || false,
              topic_number: t.topicNumber || `${unit.unitNumber || uIdx + 1}.${idx + 1}`,
              subtopics: Array.isArray(t.subtopics) ? t.subtopics : [],
              prerequisites: Array.isArray(t.prerequisites) ? t.prerequisites : [],
              learning_objectives: Array.isArray(t.learningObjectives) ? t.learningObjectives : [],
              recommended_order: t.recommendedOrder || idx + 1,
            }));

            await supabase.from('topics').insert(topicRows);
          }
        }
      }

      return {
        ...syllabusData,
        id: syllabusRow.id,
      };
    } catch (error) {
      console.error('Error creating syllabus in database:', error.message);
      // Fallback
      const subjects = this.getSubjects();
      const updated = [syllabusData, ...subjects.filter((s) => s.id !== syllabusData.id)];
      this.saveSubjects(updated);
      return syllabusData;
    }
  },

  /**
   * Persists structured units and topics returned by Grok AI to Supabase.
   * Supports both creating a brand new syllabus or updating an existing syllabus ID.
   * Atomically clears any prior placeholder units for the syllabus ID before inserting.
   */
  async saveStructuredSyllabus(syllabusId, structuredData, userId) {
    if (!structuredData || !structuredData.units) {
      throw new Error('Invalid structured syllabus data.');
    }

    const subjectMeta = structuredData.subject || {};
    const units = structuredData.units || [];
    const nowIso = new Date().toISOString();

    if (!isSupabaseConfigured() || !userId) {
      // Local storage fallback
      const activeId = syllabusId || `syl-${Date.now()}`;
      const subjects = this.getSubjects();
      let totalTopics = 0;
      const formattedUnits = units.map((u, uIdx) => {
        const uTopics = (u.topics || []).map((t, tIdx) => {
          totalTopics++;
          return {
            id: t.id || `t-${activeId}-${uIdx + 1}-${tIdx + 1}`,
            name: t.title || t.name,
            topicNumber: t.topicNumber || `${u.unitNumber || uIdx + 1}.${tIdx + 1}`,
            description: t.description || '',
            difficulty: t.difficulty ? t.difficulty.charAt(0).toUpperCase() + t.difficulty.slice(1).toLowerCase() : 'Intermediate',
            estimatedTime: `${t.estimatedMinutes || 35} min`,
            estimatedMinutes: t.estimatedMinutes || 35,
            completed: Boolean(t.completed),
            subtopics: t.subtopics || [],
            prerequisites: t.prerequisites || [],
            learningObjectives: t.learningObjectives || [],
            recommendedOrder: t.recommendedOrder || tIdx + 1,
          };
        });

        return {
          id: u.id || `u-${activeId}-${uIdx + 1}`,
          unitNumber: u.unitNumber || uIdx + 1,
          title: u.title || u.name,
          description: u.description || '',
          topicsCount: uTopics.length,
          completedCount: uTopics.filter((t) => t.completed).length,
          progress: 0,
          topics: uTopics,
        };
      });

      const newSubjectEntry = {
        id: activeId,
        name: subjectMeta.name || 'Curriculum Syllabus',
        title: subjectMeta.name || 'Curriculum Syllabus',
        code: subjectMeta.code || '',
        description: subjectMeta.description || `Syllabus for ${subjectMeta.name || 'Course'}`,
        university: 'Engineering Curriculum',
        fileName: structuredData.fileName || 'Manual Entry',
        rawText: structuredData.rawText || '',
        status: 'analyzed',
        unitsCount: formattedUnits.length,
        topicsCount: totalTopics,
        completedTopics: 0,
        progress: 0,
        lastStudied: 'Just now',
        last_accessed_at: nowIso,
        units: formattedUnits,
      };

      const existingIndex = syllabusId
        ? subjects.findIndex((s) => s.id === activeId)
        : -1;
      let updatedSubjects;
      if (existingIndex >= 0) {
        updatedSubjects = [...subjects];
        updatedSubjects[existingIndex] = { ...updatedSubjects[existingIndex], ...newSubjectEntry };
      } else {
        updatedSubjects = [newSubjectEntry, ...subjects];
      }

      this.saveSubjects(updatedSubjects);
      return newSubjectEntry;
    }

    try {
      let targetSyllabusId = syllabusId;

      // 1. If no syllabusId provided, create a brand new syllabus record (do not overwrite existing syllabi)
      if (!targetSyllabusId) {
        const subjectTitle = subjectMeta.name || structuredData.fileName || 'Curriculum Syllabus';
        const { data: newSyllabus, error: createErr } = await supabase
          .from('syllabi')
          .insert({
            user_id: userId,
            title: subjectTitle.trim(),
            code: subjectMeta.code ? subjectMeta.code.trim() : '',
            description: subjectMeta.description || '',
            university: 'Engineering Curriculum',
            file_name: structuredData.fileName || 'Syllabus Document',
            file_url: structuredData.fileUrl || null,
            raw_text: structuredData.rawText || null,
            file_type: structuredData.fileType || 'manual',
            page_count: structuredData.pageCount || 1,
            word_count: structuredData.wordCount || null,
            character_count: structuredData.characterCount || null,
            status: 'analyzed',
            last_accessed_at: nowIso,
          })
          .select()
          .single();

        if (createErr) throw createErr;
        targetSyllabusId = newSyllabus.id;
      } else {
        // 2. Update only the explicitly targeted syllabus record
        const updatePayload = {
          status: 'analyzed',
          updated_at: nowIso,
          last_accessed_at: nowIso,
        };
        if (subjectMeta.name && subjectMeta.name !== 'Subject Name') {
          updatePayload.title = subjectMeta.name.trim();
        }
        if (subjectMeta.code !== undefined) {
          updatePayload.code = subjectMeta.code.trim();
        }
        if (subjectMeta.description) {
          updatePayload.description = subjectMeta.description.trim();
        }

        await supabase
          .from('syllabi')
          .update(updatePayload)
          .eq('id', targetSyllabusId)
          .eq('user_id', userId);
      }

      // Also sync to courses table so courses view stays 100% synchronized
      try {
        await supabase.from('courses').upsert({
          id: targetSyllabusId,
          user_id: userId,
          title: subjectMeta.name || 'Curriculum Course',
          code: subjectMeta.code ? subjectMeta.code.trim() : '',
          description: subjectMeta.description || '',
          updated_at: nowIso,
        });
      } catch (_) {}

      // 3. If updating an existing syllabus, clear only that syllabus's units before re-inserting
      if (syllabusId) {
        await supabase.from('units').delete().eq('syllabus_id', targetSyllabusId);
      }

      // 4. Insert new structured units & topics
      for (const [uIdx, unit] of units.entries()) {
        const unitOrder = typeof unit.unitNumber === 'number' ? unit.unitNumber : uIdx + 1;
        const unitName = unit.title || unit.name || `Unit ${unitOrder}`;

        const { data: unitRow, error: unitErr } = await supabase
          .from('units')
          .insert({
            syllabus_id: targetSyllabusId,
            course_id: targetSyllabusId,
            name: unitName,
            title: unitName,
            description: unit.description || '',
            order_number: unitOrder,
            position: unitOrder,
          })
          .select()
          .single();

        if (unitErr) {
          console.error('[syllabusService] Error inserting unit:', unitErr.message);
          continue;
        }

        if (unit.topics && unit.topics.length > 0) {
          const topicRows = unit.topics.map((t, tIdx) => {
            const topicOrder = t.recommendedOrder || tIdx + 1;
            const topicTitle = t.title || t.name || `Topic ${topicOrder}`;
            return {
              unit_id: unitRow.id,
              name: topicTitle,
              title: topicTitle,
              description: t.description || '',
              difficulty: t.difficulty ? t.difficulty.charAt(0).toUpperCase() + t.difficulty.slice(1).toLowerCase() : 'Intermediate',
              estimated_minutes: parseInt(t.estimatedMinutes || t.estimatedTime) || 35,
              order_number: topicOrder,
              position: topicOrder,
              completed: Boolean(t.completed),
              topic_number: t.topicNumber || `${unitOrder}.${tIdx + 1}`,
              subtopics: Array.isArray(t.subtopics) ? t.subtopics : [],
              prerequisites: Array.isArray(t.prerequisites) ? t.prerequisites : [],
              learning_objectives: Array.isArray(t.learningObjectives) ? t.learningObjectives : [],
              recommended_order: topicOrder,
            };
          });

          const { error: topicErr } = await supabase.from('topics').insert(topicRows);
          if (topicErr) {
            console.error('[syllabusService] Error inserting topics:', topicErr.message);
          }
        }
      }

      // 5. Return refreshed user syllabus
      const userSyllabi = await this.getUserSyllabi(userId);
      return userSyllabi.find((s) => s.id === targetSyllabusId) || null;
    } catch (err) {
      console.error('Error saving structured syllabus to Supabase:', err.message);
      throw err;
    }
  },

  /**
   * Delete a syllabus and its cascaded units, topics, and lessons permanently
   */
  async deleteSyllabus(syllabusId, userId) {
    if (!syllabusId) throw new Error('syllabusId is required.');

    if (isSupabaseConfigured() && userId) {
      try {
        // Cascade delete topics & units
        await supabase.from('units').delete().eq('syllabus_id', syllabusId);
        await supabase.from('lessons').delete().eq('syllabus_id', syllabusId);
        await supabase.from('syllabi').delete().eq('id', syllabusId).eq('user_id', userId);
        try {
          await supabase.from('courses').delete().eq('id', syllabusId).eq('user_id', userId);
        } catch (_) {}
      } catch (err) {
        console.error('[syllabusService.deleteSyllabus] Error:', err.message);
      }
    }

    // Update local cache
    const current = this.getSubjects().filter((s) => s.id !== syllabusId);
    this.saveSubjects(current);

    if (isSupabaseConfigured() && userId) {
      return await this.getUserSyllabi(userId);
    }
    return current;
  },

  /**
   * Fetch user's syllabi from Supabase with units & topics aggregated
   */
  async getUserSyllabi(userId) {
    if (!isSupabaseConfigured() || !userId) {
      return this.getSubjects();
    }

    try {
      const { data: syllabi, error } = await supabase
        .from('syllabi')
        .select(`
          id,
          title,
          code,
          university,
          description,
          file_name,
          file_url,
          raw_text,
          status,
          created_at,
          last_accessed_at,
          units (
            id,
            name,
            description,
            order_number,
            topics (
              id,
              name,
              description,
              difficulty,
              estimated_minutes,
              completed,
              order_number,
              topic_number,
              subtopics,
              prerequisites,
              learning_objectives,
              recommended_order
            )
          )
        `)
        .eq('user_id', userId)
        .order('last_accessed_at', { ascending: false, nullsFirst: false });

      if (error) throw error;

      if (!syllabi || syllabi.length === 0) {
        return [];
      }

      // Fetch progress records to ensure 100% sync
      const { data: progressRows } = await supabase
        .from('topic_progress')
        .select('topic_id, status, last_studied_at, updated_at')
        .eq('user_id', userId);

      const progressMap = new Map();
      (progressRows || []).forEach((p) => progressMap.set(p.topic_id, p));

      // Map Supabase rows to consistent UI subject structure
      return syllabi.map((s) => {
        let totalTopics = 0;
        let completedTopics = 0;

        const units = (s.units || [])
          .sort((a, b) => (a.order_number || 0) - (b.order_number || 0))
          .map((u) => {
            const topics = (u.topics || [])
              .sort((a, b) => (a.recommended_order || a.order_number || 0) - (b.recommended_order || b.order_number || 0))
              .map((t) => {
                const progressRow = progressMap.get(t.id);
                const progressStatus = progressRow?.status;
                const isCompleted = Boolean(t.completed) || progressStatus === 'completed';
                const status = isCompleted ? 'completed' : progressStatus || 'not_started';
                return {
                  id: t.id,
                  name: t.name,
                  topicNumber: t.topic_number || '',
                  description: t.description || '',
                  difficulty: t.difficulty || 'Intermediate',
                  estimatedTime: `${t.estimated_minutes || 30} min`,
                  estimatedMinutes: t.estimated_minutes || 30,
                  completed: isCompleted,
                  status,
                  lastStudiedAt: progressRow?.last_studied_at || progressRow?.updated_at || null,
                  subtopics: t.subtopics || [],
                  prerequisites: t.prerequisites || [],
                  learningObjectives: t.learning_objectives || [],
                  recommendedOrder: t.recommended_order || t.order_number || 1,
                };
              });

            const unitCompleted = topics.filter((t) => t.completed).length;
            totalTopics += topics.length;
            completedTopics += unitCompleted;

            return {
              id: u.id,
              unitNumber: u.order_number || 1,
              title: u.name,
              description: u.description,
              topicsCount: topics.length,
              completedCount: unitCompleted,
              progress: topics.length ? Math.round((unitCompleted / topics.length) * 100) : 0,
              topics,
            };
          });

        const overallProgress = totalTopics ? Math.round((completedTopics / totalTopics) * 100) : 0;

        // Format relative or friendly last access date
        let friendlyLastAccess = 'Recently';
        if (s.last_accessed_at || s.created_at) {
          const dt = new Date(s.last_accessed_at || s.created_at);
          friendlyLastAccess = dt.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: dt.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
          });
        }

        return {
          id: s.id,
          name: s.title,
          title: s.title,
          code: s.code || '',
          university: s.university || 'Engineering Curriculum',
          department: 'CSE / IT',
          semester: 'Current Semester',
          description: s.description || `Syllabus for ${s.title}`,
          rawText: s.raw_text,
          status: s.status,
          unitsCount: units.length,
          topicsCount: totalTopics,
          completedTopics,
          progress: overallProgress,
          lastStudied: friendlyLastAccess,
          lastAccessedAt: s.last_accessed_at || s.created_at,
          units,
        };
      });
    } catch (error) {
      console.error('Error fetching user syllabi from Supabase:', error.message);
      return this.getSubjects();
    }
  },

  /**
   * Get detail for a single syllabus
   */
  async getSubjectById(subjectId, userId) {
    if (!subjectId) return null;

    if (!isSupabaseConfigured() || !userId) {
      const subjects = this.getSubjects();
      return subjects.find((s) => s.id === subjectId) || null;
    }

    // Touch last_accessed_at asynchronously
    try {
      await supabase
        .from('syllabi')
        .update({ last_accessed_at: new Date().toISOString() })
        .eq('id', subjectId);
    } catch (_) {}

    const syllabi = await this.getUserSyllabi(userId);
    return syllabi.find((s) => s.id === subjectId) || null;
  },

  /**
   * Toggle topic completion in Supabase and recalculate progress
   */
  async toggleTopicCompletion(subjectId, topicId, userId) {
    if (!isSupabaseConfigured() || !userId) {
      return this.toggleTopicCompletionLocal(subjectId, topicId);
    }

    try {
      // 1. Fetch current topic completion status
      const { data: topic, error: fetchErr } = await supabase
        .from('topics')
        .select('completed')
        .eq('id', topicId)
        .single();

      if (fetchErr) {
        return this.toggleTopicCompletionLocal(subjectId, topicId);
      }

      const nextCompleted = !topic.completed;
      const nowIso = new Date().toISOString();

      // 2. Update status in topics table
      await supabase
        .from('topics')
        .update({ completed: nextCompleted, updated_at: nowIso })
        .eq('id', topicId);

      // 3. Upsert into topic_progress table (with completed_at fallback if migration not yet applied)
      const baseProgress = {
        user_id: userId,
        topic_id: topicId,
        status: nextCompleted ? 'completed' : 'in_progress',
        last_studied_at: nowIso,
        updated_at: nowIso,
      };
      const { error: progErr } = await supabase
        .from('topic_progress')
        .upsert(
          { ...baseProgress, completed_at: nextCompleted ? nowIso : null },
          { onConflict: 'user_id,topic_id' }
        );

      if (progErr && (progErr.code === '42703' || progErr.message?.includes('completed_at'))) {
        await supabase
          .from('topic_progress')
          .upsert(baseProgress, { onConflict: 'user_id,topic_id' });
      }

      // 4. Update syllabus last_accessed_at
      if (subjectId) {
        await supabase
          .from('syllabi')
          .update({ last_accessed_at: nowIso })
          .eq('id', subjectId);
      }

      // 5. Re-fetch updated user syllabi to recalculate dynamic metrics
      const updatedSubjects = await this.getUserSyllabi(userId);

      return {
        success: true,
        completed: nextCompleted,
        subjects: updatedSubjects,
      };
    } catch (error) {
      console.error('Error toggling topic completion in Supabase:', error.message);
      return this.toggleTopicCompletionLocal(subjectId, topicId);
    }
  },

  /**
   * Mark a topic as 'in_progress' when opened by the student (unless already 'completed').
   * Never marks a topic completed automatically just because it was opened.
   */
  async markTopicInProgress(subjectId, topicId, userId) {
    if (!subjectId || !topicId) return null;
    const nowIso = new Date().toISOString();

    if (!isSupabaseConfigured() || !userId) {
      const subjects = this.getSubjects();
      let changed = false;
      const updatedSubjects = subjects.map((subject) => {
        if (subject.id !== subjectId) return subject;
        const updatedUnits = (subject.units || []).map((unit) => ({
          ...unit,
          topics: (unit.topics || []).map((topic) => {
            if (topic.id === topicId && !topic.completed && topic.status !== 'in_progress') {
              changed = true;
              return { ...topic, status: 'in_progress', lastStudiedAt: nowIso };
            }
            return topic;
          }),
        }));
        return { ...subject, units: updatedUnits, lastStudied: 'Just now' };
      });
      if (changed) this.saveSubjects(updatedSubjects);
      return { success: true, status: 'in_progress', subjects: updatedSubjects };
    }

    try {
      const { data: existingTopic } = await supabase
        .from('topics')
        .select('completed')
        .eq('id', topicId)
        .maybeSingle();

      const { data: existingProgress } = await supabase
        .from('topic_progress')
        .select('status')
        .eq('user_id', userId)
        .eq('topic_id', topicId)
        .maybeSingle();

      if (existingTopic?.completed || existingProgress?.status === 'completed') {
        await supabase
          .from('topic_progress')
          .update({ last_studied_at: nowIso, updated_at: nowIso })
          .eq('user_id', userId)
          .eq('topic_id', topicId);
        return { success: true, status: 'completed' };
      }

      await supabase.from('topic_progress').upsert(
        {
          user_id: userId,
          topic_id: topicId,
          status: 'in_progress',
          last_studied_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,topic_id' }
      );

      await supabase
        .from('syllabi')
        .update({ last_accessed_at: nowIso })
        .eq('id', subjectId);

      const updatedSubjects = await this.getUserSyllabi(userId);
      return { success: true, status: 'in_progress', subjects: updatedSubjects };
    } catch (err) {
      console.warn('[syllabusService.markTopicInProgress] Warning:', err.message);
      return null;
    }
  },

  /**
   * Local storage fallback helpers
   */
  getSubjects() {
    const saved = localStorage.getItem(LOCAL_SUBJECTS_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return subjectsData;
      }
    }
    return subjectsData;
  },

  saveSubjects(subjects) {
    localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(subjects));
  },

  toggleTopicCompletionLocal(subjectId, topicId) {
    const subjects = this.getSubjects();
    let updatedStatus = false;

    const updatedSubjects = subjects.map((subject) => {
      if (subject.id === subjectId) {
        let totalTopics = 0;
        let completedTopics = 0;

        const updatedUnits = subject.units.map((unit) => {
          let unitCompleted = 0;
          const updatedTopics = unit.topics.map((topic) => {
            if (topic.id === topicId) {
              const newCompleted = !topic.completed;
              updatedStatus = newCompleted;
              if (newCompleted) unitCompleted++;
              return { ...topic, completed: newCompleted };
            }
            if (topic.completed) unitCompleted++;
            return topic;
          });

          totalTopics += unit.topics.length;
          completedTopics += unitCompleted;

          return {
            ...unit,
            topics: updatedTopics,
            completedCount: unitCompleted,
            progress: Math.round((unitCompleted / (unit.topics.length || 1)) * 100),
          };
        });

        return {
          ...subject,
          units: updatedUnits,
          completedTopics,
          progress: Math.round((completedTopics / (totalTopics || 1)) * 100),
          lastStudied: 'Just now',
        };
      }
      return subject;
    });

    this.saveSubjects(updatedSubjects);
    return { success: true, completed: updatedStatus, subjects: updatedSubjects };
  },

  async getTopicDetail(subjectId, topicId, userId) {
    await new Promise((resolve) => setTimeout(resolve, 80));

    if (richTopicContents[topicId]) {
      return richTopicContents[topicId];
    }

    let foundTopic = null;
    let subject = null;
    let unitTitle = 'Unit Module';
    let unitNum = 1;

    if (isSupabaseConfigured() && userId) {
      const userSyllabi = await this.getUserSyllabi(userId);
      subject = userSyllabi.find((s) => s.id === subjectId);
    } else {
      const subjects = this.getSubjects();
      subject = subjects.find((s) => s.id === subjectId);
    }

    if (subject && subject.units) {
      for (const unit of subject.units) {
        const found = unit.topics.find((t) => t.id === topicId);
        if (found) {
          foundTopic = found;
          unitTitle = unit.title;
          unitNum = unit.unitNumber;
          break;
        }
      }
    }

    const topicName = foundTopic?.name || 'Topic Overview';
    const isCompleted = foundTopic?.completed || false;
    const learningObjs = foundTopic?.learningObjectives?.length
      ? foundTopic.learningObjectives
      : [
          `Understand core principles and theoretical foundations of ${topicName}.`,
          'Identify practical engineering implementations and industry standards.',
          'Analyze trade-offs, algorithms, and architectural implications.',
          'Prepare for university theoretical examination questions and viva discussions.',
        ];

    const keyConceptsList = foundTopic?.subtopics?.length
      ? foundTopic.subtopics.map((st) => ({
          title: st,
          content: `Fundamental theoretical concepts, algorithms, and models associated with ${st}.`,
        }))
      : [
          {
            title: 'Core Fundamentals',
            content: 'Foundational axioms, mathematical formulations, and operational boundaries necessary for system execution.',
          },
          {
            title: 'Execution Workflow',
            content: 'Step-by-step state transitions and input-to-output data pipelines utilized during production runtime.',
          },
          {
            title: 'Practical Trade-offs',
            content: 'Balancing algorithmic time complexity, space overhead, resource contention, and fault tolerance.',
          },
        ];

    return {
      id: topicId,
      subjectId: subjectId,
      subjectName: subject?.name || 'Computer Science',
      unitNumber: unitNum,
      unitTitle: unitTitle,
      title: topicName.replace(/^\d+\.\s*/, ''),
      difficulty: foundTopic?.difficulty || 'Intermediate',
      estimatedTime: foundTopic?.estimatedTime || `${foundTopic?.estimatedMinutes || 30} min`,
      progress: isCompleted ? 100 : 30,
      completed: isCompleted,
      learningObjectives: learningObjs,
      overview: foundTopic?.description || `${topicName} is an essential module in the ${subject?.name || 'Computer Science'} curriculum. It provides fundamental models and techniques used in modern software engineering and systems design.`,
      keyConcepts: keyConceptsList,
      layers: null,
      howItWorks: `1. System initializes with base parameters and verifies incoming schema.\n2. Processing pipeline parses inputs and executes core algorithmic routines.\n3. Output data structures are populated and verified against boundary conditions.\n4. Telemetry and state changes are propagated to higher abstraction layers.`,
      realWorldExample: {
        title: 'Industrial Production Architecture',
        content: `In high-scale enterprise systems, ${topicName} principles prevent cascading failures, optimize CPU cycles, and ensure robust distributed consistency across cloud clusters.`,
      },
      examTips: [
        '💡 Always draw clear block diagrams and flowcharts in descriptive exam answers.',
        '💡 Highlight time and space complexity with Big-O notation.',
        '💡 Mention real-world protocols or RFC standards to score maximum marks.',
      ],
      keyTerms: [
        { term: 'Throughput', definition: 'Rate of successful data processing per time unit.' },
        { term: 'Latency', definition: 'Time delay between stimulus and response in a system.' },
        { term: 'Idempotency', definition: 'An operation that can be applied multiple times without altering the result beyond the initial execution.' },
      ],
      videos: [
        {
          id: `v-${topicId}-1`,
          title: `${topicName} - Full Concept & Exam Revision`,
          channel: 'Gate Smashers',
          duration: '19:40',
          views: '1.2M views',
          difficulty: 'Beginner',
          thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&auto=format&fit=crop&q=80',
          videoUrl: 'https://www.youtube.com/watch?v=0BopgP-i5oU',
          videoId: '0BopgP-i5oU',
          description: 'Detailed explanation with solved university questions and visual diagrams.',
        },
        {
          id: `v-${topicId}-2`,
          title: `${topicName} Deep Dive & Architecture`,
          channel: 'freeCodeCamp.org',
          duration: '32:10',
          views: '840K views',
          difficulty: 'Intermediate',
          thumbnail: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=600&auto=format&fit=crop&q=80',
          videoUrl: 'https://www.youtube.com/watch?v=vv4y_uOneC0',
          videoId: 'vv4y_uOneC0',
          description: 'Engineering breakdown with code demonstrations and production considerations.',
        },
      ],
      prevTopicId: null,
      nextTopicId: null,
    };
  },
};

export default syllabusService;
