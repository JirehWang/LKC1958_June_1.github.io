-- 單一資料來源：小組／團契聚會排班（已套用前一主日講道資訊）
-- 使用方式：在 Supabase SQL Editor 執行本檔一次即可建立/更新 view。
--
-- 規則（與 LKC_MinistrySchedule 總表、groupboard.html 及 LKC_ChurchBoard 完全一致）：
-- 1. 僅收錄聚會型分頁（gathering / 聚會型模板 / 小組聚會表模板 / 團契聚會表模板）。
-- 2. 明確只讀取 public.ministry_pages 的公開欄位（page_name, template_type, status），
--    不碰 page_id / prompt / custom_members，並啟用 security_invoker = true 尊重既有權限。
-- 3. 若 assignments->>'套用講道' 啟用（非空白且非 N / FALSE / 0）：
--    - 對應「前一主日」：週一～週六往前找最近主日，週日取 7 天前。
--    - Y / TRUE / 1 預設比對 ['華語', '聯合']；其他值依 '/' 拆開依序比對 calendar_types.name。
--    - 同時整合 calendar_event_values 與 calendar_events.field_values（不寫死 field_id UUID）。
--    - 查無對應講道時，topic 回退 '主日講道信息'、scripture 回退 ''。
-- 4. 若未啟用「套用講道」，保留原表主題／聚會名稱與經文。
-- 5. resolved_assignments 為合併後可直接使用的 JSONB（保留地點、時間、服事同工等所有欄位）。

BEGIN;

CREATE OR REPLACE VIEW public.v_group_meeting_schedules
WITH (security_invoker = true) AS
WITH sermon_events AS (
  SELECT
    ce.event_id,
    left(ce.date::text, 10)::date AS sermon_date,
    coalesce(ct.name, '') AS type_name,
    coalesce(ce.title, '') AS title,
    ce.created_at,
    coalesce(
      max(NULLIF(btrim(cev.value), '')) FILTER (WHERE cf.name = '講題'),
      max(NULLIF(btrim(cev.value), '')) FILTER (WHERE cf.name = '主題'),
      max(NULLIF(btrim(cev.value), '')) FILTER (WHERE cf.name = '題目'),
      max(NULLIF(btrim((ce.field_values::jsonb) ->> cf.field_id), '')) FILTER (WHERE cf.name = '講題'),
      max(NULLIF(btrim((ce.field_values::jsonb) ->> cf.field_id), '')) FILTER (WHERE cf.name = '主題'),
      max(NULLIF(btrim((ce.field_values::jsonb) ->> cf.field_id), '')) FILTER (WHERE cf.name = '題目'),
      ''
    ) AS topic,
    coalesce(
      max(NULLIF(btrim(cev.value), '')) FILTER (WHERE cf.name = '經文'),
      max(NULLIF(btrim((ce.field_values::jsonb) ->> cf.field_id), '')) FILTER (WHERE cf.name = '經文'),
      ''
    ) AS scripture,
    coalesce(
      max(NULLIF(btrim(cev.value), '')) FILTER (WHERE cf.name = '講員'),
      max(NULLIF(btrim((ce.field_values::jsonb) ->> cf.field_id), '')) FILTER (WHERE cf.name = '講員'),
      ''
    ) AS speaker
  FROM public.calendar_events ce
  JOIN public.calendar_types ct
    ON ct.type_id = ce.type_id
  LEFT JOIN public.calendar_types pt
    ON pt.type_id = ct.parent_type_id
  LEFT JOIN public.calendar_fields cf
    ON cf.type_id = ce.type_id OR cf.type_id = ct.parent_type_id
  LEFT JOIN public.calendar_event_values cev
    ON cev.event_id = ce.event_id AND cev.field_id = cf.field_id
  WHERE strpos(coalesce(pt.name, ''), '講道') > 0
    AND left(ce.date::text, 10) ~ '^\d{4}-\d{2}-\d{2}$'
  GROUP BY ce.event_id, ct.name, ce.date, ce.title, ce.created_at
),
schedule_base AS (
  SELECT
    ms.id,
    ms.page_name,
    mp.template_type,
    coalesce(mp.status, '顯示') AS page_status,
    left(ms.date::text, 10)::date AS meeting_date,
    (
      left(ms.date::text, 10)::date
      - CASE WHEN EXTRACT(DOW FROM left(ms.date::text, 10)::date)::int = 0
             THEN 7
             ELSE EXTRACT(DOW FROM left(ms.date::text, 10)::date)::int
        END
    ) AS sermon_sunday,
    coalesce(ms.assignments::jsonb, '{}'::jsonb) AS assignments,
    btrim(coalesce(ms.assignments->>'套用講道', '')) AS sermon_link,
    (
      btrim(coalesce(ms.assignments->>'套用講道', '')) <> ''
      AND upper(btrim(coalesce(ms.assignments->>'套用講道', ''))) NOT IN ('N', 'FALSE', '0')
    ) AS sermon_linked,
    ms.updated_at
  FROM public.ministry_schedules ms
  JOIN public.ministry_pages mp
    ON mp.page_name = ms.page_name
  WHERE mp.template_type IN ('gathering', '聚會型模板', '小組聚會表模板', '團契聚會表模板')
    AND left(ms.date::text, 10) ~ '^\d{4}-\d{2}-\d{2}$'
),
resolved_rows AS (
  SELECT
    sb.*,
    matched.event_id AS matched_event_id,
    matched.type_name AS matched_type_name,
    matched.speaker AS matched_speaker,
    CASE
      WHEN sb.sermon_linked THEN
        CASE
          WHEN matched.event_id IS NULL THEN '主日講道信息'
          ELSE coalesce(
            nullif(btrim(matched.topic), ''),
            nullif(btrim(regexp_replace(coalesce(matched.title, ''), '（[^）]*）|\([^)]*\)|\s*牧師.*', '', 'g')), ''),
            '主日講道信息'
          )
        END
      ELSE btrim(coalesce(nullif(btrim(coalesce(sb.assignments->>'主題', '')), ''), sb.assignments->>'聚會名稱', ''))
    END AS final_topic,
    CASE
      WHEN sb.sermon_linked THEN coalesce(btrim(matched.scripture), '')
      ELSE btrim(coalesce(sb.assignments->>'經文', ''))
    END AS final_scripture
  FROM schedule_base sb
  LEFT JOIN LATERAL (
    SELECT
      se.event_id,
      se.type_name,
      se.title,
      se.topic,
      se.scripture,
      se.speaker
    FROM unnest(
      CASE
        WHEN upper(sb.sermon_link) IN ('Y', 'TRUE', '1') THEN ARRAY['華語', '聯合']::text[]
        ELSE string_to_array(sb.sermon_link, '/')
      END
    ) WITH ORDINALITY AS t(token, ord)
    JOIN sermon_events se
      ON se.sermon_date = sb.sermon_sunday
     AND btrim(t.token) <> ''
     AND strpos(se.type_name, btrim(t.token)) > 0
    WHERE sb.sermon_linked
    ORDER BY t.ord ASC, se.created_at ASC, se.event_id ASC
    LIMIT 1
  ) AS matched ON true
)
SELECT
  id,
  page_name,
  template_type,
  page_status,
  meeting_date AS date,
  sermon_sunday,
  sermon_link,
  sermon_linked,
  (sermon_linked AND matched_event_id IS NOT NULL) AS sermon_matched,
  CASE WHEN sermon_linked THEN coalesce(matched_type_name, '') ELSE '' END AS sermon_type,
  CASE WHEN sermon_linked THEN coalesce(matched_speaker, '') ELSE '' END AS sermon_speaker,
  final_topic AS topic,
  final_scripture AS scripture,
  assignments,
  CASE
    WHEN sermon_linked THEN assignments || jsonb_build_object('主題', final_topic, '經文', final_scripture)
    ELSE assignments
  END AS resolved_assignments,
  updated_at
FROM resolved_rows;

REVOKE ALL ON public.v_group_meeting_schedules FROM PUBLIC;
GRANT SELECT ON public.v_group_meeting_schedules TO anon, authenticated, service_role;

COMMIT;

-- 執行後驗證查詢（可選）：
-- SELECT page_name, date, sermon_sunday, sermon_link, sermon_matched, topic, scripture
-- FROM public.v_group_meeting_schedules
-- WHERE date BETWEEN '2027-01-01' AND '2027-01-16'
--   AND page_name IN ('芥菜種A組', '芥菜種B組', '提摩太小組')
-- ORDER BY date, page_name;
