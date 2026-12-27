-- ============================================================================
-- Katateeb Multi-Tenant Cloud Schema (Supabase PostgreSQL)
-- نظام عزل كامل لكل مجمع تحفيظ (Multi-Tenant Isolation) مع تفعيل RLS الإجباري
-- الصق هذا الملف مرة واحدة فقط في: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- تفعيل امتداد التشفير القياسي في Supabase
create extension if not exists pgcrypto with schema extensions;

-- 1. جدول المجمعات (كل عميل / مشرف مجمع له سجل مستقل برمز فريد ومفتاح أمان سري)
create table if not exists public.ktb_centers (
  center_code text primary key,
  sync_secret_hash text not null,
  center_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. جدول المشرفين الفرعيين
create table if not exists public.ktb_supervisors (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  phone text default '',
  pin text not null,
  circle_ids jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 3. جدول الحلقات
create table if not exists public.ktb_circles (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  period text default 'العصر',
  location text default '',
  target_capacity integer default 20,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 4. جدول المعلمين
create table if not exists public.ktb_teachers (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  phone text default '',
  pin text not null,
  circle_ids jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 5. جدول الطلاب
create table if not exists public.ktb_students (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  name text not null,
  national_id text default '',
  guardian_phone text default '',
  circle_id text default '',
  notes text default '',
  join_date text default '',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 6. جدول المتابعة اليومية (الحضور وتقييم الحفظ والمراجعة)
create table if not exists public.ktb_daily_logs (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  student_id text not null,
  circle_id text default '',
  log_date text not null,
  status text default 'present',
  hifz_surah text default '',
  hifz_grade text default '',
  review_text text default '',
  review_grade text default '',
  notes text default '',
  recorded_by text default '',
  updated_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- 7. جدول النقاط التحفيزية
create table if not exists public.ktb_point_logs (
  center_code text not null references public.ktb_centers(center_code) on delete cascade,
  id text not null,
  student_id text not null,
  circle_id text default '',
  log_date text not null,
  criteria_id text default '',
  criteria_name text default '',
  points integer not null default 0,
  note text default '',
  recorded_by text default '',
  created_at timestamptz not null default now(),
  primary key (center_code, id)
);

-- ============================================================================
-- الفهارس المركبة لتحقيق أقصى سرعة استعلام مع آلاف الطلاب
-- ============================================================================
create index if not exists idx_ktb_teachers_pin on public.ktb_teachers (center_code, pin);
create index if not exists idx_ktb_supervisors_pin on public.ktb_supervisors (center_code, pin);
create index if not exists idx_ktb_students_circle on public.ktb_students (center_code, circle_id);
create index if not exists idx_ktb_daily_center_updated on public.ktb_daily_logs (center_code, updated_at desc);
create index if not exists idx_ktb_daily_center_circle_date on public.ktb_daily_logs (center_code, circle_id, log_date);
create index if not exists idx_ktb_points_center_created on public.ktb_point_logs (center_code, created_at desc);
create index if not exists idx_ktb_points_center_circle on public.ktb_point_logs (center_code, circle_id);

-- ============================================================================
-- تفعيل وإجبار Row Level Security (RLS) لمنع أي وصول مباشر غير مصرح به
-- لا توجد سياسات مفتوحة لـ anon؛ جميع العمليات تمر فقط عبر دوال RPC الآمنة
-- ============================================================================
alter table public.ktb_centers enable row level security;
alter table public.ktb_centers force row level security;
alter table public.ktb_supervisors enable row level security;
alter table public.ktb_supervisors force row level security;
alter table public.ktb_circles enable row level security;
alter table public.ktb_circles force row level security;
alter table public.ktb_teachers enable row level security;
alter table public.ktb_teachers force row level security;
alter table public.ktb_students enable row level security;
alter table public.ktb_students force row level security;
alter table public.ktb_daily_logs enable row level security;
alter table public.ktb_daily_logs force row level security;
alter table public.ktb_point_logs enable row level security;
alter table public.ktb_point_logs force row level security;

-- ============================================================================
-- دالة 1: مزامنة المشرف العام (ثنائية الاتجاه + تسجيل تلقائي للمجمع الجديد)
-- ============================================================================
create or replace function public.ktb_supervisor_sync(
  p_center_code text,
  p_sync_secret text,
  p_center_meta jsonb,
  p_supervisors jsonb,
  p_circles jsonb,
  p_teachers jsonb,
  p_students jsonb,
  p_daily_logs jsonb,
  p_point_logs jsonb,
  p_since timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_secret_hash text := encode(digest(coalesce(p_sync_secret, ''), 'sha256'), 'hex');
  v_existing_hash text;
  v_existing_meta jsonb;
  v_now timestamptz := now();
  v_cleared_all timestamptz;
  v_cleared_daily timestamptz;
  v_cleared_teacher timestamptz;
  v_cleared_points timestamptz;
  v_daily_out jsonb;
  v_points_out jsonb;
begin
  if v_code = '' or length(coalesce(p_sync_secret, '')) < 4 then
    return jsonb_build_object('ok', false, 'error', 'رمز المجمع أو مفتاح الأمان غير صالح');
  end if;

  select sync_secret_hash, center_meta into v_existing_hash, v_existing_meta from public.ktb_centers where center_code = v_code;

  if v_existing_hash is null then
    insert into public.ktb_centers (center_code, sync_secret_hash, center_meta, updated_at)
    values (v_code, v_secret_hash, coalesce(p_center_meta, '{}'::jsonb), v_now);
  elsif v_existing_hash <> v_secret_hash
    and not (
      coalesce(v_existing_meta->>'pin', '') <> ''
      and (
        coalesce(p_center_meta->>'pin', '') = coalesce(v_existing_meta->>'pin', '')
        or p_sync_secret = ('PIN:' || coalesce(v_existing_meta->>'pin', ''))
      )
    ) then
    return jsonb_build_object('ok', false, 'error', 'مفتاح أمان المجمع أو الرقم السري غير مطابق — الوصول مرفوض');
  else
    update public.ktb_centers
    set center_meta = coalesce(p_center_meta, center_meta), updated_at = v_now
    where center_code = v_code;
  end if;

  -- تفريغ سجلات السحابة فعلياً عند تنفيذ مسح البيانات (مع عدم المساس بالأرشيف المحلي على الكمبيوتر)
  begin
    v_cleared_all := nullif(trim(coalesce(p_center_meta->'clearedAt'->>'all', '')), '')::timestamptz;
  exception when others then v_cleared_all := null; end;
  begin
    v_cleared_daily := nullif(trim(coalesce(p_center_meta->'clearedAt'->>'dailyLogs', '')), '')::timestamptz;
  exception when others then v_cleared_daily := null; end;
  begin
    v_cleared_teacher := nullif(trim(coalesce(p_center_meta->'clearedAt'->>'teacherLogs', '')), '')::timestamptz;
  exception when others then v_cleared_teacher := null; end;
  begin
    v_cleared_points := nullif(trim(coalesce(p_center_meta->'clearedAt'->>'pointLogs', '')), '')::timestamptz;
  exception when others then v_cleared_points := null; end;

  if v_cleared_all is not null then
    delete from public.ktb_daily_logs where center_code = v_code and updated_at <= v_cleared_all;
    delete from public.ktb_point_logs where center_code = v_code and created_at <= v_cleared_all;
  end if;
  if v_cleared_daily is not null then
    delete from public.ktb_daily_logs
    where center_code = v_code
      and id not like 'TATT_%'
      and coalesce(hifz_surah, '') not like 'TCH_ATT:%'
      and updated_at <= v_cleared_daily;
  end if;
  if v_cleared_teacher is not null then
    delete from public.ktb_daily_logs
    where center_code = v_code
      and (id like 'TATT_%' or coalesce(hifz_surah, '') like 'TCH_ATT:%')
      and updated_at <= v_cleared_teacher;
  end if;
  if v_cleared_points is not null then
    delete from public.ktb_point_logs where center_code = v_code and created_at <= v_cleared_points;
  end if;

  -- تحديث المشرفين الفرعيين
  delete from public.ktb_supervisors where center_code = v_code;
  insert into public.ktb_supervisors (center_code, id, name, phone, pin, circle_ids, active, updated_at)
  select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'phone',''), coalesce(x->>'pin',''),
         coalesce(x->'circleIds','[]'::jsonb), coalesce((x->>'active')::boolean, true), v_now
  from jsonb_array_elements(coalesce(p_supervisors, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> '';

  -- تحديث الحلقات
  delete from public.ktb_circles where center_code = v_code;
  insert into public.ktb_circles (center_code, id, name, period, location, target_capacity, active, updated_at)
  select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'period','العصر'), coalesce(x->>'location',''),
         coalesce((x->>'targetCapacity')::int, 20), coalesce((x->>'active')::boolean, true), v_now
  from jsonb_array_elements(coalesce(p_circles, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> '';

  -- تحديث المعلمين
  delete from public.ktb_teachers where center_code = v_code;
  insert into public.ktb_teachers (center_code, id, name, phone, pin, circle_ids, active, updated_at)
  select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'phone',''), coalesce(x->>'pin',''),
         coalesce(x->'circleIds','[]'::jsonb), coalesce((x->>'active')::boolean, true), v_now
  from jsonb_array_elements(coalesce(p_teachers, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> '';

  -- تحديث الطلاب
  delete from public.ktb_students where center_code = v_code;
  insert into public.ktb_students (center_code, id, name, national_id, guardian_phone, circle_id, notes, join_date, active, updated_at)
  select v_code, x->>'id', coalesce(x->>'name',''), coalesce(x->>'nationalId',''), coalesce(x->>'guardianPhone',''),
         coalesce(x->>'circleId',''), coalesce(x->>'notes',''), coalesce(x->>'joinDate',''),
         coalesce((x->>'active')::boolean, true), v_now
  from jsonb_array_elements(coalesce(p_students, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> '';

  -- دمج سجلات الحضور والحفظ (الأحدث يفوز Last-Write-Wins)
  insert into public.ktb_daily_logs (center_code, id, student_id, circle_id, log_date, status, hifz_surah, hifz_grade, review_text, review_grade, notes, recorded_by, updated_at)
  select v_code, x->>'id', coalesce(x->>'studentId',''), coalesce(x->>'circleId',''), coalesce(x->>'date',''),
         coalesce(x->>'status','present'), coalesce(x->>'hifzSurah',''), coalesce(x->>'hifzGrade',''),
         coalesce(x->>'reviewText',''), coalesce(x->>'reviewGrade',''), coalesce(x->>'notes',''),
         coalesce(x->>'recordedBy',''), coalesce((x->>'updatedAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_daily_logs, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> ''
  on conflict (center_code, id) do update set
    status = excluded.status,
    hifz_surah = excluded.hifz_surah,
    hifz_grade = excluded.hifz_grade,
    review_text = excluded.review_text,
    review_grade = excluded.review_grade,
    notes = excluded.notes,
    recorded_by = excluded.recorded_by,
    updated_at = excluded.updated_at
  where excluded.updated_at >= public.ktb_daily_logs.updated_at;

  -- دمج سجلات النقاط
  insert into public.ktb_point_logs (center_code, id, student_id, circle_id, log_date, criteria_id, criteria_name, points, note, recorded_by, created_at)
  select v_code, x->>'id', coalesce(x->>'studentId',''), coalesce(x->>'circleId',''), coalesce(x->>'date',''),
         coalesce(x->>'criteriaId',''), coalesce(x->>'criteriaName',''), coalesce((x->>'points')::int, 0),
         coalesce(x->>'note',''), coalesce(x->>'recordedBy',''), coalesce((x->>'createdAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_point_logs, '[]'::jsonb)) as x
  where coalesce(x->>'id','') <> ''
  on conflict (center_code, id) do nothing;

  -- سحب التعديلات الجديدة من المعلمين (Delta Sync)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
    'status', status, 'hifzSurah', hifz_surah, 'hifzGrade', hifz_grade,
    'reviewText', review_text, 'reviewGrade', review_grade, 'notes', notes,
    'recordedBy', recorded_by, 'updatedAt', updated_at
  )), '[]'::jsonb) into v_daily_out
  from public.ktb_daily_logs
  where center_code = v_code and (p_since is null or updated_at >= p_since);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
    'criteriaId', criteria_id, 'criteriaName', criteria_name, 'points', points,
    'note', note, 'recordedBy', recorded_by, 'createdAt', created_at
  )), '[]'::jsonb) into v_points_out
  from public.ktb_point_logs
  where center_code = v_code and (p_since is null or created_at >= p_since);

  return jsonb_build_object(
    'ok', true,
    'serverTime', v_now,
    'dailyLogs', v_daily_out,
    'pointLogs', v_points_out
  );
end;
$$;

-- ============================================================================
-- دالة 2: دخول المعلم أو المشرف أو ولي الأمر من الجوال (يعيد فقط البيانات المصرح بها)
-- ============================================================================
create or replace function public.ktb_mobile_login(
  p_center_code text,
  p_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_center record;
  v_teacher record;
  v_sup record;
  v_role text;
  v_user_name text;
  v_allowed_circles text[];
  v_parent_key text := '';
  v_allowed_students text[];
begin
  select * into v_center from public.ktb_centers where center_code = v_code;
  if v_center is null then
    return jsonb_build_object('ok', false, 'error', 'رمز المجمع غير موجود في السحابة');
  end if;

  -- فحص دخول المشرف العام
  if v_pin = coalesce(v_center.center_meta->>'pin', '') then
    v_role := 'admin';
    v_user_name := coalesce(v_center.center_meta->>'generalSupervisor', 'المشرف العام');
    select array_agg(id) into v_allowed_circles from public.ktb_circles where center_code = v_code;
  else
    -- فحص دخول مشرف فرعي أو ولي أمر
    select * into v_sup from public.ktb_supervisors where center_code = v_code and pin = v_pin limit 1;
    if v_sup is not null then
      if v_sup.id like 'par_%' or v_sup.name like 'PARENT_PORTAL|%' then
        v_role := 'parent';
        v_parent_key := case
          when v_sup.name like 'PARENT_PORTAL|%' then split_part(v_sup.name, '|', 2)
          else substring(v_sup.id from 5)
        end;
        v_user_name := 'ولي الأمر';
        select array_agg(s.id) into v_allowed_students
        from public.ktb_students s
        where s.center_code = v_code
          and right(regexp_replace(translate(coalesce(s.guardian_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g'), 9) = v_parent_key;
        v_allowed_students := coalesce(v_allowed_students, array[]::text[]);
        select array_agg(distinct s.circle_id) into v_allowed_circles
        from public.ktb_students s
        where s.center_code = v_code and s.id = any(v_allowed_students) and coalesce(s.circle_id, '') <> '';
        v_allowed_circles := coalesce(v_allowed_circles, array[]::text[]);

        return jsonb_build_object(
          'ok', true,
          'role', 'parent',
          'parentPhoneKey', v_parent_key,
          'userName', v_user_name,
          'serverTime', now(),
          'centerMeta', (v_center.center_meta - 'pin' - 'teachersMeta' - 'teacherLogs' - 'parentsMeta' - 'linkedDevices' - 'revokedDevices' - 'secondaryRevokeBefore'),
          'circles', coalesce((
            select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'period', period))
            from public.ktb_circles
            where center_code = v_code and id = any(v_allowed_circles)
          ), '[]'::jsonb),
          'students', coalesce((
            select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'guardianPhone', guardian_phone, 'circleId', circle_id, 'notes', notes))
            from public.ktb_students
            where center_code = v_code and id = any(v_allowed_students)
          ), '[]'::jsonb),
          'dailyLogs', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
              'status', status, 'hifzSurah', hifz_surah, 'hifzGrade', hifz_grade,
              'reviewText', review_text, 'reviewGrade', review_grade, 'notes', notes, 'recordedBy', recorded_by, 'updatedAt', updated_at
            ))
            from public.ktb_daily_logs
            where center_code = v_code and student_id = any(v_allowed_students)
              and id not like 'TATT_%' and coalesce(hifz_surah, '') not like 'TCH_ATT:%'
          ), '[]'::jsonb),
          'pointLogs', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
              'criteriaId', criteria_id, 'criteriaName', criteria_name, 'points', points,
              'note', note, 'recordedBy', recorded_by, 'createdAt', created_at
            ))
            from public.ktb_point_logs
            where center_code = v_code and student_id = any(v_allowed_students)
          ), '[]'::jsonb)
        );
      end if;

      v_role := 'supervisor';
      v_user_name := 'المشرف: ' || v_sup.name;
      if jsonb_array_length(coalesce(v_sup.circle_ids, '[]'::jsonb)) = 0 then
        select array_agg(id) into v_allowed_circles from public.ktb_circles where center_code = v_code;
      else
        select array_agg(val) into v_allowed_circles from jsonb_array_elements_text(v_sup.circle_ids) as val;
      end if;
    else
      -- فحص دخول معلم حلقة
      select * into v_teacher from public.ktb_teachers where center_code = v_code and pin = v_pin limit 1;
      if v_teacher is null then
        return jsonb_build_object('ok', false, 'error', 'الرقم السري غير صحيح');
      end if;
      v_role := 'teacher';
      v_user_name := 'المعلم: ' || v_teacher.name;
      select array_agg(val) into v_allowed_circles from jsonb_array_elements_text(coalesce(v_teacher.circle_ids, '[]'::jsonb)) as val;
    end if;
  end if;

  v_allowed_circles := coalesce(v_allowed_circles, array[]::text[]);

  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'userName', v_user_name,
    'serverTime', now(),
    'centerMeta', case
      when v_role = 'teacher' then (v_center.center_meta - 'pin' - 'teachersMeta' - 'teacherLogs' - 'parentsMeta' - 'linkedDevices' - 'revokedDevices' - 'secondaryRevokeBefore')
      when v_role = 'supervisor' then (v_center.center_meta - 'pin' - 'parentsMeta' - 'linkedDevices' - 'revokedDevices' - 'secondaryRevokeBefore')
      else (v_center.center_meta - 'pin' - 'parentsMeta')
    end,
    'circles', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'period', period))
      from public.ktb_circles
      where center_code = v_code and id = any(v_allowed_circles)
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'guardianPhone', guardian_phone, 'circleId', circle_id, 'notes', notes))
      from public.ktb_students
      where center_code = v_code and circle_id = any(v_allowed_circles)
    ), '[]'::jsonb),
    'dailyLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
        'status', status, 'hifzSurah', hifz_surah, 'hifzGrade', hifz_grade,
        'reviewText', review_text, 'notes', notes, 'recordedBy', recorded_by, 'updatedAt', updated_at
      ))
      from public.ktb_daily_logs
      where center_code = v_code and circle_id = any(v_allowed_circles)
    ), '[]'::jsonb),
    'pointLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
        'criteriaId', criteria_id, 'criteriaName', criteria_name, 'points', points,
        'note', note, 'recordedBy', recorded_by, 'createdAt', created_at
      ))
      from public.ktb_point_logs
      where center_code = v_code and circle_id = any(v_allowed_circles)
    ), '[]'::jsonb)
  );
end;
$$;

-- ============================================================================
-- دالة 3: مزامنة الجوال (رفع تعديلات المعلم الأوفلاين + سحب آخر التحديثات لحلقته فقط)
-- ============================================================================
create or replace function public.ktb_mobile_sync(
  p_center_code text,
  p_pin text,
  p_daily_logs jsonb,
  p_point_logs jsonb,
  p_since timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_login jsonb;
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_allowed_circles text[];
  v_now timestamptz := now();
begin
  v_login := public.ktb_mobile_login(p_center_code, p_pin);
  if coalesce((v_login->>'ok')::boolean, false) = false then
    return v_login;
  end if;

  -- حساب ولي الأمر للاطلاع فقط — لا يُسمح بأي كتابة أو تعديل
  if coalesce(v_login->>'role', '') = 'parent' then
    return v_login;
  end if;

  select array_agg(c->>'id') into v_allowed_circles
  from jsonb_array_elements(coalesce(v_login->'circles', '[]'::jsonb)) as c;
  v_allowed_circles := coalesce(v_allowed_circles, array[]::text[]);

  -- إدراج سجلات الحضور والحفظ للطلاب ضمن الحلقات المصرح بها للمعلم فقط
  insert into public.ktb_daily_logs (center_code, id, student_id, circle_id, log_date, status, hifz_surah, hifz_grade, review_text, review_grade, notes, recorded_by, updated_at)
  select v_code, x->>'id', x->>'studentId', s.circle_id, coalesce(x->>'date',''),
         coalesce(x->>'status','present'), coalesce(x->>'hifzSurah',''), coalesce(x->>'hifzGrade',''),
         coalesce(x->>'reviewText',''), coalesce(x->>'reviewGrade',''), coalesce(x->>'notes',''),
         coalesce(x->>'recordedBy',''), coalesce((x->>'updatedAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_daily_logs, '[]'::jsonb)) as x
  join public.ktb_students s on s.center_code = v_code and s.id = (x->>'studentId')
  where s.circle_id = any(v_allowed_circles) and coalesce(x->>'id','') <> ''
  on conflict (center_code, id) do update set
    status = excluded.status,
    hifz_surah = excluded.hifz_surah,
    hifz_grade = excluded.hifz_grade,
    review_text = excluded.review_text,
    notes = excluded.notes,
    recorded_by = excluded.recorded_by,
    updated_at = excluded.updated_at
  where excluded.updated_at >= public.ktb_daily_logs.updated_at;

  -- إدراج النقاط للطلاب ضمن الحلقات المصرح بها فقط
  insert into public.ktb_point_logs (center_code, id, student_id, circle_id, log_date, criteria_id, criteria_name, points, note, recorded_by, created_at)
  select v_code, x->>'id', x->>'studentId', s.circle_id, coalesce(x->>'date',''),
         coalesce(x->>'criteriaId',''), coalesce(x->>'criteriaName',''), coalesce((x->>'points')::int, 0),
         coalesce(x->>'note',''), coalesce(x->>'recordedBy',''), coalesce((x->>'createdAt')::timestamptz, v_now)
  from jsonb_array_elements(coalesce(p_point_logs, '[]'::jsonb)) as x
  join public.ktb_students s on s.center_code = v_code and s.id = (x->>'studentId')
  where s.circle_id = any(v_allowed_circles) and coalesce(x->>'id','') <> ''
  on conflict (center_code, id) do nothing;

  return public.ktb_mobile_login(p_center_code, p_pin);
end;
$$;

-- ============================================================================
-- دالة 4: دخول ومزامنة برنامج المشرف العام على جهازين (برمز المجمع والرقم السري)
-- ============================================================================
create or replace function public.ktb_admin_device_login(
  p_center_code text,
  p_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_center_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_center record;
begin
  if v_code = '' or v_pin = '' then
    return jsonb_build_object('ok', false, 'error', 'يرجى إدخال رمز المجمع والرقم السري للمشرف العام');
  end if;

  select * into v_center from public.ktb_centers where center_code = v_code;
  if v_center is null then
    return jsonb_build_object('ok', false, 'error', 'رمز المجمع غير موجود في السحابة — تأكد من رمز المجمع ومن مزامنة الجهاز الأول');
  end if;

  if v_pin <> coalesce(v_center.center_meta->>'pin', '') then
    return jsonb_build_object('ok', false, 'error', 'الرقم السري للمشرف العام غير صحيح');
  end if;

  return jsonb_build_object(
    'ok', true,
    'centerCode', v_code,
    'serverTime', now(),
    'centerMeta', v_center.center_meta,
    'supervisors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'phone', phone, 'pin', pin,
        'circleIds', circle_ids, 'active', active, 'updatedAt', updated_at
      ))
      from public.ktb_supervisors
      where center_code = v_code and id not like 'par_%' and name not like 'PARENT_PORTAL|%'
    ), '[]'::jsonb),
    'parentAccounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'phone', phone, 'pin', pin, 'updatedAt', updated_at
      ))
      from public.ktb_supervisors
      where center_code = v_code and (id like 'par_%' or name like 'PARENT_PORTAL|%')
    ), '[]'::jsonb),
    'circles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'period', period, 'location', location,
        'targetCapacity', target_capacity, 'active', active, 'updatedAt', updated_at
      ))
      from public.ktb_circles
      where center_code = v_code
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'phone', phone, 'pin', pin,
        'circleIds', circle_ids, 'active', active, 'updatedAt', updated_at
      ))
      from public.ktb_teachers
      where center_code = v_code
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'nationalId', national_id, 'guardianPhone', guardian_phone,
        'circleId', circle_id, 'notes', notes, 'joinDate', join_date, 'active', active, 'updatedAt', updated_at
      ))
      from public.ktb_students
      where center_code = v_code
    ), '[]'::jsonb),
    'dailyLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
        'status', status, 'hifzSurah', hifz_surah, 'hifzGrade', hifz_grade,
        'reviewText', review_text, 'reviewGrade', review_grade, 'notes', notes,
        'recordedBy', recorded_by, 'updatedAt', updated_at
      ))
      from public.ktb_daily_logs
      where center_code = v_code
    ), '[]'::jsonb),
    'pointLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'studentId', student_id, 'circleId', circle_id, 'date', log_date,
        'criteriaId', criteria_id, 'criteriaName', criteria_name, 'points', points,
        'note', note, 'recordedBy', recorded_by, 'createdAt', created_at
      ))
      from public.ktb_point_logs
      where center_code = v_code
    ), '[]'::jsonb)
  );
end;
$$;

-- منح صلاحية استدعاء الدوال الآمنة فقط لدور anon
grant execute on function public.ktb_supervisor_sync(text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.ktb_mobile_login(text, text) to anon, authenticated;
grant execute on function public.ktb_mobile_sync(text, text, jsonb, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.ktb_admin_device_login(text, text) to anon, authenticated;
