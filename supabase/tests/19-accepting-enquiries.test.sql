begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000191', 'student@test.local', '{"role":"student","full_name":"Student"}'),
  ('bbbbbbbb-0000-0000-0000-000000000192', 'tutor@test.local', '{"role":"tutor","full_name":"Tutor"}');
insert into public.tutor_profiles (id, hourly_rate, subjects, boards) values ('bbbbbbbb-0000-0000-0000-000000000192', 3500, '{Physics}', '{AQA}');

select is((select accepting_enquiries from public.tutor_profiles where id = 'bbbbbbbb-0000-0000-0000-000000000192'), true, 'tutors accept enquiries by default');
select lives_ok(
  $$insert into public.lesson_requests (student_id, tutor_id, subject, exam_board, requested_start_time, requested_end_time)
    values ('aaaaaaaa-0000-0000-0000-000000000191', 'bbbbbbbb-0000-0000-0000-000000000192', 'Physics', 'AQA', now() + interval '2 days', now() + interval '2 days 1 hour')$$,
  'a request can be made while the tutor is accepting enquiries'
);
update public.tutor_profiles set accepting_enquiries = false where id = 'bbbbbbbb-0000-0000-0000-000000000192';
select throws_ok(
  $$insert into public.lesson_requests (student_id, tutor_id, subject, exam_board, requested_start_time, requested_end_time)
    values ('aaaaaaaa-0000-0000-0000-000000000191', 'bbbbbbbb-0000-0000-0000-000000000192', 'Physics', 'AQA', now() + interval '3 days', now() + interval '3 days 1 hour')$$,
  '22023', 'not_accepting_enquiries', 'no new request can be made once the tutor stops accepting enquiries'
);
select is((select count(*)::int from public.lesson_requests where tutor_id = 'bbbbbbbb-0000-0000-0000-000000000192'), 1, 'the request made earlier is untouched');

select * from finish();
rollback;
