import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.8';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function formatIsoDuration(iso?: string): string {
  if (!iso || typeof iso !== 'string') return '';
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '';
  const h = parseInt(match[1] || '0', 10);
  const m = parseInt(match[2] || '0', 10);
  const s = parseInt(match[3] || '0', 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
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

    const { query, topicTitle, subjectName, unitTitle, lessonId } = await req.json();
    const cleanUnit = unitTitle
      ? unitTitle.replace(/^(?:UNIT|MODULE)\s+[IVXL0-9]+[:\s\-–]*/i, '').trim()
      : '';
    const searchQuery =
      query ||
      [topicTitle, subjectName, cleanUnit, 'lecture tutorial'].filter(Boolean).join(' ').trim();

    if (!searchQuery) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'Search query is required.' } }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseDb = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Check if we already cached verified videos for this lesson
    if (lessonId) {
      const { data: cachedVideos } = await supabaseDb
        .from('video_resources')
        .select('*')
        .eq('lesson_id', lessonId);

      if (cachedVideos && cachedVideos.length > 0) {
        return new Response(
          JSON.stringify({
            success: true,
            cached: true,
            data: cachedVideos.map((v) => ({
              videoId: v.video_id,
              title: v.title,
              channelTitle: v.channel_title,
              thumbnailUrl: v.thumbnail_url,
              url: v.url,
              duration: v.duration || '',
              relevanceExplanation: v.relevance_explanation || 'Curriculum relevant video resource.',
            })),
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2. Read YOUTUBE_API_KEY from Supabase secrets
    const youtubeApiKey = Deno.env.get('YOUTUBE_API_KEY')?.trim();

    if (!youtubeApiKey) {
      // Return clear configuration warning instead of fake recommendations
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'MISSING_API_KEY',
            message:
              'YouTube Data API key is not configured. Please set YOUTUBE_API_KEY in Supabase Edge Function secrets to enable video discovery.',
          },
          data: [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Call YouTube Data API v3
    const encodedQuery = encodeURIComponent(searchQuery);
    const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=6&q=${encodedQuery}&type=video&videoEmbeddable=true&relevanceLanguage=en&safeSearch=strict&key=${youtubeApiKey}`;

    const ytRes = await fetch(ytUrl);
    if (!ytRes.ok) {
      const errText = await ytRes.text();
      let friendlyMsg = `YouTube API responded with status ${ytRes.status}.`;
      if (ytRes.status === 403) {
        friendlyMsg = 'YouTube Data API quota exceeded or key invalid. Check Google Cloud Console.';
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'YOUTUBE_API_ERROR', message: friendlyMsg, details: errText },
          data: [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const ytData = await ytRes.json();
    const items = (ytData.items || []).filter((item: any) => item.id?.videoId && item.snippet?.title);

    // Fetch durations via videos?part=contentDetails
    const durationMap = new Map<string, string>();
    const ids = items.map((i: any) => i.id.videoId).join(',');
    if (ids) {
      try {
        const detailsRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(ids)}&key=${youtubeApiKey}`
        );
        if (detailsRes.ok) {
          const detailsData = await detailsRes.json();
          for (const d of detailsData.items || []) {
            durationMap.set(d.id, formatIsoDuration(d.contentDetails?.duration));
          }
        }
      } catch (_) {}
    }

    const verifiedVideos = items.slice(0, 5).map((item: any) => ({
      videoId: item.id.videoId,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle || 'Educational Channel',
      thumbnailUrl: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || '',
      url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
      duration: durationMap.get(item.id.videoId) || '',
      relevanceExplanation: `Lecture for ${topicTitle || searchQuery}${subjectName ? ` (${subjectName})` : ''}.`,
    }));

    // 4. Cache into video_resources if lessonId is provided (with fallback if duration column not yet migrated)
    if (lessonId && verifiedVideos.length > 0) {
      const baseRows = verifiedVideos.map((v: any) => ({
        lesson_id: lessonId,
        video_id: v.videoId,
        title: v.title,
        channel_title: v.channelTitle,
        thumbnail_url: v.thumbnailUrl,
        url: v.url,
        relevance_explanation: v.relevanceExplanation,
      }));
      const rowsWithDuration = verifiedVideos.map((v: any, idx: number) => ({
        ...baseRows[idx],
        duration: v.duration || null,
      }));

      const { error: cacheErr } = await supabaseDb.from('video_resources').insert(rowsWithDuration).select();
      if (cacheErr && (cacheErr.code === '42703' || cacheErr.message?.includes('duration'))) {
        await supabaseDb.from('video_resources').insert(baseRows).select();
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: verifiedVideos,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message }, data: [] }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
