import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  LayoutDashboard, CalendarDays, Users, BookOpen,
  School, DoorOpen, WandSparkles, FileSpreadsheet,
  LogOut, ShieldCheck, Plus, Pencil, Trash2, Search, X
} from 'lucide-react';

const menu = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['schedule', 'Jadwal Pelajaran', CalendarDays],
  ['academic_years', 'Tahun Akademik', CalendarDays],
  ['teachers', 'Data Guru', Users],
  ['classes', 'Data Kelas', School],
  ['subjects', 'Mata Pelajaran', BookOpen],
  ['rooms', 'Ruangan', DoorOpen],
  ['generator', 'Jadwal Otomatis', WandSparkles],
  ['reports', 'Laporan', FileSpreadsheet]
];

const initialForm = {
  teacher_code: '',
  full_name: '',
  is_active: true
};

const initialSubjectForm = {
  subject_code: '',
  name: '',
  level: 'SMK'
};

export default function App() {
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState(null);
  const [role, setRole] = useState('');
  const [counts, setCounts] = useState({
    teachers: 0, classes: 0, schedules: 0, conflicts: '-'
  });

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomSearch, setRoomSearch] = useState('');
  const [roomModal, setRoomModal] = useState(false);
  const [roomEditing, setRoomEditing] = useState(null);
  const [roomForm, setRoomForm] = useState({ name: '', room_type: 'classroom', capacity: '', is_active: true });
  const [schedules, setSchedules] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [scheduleEditing, setScheduleEditing] = useState(null);
  const [scheduleDay, setScheduleDay] = useState('1');
  const [scheduleForm, setScheduleForm] = useState({
    academic_year_id: '', class_group_id: '', subject_id: '', teacher_id: '',
    room_id: '', day_of_week: '1', starts_at: '07:00', ends_at: '07:45', status: 'draft'
  });
  const [subjectLoading, setSubjectLoading] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectModal, setSubjectModal] = useState(false);
  const [subjectEditing, setSubjectEditing] = useState(null);
  const [subjectForm, setSubjectForm] = useState(initialSubjectForm);
  const [classGroups, setClassGroups] = useState([]);
  const [classLoading, setClassLoading] = useState(false);
  const [classSearch, setClassSearch] = useState('');
  const [classModal, setClassModal] = useState(false);
  const [classEditing, setClassEditing] = useState(null);
  const [classForm, setClassForm] = useState({
    academic_year_id: '', level: 'SMP', grade: '', group_name: '', student_count: 0
  });
  const [academicYears, setAcademicYears] = useState([]);
  const [academicYearLoading, setAcademicYearLoading] = useState(false);
  const [academicSearch, setAcademicSearch] = useState('');
  const [academicModal, setAcademicModal] = useState(false);
  const [academicEditing, setAcademicEditing] = useState(null);
  const [academicForm, setAcademicForm] = useState({
    name: '', starts_on: '', ends_on: '', is_active: false
  });
  const [page, setPage] = useState('dashboard');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [teacherLoading, setTeacherLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);

  // AUTHENTICATION
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setMessage(error.message);
      setUser(data?.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
      });

    return () => listener.subscription.unsubscribe();
  }, []);

  // LOAD SCHOOL
  useEffect(() => {
    if (!user) {
      setSchool(null);
      setRole('');
      return;
    }

    let active = true;

    async function loadSchool() {
      setLoading(true);
      setMessage('');

      const { data: memberships, error } = await supabase
        .from('school_members')
        .select('school_id, role')
        .eq('user_id', user.id)
        .limit(1);

      if (!active) return;

      if (error || !memberships?.length) {
        setMessage(error?.message || 'Akun belum terhubung dengan sekolah.');
        setLoading(false);
        return;
      }

      const membership = memberships[0];

      const { data, error: schoolError } = await supabase
        .from('schools')
        .select('id, name')
        .eq('id', membership.school_id)
        .single();

      if (!active) return;

      if (schoolError) {
        setMessage(schoolError.message);
        setLoading(false);
        return;
      }

      setSchool(data);
      setRole(membership.role);
      setLoading(false);
    }

    loadSchool();
    return () => { active = false; };
  }, [user]);

  // DASHBOARD STATISTICS
  useEffect(() => {
    if (!school) return;

    let active = true;

    async function loadDashboard() {
      const tables = ['teachers', 'class_groups', 'schedules'];

      const results = await Promise.all(
        tables.map(table =>
          supabase.from(table)
            .select('*', { count: 'exact', head: true })
            .eq('school_id', school.id)
        )
      );

      if (!active) return;

      const failed = results.find(r => r.error);

      if (failed) {
        setMessage('Gagal mengambil statistik: ' + failed.error.message);
        return;
      }

      setCounts({
        teachers: results[0].count ?? 0,
        classes: results[1].count ?? 0,
        schedules: results[2].count ?? 0,
        conflicts: '-'
      });
    }

    loadDashboard();
    return () => { active = false; };
  }, [school]);

  // LOAD SCHEDULES AND REQUIRED MASTER DATA
  async function loadSchedules() {
    if (!school) return;
    setScheduleLoading(true);
    setMessage('');
    const results = await Promise.all([
      supabase.from('schedules').select('id, academic_year_id, class_group_id, subject_id, teacher_id, room_id, day_of_week, starts_at, ends_at, status').eq('school_id', school.id).order('day_of_week').order('starts_at'),
      supabase.from('academic_years').select('id, name, is_active').eq('school_id', school.id).order('starts_on', { ascending: false }),
      supabase.from('class_groups').select('id, level, grade, group_name, academic_year_id').eq('school_id', school.id).order('grade'),
      supabase.from('teachers').select('id, full_name, is_active').eq('school_id', school.id).eq('is_active', true).order('full_name'),
      supabase.from('subjects').select('id, name, level').eq('school_id', school.id).order('name'),
      supabase.from('rooms').select('id, name, room_type, is_active').eq('school_id', school.id).eq('is_active', true).order('name')
    ]);
    const errorAt = results.findIndex(x => x.error);
    if (errorAt >= 0) {
      setMessage('Gagal mengambil data jadwal: ' + results[errorAt].error.message);
    } else {
      setSchedules(results[0].data || []);
      setAcademicYears(results[1].data || []);
      setClassGroups(results[2].data || []);
      setTeachers(results[3].data || []);
      setSubjects(results[4].data || []);
      setRooms(results[5].data || []);
      const activeYear = (results[1].data || []).find(x => x.is_active) || (results[1].data || [])[0];
      const firstClass = (results[2].data || []).find(x => !activeYear || x.academic_year_id === activeYear.id);
      setScheduleForm(v => ({ ...v, academic_year_id: v.academic_year_id || activeYear?.id || '', class_group_id: v.class_group_id || firstClass?.id || '' }));
    }
    setScheduleLoading(false);
  }

  useEffect(() => {
    if (school && page === 'schedule') loadSchedules();
  }, [school, page]);

  function openScheduleAdd(day = '1') {
    const year = academicYears.find(x => x.is_active) || academicYears[0];
    const cls = classGroups.find(x => !year || x.academic_year_id === year.id);
    setScheduleEditing(null);
    setScheduleForm({
      academic_year_id: year?.id || '', class_group_id: cls?.id || '',
      subject_id: '', teacher_id: '', room_id: '', day_of_week: String(day),
      starts_at: '07:00', ends_at: '07:45', status: 'draft'
    });
    setScheduleModal(true);
    setMessage('');
  }

  function openScheduleEdit(item) {
    setScheduleEditing(item);
    setScheduleForm({
      academic_year_id: item.academic_year_id, class_group_id: item.class_group_id,
      subject_id: item.subject_id, teacher_id: item.teacher_id, room_id: item.room_id || '',
      day_of_week: String(item.day_of_week), starts_at: item.starts_at?.slice(0,5) || '07:00',
      ends_at: item.ends_at?.slice(0,5) || '07:45', status: item.status || 'draft'
    });
    setScheduleModal(true);
    setMessage('');
  }

  async function saveSchedule(e) {
    e.preventDefault();
    if (!scheduleForm.academic_year_id || !scheduleForm.class_group_id || !scheduleForm.subject_id || !scheduleForm.teacher_id) {
      setMessage('Tahun akademik, kelas, mata pelajaran, dan guru wajib dipilih.'); return;
    }
    if (scheduleForm.ends_at <= scheduleForm.starts_at) {
      setMessage('Jam selesai harus lebih besar dari jam mulai.'); return;
    }
    const start = scheduleForm.starts_at;
    const end = scheduleForm.ends_at;
    const overlaps = schedules.filter(x => x.id !== scheduleEditing?.id &&
      x.academic_year_id === scheduleForm.academic_year_id &&
      Number(x.day_of_week) === Number(scheduleForm.day_of_week) &&
      x.starts_at < end && x.ends_at > start);
    const conflicts = overlaps.filter(x =>
      x.teacher_id === scheduleForm.teacher_id ||
      x.class_group_id === scheduleForm.class_group_id ||
      (scheduleForm.room_id && x.room_id === scheduleForm.room_id));
    if (conflicts.length) {
      const types = [];
      if (conflicts.some(x => x.teacher_id === scheduleForm.teacher_id)) types.push('guru');
      if (conflicts.some(x => x.class_group_id === scheduleForm.class_group_id)) types.push('kelas');
      if (scheduleForm.room_id && conflicts.some(x => x.room_id === scheduleForm.room_id)) types.push('ruangan');
      setMessage('Jadwal bentrok pada ' + types.join(', ') + '. Pilih jam atau sumber daya lain.'); return;
    }
    setBusy(true); setMessage('');
    const payload = {
      academic_year_id: scheduleForm.academic_year_id,
      class_group_id: scheduleForm.class_group_id,
      subject_id: scheduleForm.subject_id,
      teacher_id: scheduleForm.teacher_id,
      room_id: scheduleForm.room_id || null,
      day_of_week: Number(scheduleForm.day_of_week),
      starts_at: start, ends_at: end, status: scheduleForm.status
    };
    let error;
    if (scheduleEditing) {
      ({ error } = await supabase.from('schedules').update(payload).eq('id', scheduleEditing.id).eq('school_id', school.id));
    } else {
      ({ error } = await supabase.from('schedules').insert({ ...payload, school_id: school.id, created_by: user.id }));
    }
    if (error) setMessage('Gagal menyimpan jadwal: ' + error.message);
    else { setScheduleModal(false); setMessage(scheduleEditing ? 'Jadwal berhasil diperbarui.' : 'Jadwal berhasil ditambahkan.'); await loadSchedules(); }
    setBusy(false);
  }

  async function deleteSchedule(item) {
    if (role !== 'admin') return setMessage('Hanya admin yang dapat menghapus jadwal.');
    if (!window.confirm('Hapus jadwal ini?')) return;
    setBusy(true);
    const { error } = await supabase.from('schedules').delete().eq('id', item.id).eq('school_id', school.id);
    if (error) setMessage('Gagal menghapus jadwal: ' + error.message);
    else { setMessage('Jadwal berhasil dihapus.'); await loadSchedules(); }
    setBusy(false);
  }

  const scheduleDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
  const scheduleName = (list, id, field) => list.find(x => x.id === id)?.[field] || '-';

  // LOAD TEACHERS
  async function loadTeachers() {
    if (!school) return;

    setTeacherLoading(true);
    setMessage('');

    const { data, error } = await supabase
      .from('teachers')
      .select('id, teacher_code, full_name, is_active')
      .eq('school_id', school.id)
      .order('full_name', { ascending: true });

    if (error) {
      setMessage('Gagal mengambil data guru: ' + error.message);
    } else {
      setTeachers(data || []);
    }

    setTeacherLoading(false);
  }

  useEffect(() => {
    if (school && page === 'teachers') {
      loadTeachers();
    }
  }, [school, page]);

  // LOAD ACADEMIC YEARS
  async function loadAcademicYears() {
    if (!school) return;

    setAcademicYearLoading(true);
    setMessage('');

    const { data, error } = await supabase
      .from('academic_years')
      .select('id, name, starts_on, ends_on, is_active')
      .eq('school_id', school.id)
      .order('starts_on', { ascending: false });

    if (error) {
      setMessage('Gagal mengambil tahun akademik: ' + error.message);
    } else {
      setAcademicYears(data || []);
    }

    setAcademicYearLoading(false);
  }

  useEffect(() => {
    if (school && page === 'academic_years') loadAcademicYears();
  }, [school, page]);

  // LOAD CLASS GROUPS
  async function loadClassGroups() {
    if (!school) return;

    setClassLoading(true);
    setMessage('');

    const [classResult, yearResult] = await Promise.all([
      supabase
        .from('class_groups')
        .select('id, academic_year_id, level, grade, group_name, student_count')
        .eq('school_id', school.id)
        .order('level', { ascending: true })
        .order('grade', { ascending: true })
        .order('group_name', { ascending: true }),
      supabase
        .from('academic_years')
        .select('id, name, is_active')
        .eq('school_id', school.id)
        .order('starts_on', { ascending: false })
    ]);

    if (classResult.error) {
      setMessage('Gagal mengambil data kelas: ' + classResult.error.message);
    } else {
      setClassGroups(classResult.data || []);
    }

    if (yearResult.error) {
      setMessage('Gagal mengambil tahun akademik: ' + yearResult.error.message);
    } else {
      setAcademicYears(yearResult.data || []);
    }

    setClassLoading(false);
  }

  useEffect(() => {
    if (school && page === 'classes') loadClassGroups();
  }, [school, page]);

  function openClassAdd() {
    const activeYear = academicYears.find(item => item.is_active);
    setClassEditing(null);
    setClassForm({
      academic_year_id: activeYear?.id || academicYears[0]?.id || '',
      level: 'SMP',
      grade: '',
      group_name: '',
      student_count: 0
    });
    setClassModal(true);
    setMessage('');
  }

  function openClassEdit(item) {
    setClassEditing(item);
    setClassForm({
      academic_year_id: item.academic_year_id || '',
      level: item.level || 'SMP',
      grade: item.grade || '',
      group_name: item.group_name || '',
      student_count: item.student_count ?? 0
    });
    setClassModal(true);
    setMessage('');
  }

  async function saveClassGroup(e) {
    e.preventDefault();

    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat mengelola data kelas.');
      return;
    }

    if (!classForm.academic_year_id || !classForm.grade.trim() || !classForm.group_name.trim()) {
      setMessage('Tahun akademik, tingkat, dan nama rombel wajib diisi.');
      return;
    }

    const studentCount = Number(classForm.student_count);
    if (!Number.isInteger(studentCount) || studentCount < 0) {
      setMessage('Jumlah siswa harus berupa bilangan bulat nol atau lebih.');
      return;
    }

    setBusy(true);
    setMessage('');

    const payload = {
      academic_year_id: classForm.academic_year_id,
      level: classForm.level,
      grade: classForm.grade.trim(),
      group_name: classForm.group_name.trim(),
      student_count: studentCount
    };

    let error;
    if (classEditing) {
      ({ error } = await supabase
        .from('class_groups')
        .update(payload)
        .eq('id', classEditing.id)
        .eq('school_id', school.id));
    } else {
      ({ error } = await supabase
        .from('class_groups')
        .insert({ ...payload, school_id: school.id }));
    }

    if (error) {
      setMessage('Gagal menyimpan data kelas: ' + error.message);
    } else {
      setClassModal(false);
      setClassEditing(null);
      setMessage(classEditing ? 'Data kelas berhasil diperbarui.' : 'Data kelas berhasil ditambahkan.');
      await loadClassGroups();

      const { count } = await supabase
        .from('class_groups')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);
      setCounts(v => ({ ...v, classes: count ?? 0 }));
    }

    setBusy(false);
  }

  async function deleteClassGroup(item) {
    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat menghapus data kelas.');
      return;
    }

    if (!window.confirm(`Hapus kelas ${item.level} ${item.grade} ${item.group_name}?`)) return;

    setBusy(true);
    setMessage('');

    const { error } = await supabase
      .from('class_groups')
      .delete()
      .eq('id', item.id)
      .eq('school_id', school.id);

    if (error) {
      setMessage('Gagal menghapus data kelas: ' + error.message);
    } else {
      setMessage('Data kelas berhasil dihapus.');
      await loadClassGroups();

      const { count } = await supabase
        .from('class_groups')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);
      setCounts(v => ({ ...v, classes: count ?? 0 }));
    }

    setBusy(false);
  }

  function openAcademicAdd() {
    setAcademicEditing(null);
    setAcademicForm({ name: '', starts_on: '', ends_on: '', is_active: false });
    setAcademicModal(true);
    setMessage('');
  }

  function openAcademicEdit(item) {
    setAcademicEditing(item);
    setAcademicForm({
      name: item.name || '',
      starts_on: item.starts_on || '',
      ends_on: item.ends_on || '',
      is_active: Boolean(item.is_active)
    });
    setAcademicModal(true);
    setMessage('');
  }

  async function saveAcademicYear(e) {
    e.preventDefault();

    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang boleh membuat atau mengubah tahun akademik.');
      return;
    }

    const name = academicForm.name.trim();
    if (!name) {
      setMessage('Nama tahun akademik wajib diisi.');
      return;
    }
    if (academicForm.starts_on && academicForm.ends_on &&
        academicForm.ends_on < academicForm.starts_on) {
      setMessage('Tanggal akhir tidak boleh lebih awal daripada tanggal mulai.');
      return;
    }

    setBusy(true);
    setMessage('');

    const payload = {
      name,
      starts_on: academicForm.starts_on || null,
      ends_on: academicForm.ends_on || null,
      is_active: academicForm.is_active
    };

    // Pastikan hanya satu tahun akademik aktif untuk satu sekolah.
    // Indeks unik parsial pada SQL menjadi pengaman terakhir di database.
    let error = null;
    if (payload.is_active) {
      let deactivate = supabase
        .from('academic_years')
        .update({ is_active: false })
        .eq('school_id', school.id)
        .eq('is_active', true);

      if (academicEditing) deactivate = deactivate.neq('id', academicEditing.id);
      const result = await deactivate;
      error = result.error;
    }

    if (!error) {
      if (academicEditing) {
        ({ error } = await supabase
          .from('academic_years')
          .update(payload)
          .eq('id', academicEditing.id)
          .eq('school_id', school.id));
      } else {
        ({ error } = await supabase
          .from('academic_years')
          .insert({ ...payload, school_id: school.id }));
      }
    }

    if (error) {
      setMessage('Gagal menyimpan tahun akademik: ' + error.message);
    } else {
      setAcademicModal(false);
      setAcademicEditing(null);
      setMessage(academicEditing
        ? 'Tahun akademik berhasil diperbarui.'
        : 'Tahun akademik berhasil ditambahkan.');
      await loadAcademicYears();
    }

    setBusy(false);
  }

  async function deleteAcademicYear(item) {
    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang boleh menghapus tahun akademik.');
      return;
    }

    const confirmed = window.confirm(
      `Hapus tahun akademik ${item.name}? Data kelas atau jadwal yang terhubung dapat mencegah penghapusan.`
    );
    if (!confirmed) return;

    setBusy(true);
    setMessage('');

    const { error } = await supabase
      .from('academic_years')
      .delete()
      .eq('id', item.id)
      .eq('school_id', school.id);

    if (error) {
      setMessage('Gagal menghapus tahun akademik: ' + error.message);
    } else {
      setMessage('Tahun akademik berhasil dihapus.');
      await loadAcademicYears();
    }

    setBusy(false);
  }

  // LOGIN
  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) setMessage('Login gagal: ' + error.message);
    setBusy(false);
  }

  // LOGOUT
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) setMessage(error.message);
    else {
      setSchool(null);
      setRole('');
      setPage('dashboard');
    }
  }

  // OPEN ADD FORM
  function openAdd() {
    setEditing(null);
    setForm(initialForm);
    setModal(true);
    setMessage('');
  }

  // OPEN EDIT FORM
  function openEdit(teacher) {
    setEditing(teacher);
    setForm({
      teacher_code: teacher.teacher_code || '',
      full_name: teacher.full_name || '',
      is_active: teacher.is_active
    });
    setModal(true);
    setMessage('');
  }

  // SAVE TEACHER
  async function saveTeacher(e) {
    e.preventDefault();

    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat mengelola data guru.');
      return;
    }

    if (!form.full_name.trim()) {
      setMessage('Nama guru wajib diisi.');
      return;
    }

    setBusy(true);
    setMessage('');

    const payload = {
      teacher_code: form.teacher_code.trim() || null,
      full_name: form.full_name.trim(),
      is_active: form.is_active
    };

    let error;

    if (editing) {
      ({ error } = await supabase
        .from('teachers')
        .update(payload)
        .eq('id', editing.id)
        .eq('school_id', school.id));
    } else {
      ({ error } = await supabase
        .from('teachers')
        .insert({
          ...payload,
          school_id: school.id
        }));
    }

    if (error) {
      setMessage('Gagal menyimpan data guru: ' + error.message);
    } else {
      setModal(false);
      setForm(initialForm);
      setEditing(null);
      setMessage(editing
        ? 'Data guru berhasil diperbarui.'
        : 'Guru berhasil ditambahkan.');

      await loadTeachers();

      const { count } = await supabase
        .from('teachers')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);

      setCounts(v => ({ ...v, teachers: count ?? 0 }));
    }

    setBusy(false);
  }

  // LOAD ROOMS
  async function loadRooms() {
    if (!school) return;
    setRoomLoading(true);
    setMessage('');
    const { data, error } = await supabase
      .from('rooms')
      .select('id, name, room_type, capacity, is_active')
      .eq('school_id', school.id)
      .order('name', { ascending: true });
    if (error) setMessage('Gagal mengambil data ruangan: ' + error.message);
    else setRooms(data || []);
    setRoomLoading(false);
  }

  useEffect(() => {
    if (school && page === 'rooms') loadRooms();
  }, [school, page]);

  function openRoomAdd() {
    setRoomEditing(null);
    setRoomForm({ name: '', room_type: 'classroom', capacity: '', is_active: true });
    setRoomModal(true);
    setMessage('');
  }

  function openRoomEdit(item) {
    setRoomEditing(item);
    setRoomForm({
      name: item.name || '',
      room_type: item.room_type || 'classroom',
      capacity: item.capacity ?? '',
      is_active: item.is_active ?? true
    });
    setRoomModal(true);
    setMessage('');
  }

  async function saveRoom(e) {
    e.preventDefault();
    if (role !== 'admin') return setMessage('Hanya admin sekolah yang dapat mengelola ruangan.');
    if (!roomForm.name.trim()) return setMessage('Nama ruangan wajib diisi.');
    const capacity = roomForm.capacity === '' ? null : Number(roomForm.capacity);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 0))
      return setMessage('Kapasitas harus berupa bilangan bulat 0 atau lebih.');

    setBusy(true);
    setMessage('');
    const payload = {
      name: roomForm.name.trim(),
      room_type: roomForm.room_type,
      capacity,
      is_active: roomForm.is_active
    };
    let error;
    if (roomEditing) {
      ({ error } = await supabase.from('rooms').update(payload)
        .eq('id', roomEditing.id).eq('school_id', school.id));
    } else {
      ({ error } = await supabase.from('rooms').insert({ ...payload, school_id: school.id }));
    }
    if (error) setMessage('Gagal menyimpan ruangan: ' + error.message);
    else {
      setRoomModal(false);
      setRoomEditing(null);
      setMessage(roomEditing ? 'Data ruangan berhasil diperbarui.' : 'Ruangan berhasil ditambahkan.');
      await loadRooms();
    }
    setBusy(false);
  }

  async function deleteRoom(item) {
    if (role !== 'admin') return setMessage('Hanya admin sekolah yang dapat menghapus ruangan.');
    if (!window.confirm(`Hapus ruangan ${item.name}?`)) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.from('rooms').delete()
      .eq('id', item.id).eq('school_id', school.id);
    if (error) setMessage('Gagal menghapus ruangan: ' + error.message);
    else {
      setMessage('Ruangan berhasil dihapus.');
      await loadRooms();
    }
    setBusy(false);
  }

  // LOAD SUBJECTS
  async function loadSubjects() {
    if (!school) return;

    setSubjectLoading(true);
    setMessage('');

    const { data, error } = await supabase
      .from('subjects')
      .select('id, subject_code, name, level')
      .eq('school_id', school.id)
      .order('level', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      setMessage('Gagal mengambil mata pelajaran: ' + error.message);
    } else {
      setSubjects(data || []);
    }

    setSubjectLoading(false);
  }

  useEffect(() => {
    if (school && page === 'subjects') loadSubjects();
  }, [school, page]);

  function openSubjectAdd() {
    setSubjectEditing(null);
    setSubjectForm(initialSubjectForm);
    setSubjectModal(true);
    setMessage('');
  }

  function openSubjectEdit(item) {
    setSubjectEditing(item);
    setSubjectForm({
      subject_code: item.subject_code || '',
      name: item.name || '',
      level: item.level || 'SMK'
    });
    setSubjectModal(true);
    setMessage('');
  }

  async function saveSubject(e) {
    e.preventDefault();

    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat mengelola mata pelajaran.');
      return;
    }

    if (!subjectForm.name.trim()) {
      setMessage('Nama mata pelajaran wajib diisi.');
      return;
    }

    setBusy(true);
    setMessage('');

    const payload = {
      subject_code: subjectForm.subject_code.trim() || null,
      name: subjectForm.name.trim(),
      level: subjectForm.level
    };

    let error;
    if (subjectEditing) {
      ({ error } = await supabase
        .from('subjects')
        .update(payload)
        .eq('id', subjectEditing.id)
        .eq('school_id', school.id));
    } else {
      ({ error } = await supabase
        .from('subjects')
        .insert({ ...payload, school_id: school.id }));
    }

    if (error) {
      setMessage('Gagal menyimpan mata pelajaran: ' + error.message);
    } else {
      setSubjectModal(false);
      setSubjectEditing(null);
      setSubjectForm(initialSubjectForm);
      setMessage(subjectEditing
        ? 'Mata pelajaran berhasil diperbarui.'
        : 'Mata pelajaran berhasil ditambahkan.');
      await loadSubjects();
    }

    setBusy(false);
  }

  async function deleteSubject(item) {
    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat menghapus mata pelajaran.');
      return;
    }

    if (!window.confirm(`Hapus mata pelajaran ${item.name}?`)) return;

    setBusy(true);
    setMessage('');

    const { error } = await supabase
      .from('subjects')
      .delete()
      .eq('id', item.id)
      .eq('school_id', school.id);

    if (error) {
      setMessage('Gagal menghapus mata pelajaran: ' + error.message);
    } else {
      setMessage('Mata pelajaran berhasil dihapus.');
      await loadSubjects();
    }

    setBusy(false);
  }

  // DELETE TEACHER
  async function deleteTeacher(teacher) {
    if (role !== 'admin') {
      setMessage('Hanya admin sekolah yang dapat menghapus data guru.');
      return;
    }

    const confirmed = window.confirm(
      `Hapus data guru ${teacher.full_name}?`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage('');

    const { error } = await supabase
      .from('teachers')
      .delete()
      .eq('id', teacher.id)
      .eq('school_id', school.id);

    if (error) {
      setMessage('Gagal menghapus data guru: ' + error.message);
    } else {
      setMessage('Data guru berhasil dihapus.');
      await loadTeachers();

      const { count } = await supabase
        .from('teachers')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);

      setCounts(v => ({ ...v, teachers: count ?? 0 }));
    }

    setBusy(false);
  }

  if (loading) {
    return <div style={centerStyle}>
      <h2>SIPAB</h2>
      <p>Menghubungkan ke database...</p>
    </div>;
  }

  // LOGIN PAGE
  if (!user) {
    return (
      <div style={loginPageStyle}>
        <form onSubmit={handleLogin} style={loginCardStyle}>
          <div style={{ fontSize: 38 }}>◷</div>
          <h1>SIPAB</h1>
          <p>SMART SCHOOL SCHEDULER</p>
          <img
  src={`${import.meta.env.BASE_URL}profile-haikel.webp`}
  alt="Haikel Sansur"
  style={{
    position: 'absolute',
    top: '20px',
    right: '20px',
    width: '75px',
    height: '75px',
    borderRadius: '50%',
    objectFit: 'cover',
    border: '3px solid #2563eb'
  }}
/>
          <h2>Login Admin</h2>

          <label style={labelStyle}>Email</label>
          <input type="email" value={email}
            onChange={e => setEmail(e.target.value)}
            required style={inputStyle} />

          <label style={labelStyle}>Password</label>
          <input type="password" value={password}
            onChange={e => setPassword(e.target.value)}
            required style={inputStyle} />

          {message && <p style={errorStyle}>{message}</p>}

          <button type="submit" disabled={busy} style={loginButtonStyle}>
            {busy ? 'Memeriksa akun...' : 'Masuk ke SIPAB'}
          </button>
        </form>
      </div>
    );
  }

  if (!school) {
    return <div style={centerStyle}>
      <h2>SIPAB</h2>
      <p>{message || 'Memeriksa akses sekolah...'}</p>
      <button onClick={handleLogout}>Keluar</button>
    </div>;
  }

  const title = menu.find(item => item[0] === page)?.[1];

  const filteredTeachers = teachers.filter(t =>
    `${t.full_name} ${t.teacher_code || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredRooms = rooms.filter(item =>
    `${item.name} ${item.room_type || ''} ${item.capacity ?? ''}`
      .toLowerCase().includes(roomSearch.toLowerCase())
  );

  const filteredSubjects = subjects.filter(item =>
    `${item.subject_code || ''} ${item.name} ${item.level}`
      .toLowerCase()
      .includes(subjectSearch.toLowerCase())
  );

  const filteredAcademicYears = academicYears.filter(item =>
    item.name.toLowerCase().includes(academicSearch.toLowerCase())
  );

  const filteredClassGroups = classGroups.filter(item =>
    `${item.level} ${item.grade} ${item.group_name}`
      .toLowerCase()
      .includes(classSearch.toLowerCase())
  );

  const academicYearName = id =>
    academicYears.find(item => item.id === id)?.name || '-';

  return (
    <div className="app">
      <aside>
        <div className="brand">
          ◷ <span>SIPAB<small>SMART SCHOOL SCHEDULER</small></span>
        </div>

        <p>MENU UTAMA</p>

        {menu.map(([id, label, Icon]) => (
          <button key={id}
            className={page === id ? 'active' : ''}
            onClick={() => { setPage(id); setMessage(''); }}>
            <Icon size={16} /> {label}
          </button>
        ))}

        <div style={{ marginTop: 30, padding: 10 }}>
          <ShieldCheck size={16} />
          <small style={{ display: 'block', marginTop: 5 }}>
            Role: {role.toUpperCase()}
          </small>
        </div>
      </aside>

      <main>
        <header>
          <div>
            <small>SISTEM INFORMASI PENJADWALAN</small>
            <h1>{title}</h1>
            <p>{school.name}</p>
          </div>
          <div className="developer-profile">
  <img
    src={`${import.meta.env.BASE_URL}profile-haikel.webp`}
    alt="Haikel Sansur"
  />
  <div>
    <strong>Haikel Sansur</strong>
    <small>Founder & Developer SIPAB</small>
  </div>
</div>
          <button onClick={handleLogout}>
            <LogOut size={15} /> Keluar
          </button>
        </header>

        {message && (
          <div className="msg">
            {message}
            <button onClick={() => setMessage('')}>×</button>
          </div>
        )}

        {/* DASHBOARD */}
        {page === 'dashboard' && (
          <>
            <div className="stats">
              {[
                ['Guru', counts.teachers],
                ['Rombel', counts.classes],
                ['Jadwal', counts.schedules],
                ['Konflik', counts.conflicts]
              ].map(([label, value]) => (
                <article key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>

            <section className="hero">
              <small>SMART SCHOOL SCHEDULER</small>
              <h2>Atur jadwal lebih mudah.<br />
                Hindari bentrok sejak awal.</h2>
              <p>Selamat datang di sistem penjadwalan sekolah.</p>
              <button onClick={() => setPage('schedule')}>
                Lihat jadwal →
              </button>
            </section>

            <section>
              <h2>Informasi Sekolah</h2>
              <p><b>Nama sekolah:</b> {school.name}</p>
              <p><b>Email pengguna:</b> {user.email}</p>
              <p><b>Hak akses:</b> {role}</p>
              <p><b>Status koneksi:</b> Terhubung</p>
            </section>
          </>
        )}

        {/* DATA MATA PELAJARAN */}
        {page === 'subjects' && (
          <section>
            <div className="heading">
              <div>
                <h2>Daftar Mata Pelajaran</h2>
                <p>Total {subjects.length} mata pelajaran terdaftar.</p>
              </div>
              {role === 'admin' && (
                <button onClick={openSubjectAdd}>
                  <Plus size={15} /> Tambah Mata Pelajaran
                </button>
              )}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: 9,
              border: '1px solid #e2e8f0', borderRadius: 8,
              padding: '9px 12px', marginBottom: 18
            }}>
              <Search size={17} color="#64748b" />
              <input
                value={subjectSearch}
                onChange={e => setSubjectSearch(e.target.value)}
                placeholder="Cari kode, nama mata pelajaran, atau jenjang..."
                style={{ border: 0, outline: 0, width: '100%', fontSize: 12 }}
              />
            </div>

            {subjectLoading ? (
              <p>Memuat mata pelajaran...</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Kode Mapel</th>
                      <th>Nama Mata Pelajaran</th>
                      <th>Jenjang</th>
                      {role === 'admin' && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubjects.map((item, i) => (
                      <tr key={item.id}>
                        <td>{i + 1}</td>
                        <td>{item.subject_code || '-'}</td>
                        <td><b>{item.name}</b></td>
                        <td>{item.level}</td>
                        {role === 'admin' && (
                          <td>
                            <div style={{ display: 'flex', gap: 7 }}>
                              <button title="Edit" onClick={() => openSubjectEdit(item)} disabled={busy}>
                                <Pencil size={14} />
                              </button>
                              <button title="Hapus" onClick={() => deleteSubject(item)} disabled={busy} style={{ background: '#dc2626' }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {filteredSubjects.length === 0 && (
                      <tr>
                        <td colSpan={role === 'admin' ? 5 : 4} style={{ textAlign: 'center', padding: 30 }}>
                          {subjectSearch
                            ? 'Mata pelajaran tidak ditemukan.'
                            : 'Belum ada mata pelajaran. Silakan tambahkan.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <button onClick={loadSubjects} disabled={subjectLoading || busy} style={{ marginTop: 15 }}>
              Muat ulang data
            </button>
          </section>
        )}

        {/* FORM MATA PELAJARAN */}
        {subjectModal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveSubject}>
              <div className="heading">
                <h2>{subjectEditing ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}</h2>
                <button type="button" className="light" onClick={() => setSubjectModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="form">
                <label>
                  Kode Mata Pelajaran
                  <input
                    value={subjectForm.subject_code}
                    onChange={e => setSubjectForm(v => ({ ...v, subject_code: e.target.value }))}
                    placeholder="Contoh: MAT-01"
                    style={inputStyle}
                  />
                </label>
                <label>
                  Nama Mata Pelajaran *
                  <input
                    value={subjectForm.name}
                    onChange={e => setSubjectForm(v => ({ ...v, name: e.target.value }))}
                    placeholder="Contoh: Matematika"
                    required
                    style={inputStyle}
                  />
                </label>
                <label>
                  Jenjang *
                  <select
                    value={subjectForm.level}
                    onChange={e => setSubjectForm(v => ({ ...v, level: e.target.value }))}
                    required
                    style={inputStyle}
                  >
                    <option value="SD">SD</option>
                    <option value="SMP">SMP</option>
                    <option value="SMA">SMA</option>
                    <option value="SMK">SMK</option>
                  </select>
                </label>
              </div>

              <div className="actions">
                <button type="button" className="light" onClick={() => setSubjectModal(false)}>Batal</button>
                <button type="submit" disabled={busy}>
                  {busy ? 'Menyimpan...' : 'Simpan Mata Pelajaran'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* DATA RUANGAN */}
        {page === 'rooms' && (
          <section>
            <div className="heading">
              <div>
                <h2>Daftar Ruangan</h2>
                <p>Total {rooms.length} ruangan terdaftar.</p>
              </div>
              {role === 'admin' && <button onClick={openRoomAdd}><Plus size={15} /> Tambah Ruangan</button>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, border: '1px solid #e2e8f0', borderRadius: 8, padding: '9px 12px', marginBottom: 18 }}>
              <Search size={17} color="#64748b" />
              <input value={roomSearch} onChange={e => setRoomSearch(e.target.value)} placeholder="Cari nama, jenis, atau kapasitas ruangan..." style={{ border: 0, outline: 0, width: '100%', fontSize: 12 }} />
            </div>
            {roomLoading ? <p>Memuat data ruangan...</p> : (
              <div className="scroll">
                <table>
                  <thead><tr><th>No.</th><th>Nama Ruangan</th><th>Jenis</th><th>Kapasitas</th><th>Status</th>{role === 'admin' && <th>Aksi</th>}</tr></thead>
                  <tbody>
                    {filteredRooms.map((item, i) => (
                      <tr key={item.id}>
                        <td>{i + 1}</td><td><b>{item.name}</b></td>
                        <td>{({ classroom: 'Ruang Kelas', laboratory: 'Laboratorium', practice: 'Ruang Praktik', other: 'Lainnya' })[item.room_type] || item.room_type || '-'}</td>
                        <td>{item.capacity ?? '-'}</td>
                        <td>{item.is_active ? 'Aktif' : 'Tidak aktif'}</td>
                        {role === 'admin' && <td><div style={{ display: 'flex', gap: 7 }}>
                          <button title="Edit" onClick={() => openRoomEdit(item)} disabled={busy}><Pencil size={14} /></button>
                          <button title="Hapus" onClick={() => deleteRoom(item)} disabled={busy} style={{ background: '#dc2626' }}><Trash2 size={14} /></button>
                        </div></td>}
                      </tr>
                    ))}
                    {filteredRooms.length === 0 && <tr><td colSpan={role === 'admin' ? 6 : 5} style={{ textAlign: 'center', padding: 30 }}>{roomSearch ? 'Ruangan tidak ditemukan.' : 'Belum ada ruangan. Silakan tambahkan.'}</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            <button onClick={loadRooms} disabled={roomLoading || busy} style={{ marginTop: 15 }}>Muat ulang data</button>
          </section>
        )}

        {/* FORM RUANGAN */}
        {roomModal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveRoom}>
              <div className="heading">
                <h2>{roomEditing ? 'Edit Ruangan' : 'Tambah Ruangan'}</h2>
                <button type="button" className="light" onClick={() => setRoomModal(false)}><X size={16} /></button>
              </div>
              <div className="form">
                <label>Nama Ruangan *<input value={roomForm.name} onChange={e => setRoomForm(v => ({ ...v, name: e.target.value }))} placeholder="Contoh: Ruang Kelas XI TJKT" required style={inputStyle} /></label>
                <label>Jenis Ruangan *<select value={roomForm.room_type} onChange={e => setRoomForm(v => ({ ...v, room_type: e.target.value }))} style={inputStyle}>
                  <option value="classroom">Ruang Kelas</option><option value="laboratory">Laboratorium</option><option value="practice">Ruang Praktik</option><option value="other">Lainnya</option>
                </select></label>
                <label>Kapasitas<input type="number" min="0" step="1" value={roomForm.capacity} onChange={e => setRoomForm(v => ({ ...v, capacity: e.target.value }))} placeholder="Jumlah siswa" style={inputStyle} /></label>
                <label>Status<select value={String(roomForm.is_active)} onChange={e => setRoomForm(v => ({ ...v, is_active: e.target.value === 'true' }))} style={inputStyle}><option value="true">Aktif</option><option value="false">Tidak aktif</option></select></label>
              </div>
              <div className="actions">
                <button type="button" className="light" onClick={() => setRoomModal(false)}>Batal</button>
                <button type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Ruangan'}</button>
              </div>
            </form>
          </div>
        )}

        {/* DATA KELAS */}
        {page === 'classes' && (
          <section>
            <div className="heading">
              <div>
                <h2>Daftar Kelas / Rombel</h2>
                <p>Total {classGroups.length} rombongan belajar terdaftar.</p>
              </div>
              {role === 'admin' && (
                <button onClick={openClassAdd}>
                  <Plus size={15} /> Tambah Kelas
                </button>
              )}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: 9,
              border: '1px solid #e2e8f0', borderRadius: 8,
              padding: '9px 12px', marginBottom: 18
            }}>
              <Search size={17} color="#64748b" />
              <input
                value={classSearch}
                onChange={e => setClassSearch(e.target.value)}
                placeholder="Cari jenjang, tingkat, atau nama rombel..."
                style={{ border: 0, outline: 0, width: '100%', fontSize: 12 }}
              />
            </div>

            {classLoading ? (
              <p>Memuat data kelas...</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Tahun Akademik</th>
                      <th>Jenjang</th>
                      <th>Tingkat</th>
                      <th>Nama Rombel</th>
                      <th>Jumlah Siswa</th>
                      {role === 'admin' && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClassGroups.map((item, i) => (
                      <tr key={item.id}>
                        <td>{i + 1}</td>
                        <td>{academicYearName(item.academic_year_id)}</td>
                        <td>{item.level}</td>
                        <td>{item.grade}</td>
                        <td><b>{item.group_name}</b></td>
                        <td>{item.student_count ?? 0}</td>
                        {role === 'admin' && (
                          <td>
                            <div style={{ display: 'flex', gap: 7 }}>
                              <button title="Edit" onClick={() => openClassEdit(item)} disabled={busy}>
                                <Pencil size={14} />
                              </button>
                              <button title="Hapus" onClick={() => deleteClassGroup(item)} disabled={busy} style={{ background: '#dc2626' }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {filteredClassGroups.length === 0 && (
                      <tr>
                        <td colSpan={role === 'admin' ? 7 : 6} style={{ textAlign: 'center', padding: 30 }}>
                          {classSearch ? 'Kelas tidak ditemukan.' : 'Belum ada data kelas. Silakan tambahkan.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <button onClick={loadClassGroups} disabled={classLoading || busy} style={{ marginTop: 15 }}>
              Muat ulang data
            </button>
          </section>
        )}

        {/* FORM DATA KELAS */}
        {classModal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveClassGroup}>
              <div className="heading">
                <h2>{classEditing ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}</h2>
                <button type="button" className="light" onClick={() => setClassModal(false)}>
                  <X size={16} />
                </button>
              </div>
              <div className="form">
                <label>
                  Tahun Akademik *
                  <select
                    value={classForm.academic_year_id}
                    onChange={e => setClassForm(v => ({ ...v, academic_year_id: e.target.value }))}
                    required
                    style={inputStyle}
                  >
                    <option value="">Pilih tahun akademik</option>
                    {academicYears.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name}{item.is_active ? ' (Aktif)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Jenjang *
                  <select
                    value={classForm.level}
                    onChange={e => setClassForm(v => ({ ...v, level: e.target.value }))}
                    required
                    style={inputStyle}
                  >
                    <option value="SD">SD</option>
                    <option value="SMP">SMP</option>
                    <option value="SMA">SMA</option>
                    <option value="SMK">SMK</option>
                  </select>
                </label>
                <label>
                  Tingkat *
                  <input
                    value={classForm.grade}
                    onChange={e => setClassForm(v => ({ ...v, grade: e.target.value }))}
                    placeholder="Contoh: VII atau X"
                    required
                    style={inputStyle}
                  />
                </label>
                <label>
                  Nama Rombel *
                  <input
                    value={classForm.group_name}
                    onChange={e => setClassForm(v => ({ ...v, group_name: e.target.value }))}
                    placeholder="Contoh: A atau VII A"
                    required
                    style={inputStyle}
                  />
                </label>
                <label>
                  Jumlah Siswa
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={classForm.student_count}
                    onChange={e => setClassForm(v => ({ ...v, student_count: e.target.value }))}
                    style={inputStyle}
                  />
                </label>
              </div>
              {academicYears.length === 0 && (
                <p style={{ color: '#b45309', fontSize: 11 }}>
                  Tambahkan tahun akademik terlebih dahulu sebelum membuat kelas.
                </p>
              )}
              <div className="actions">
                <button type="button" className="light" onClick={() => setClassModal(false)}>Batal</button>
                <button type="submit" disabled={busy || academicYears.length === 0}>
                  {busy ? 'Menyimpan...' : 'Simpan Data Kelas'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAHUN AKADEMIK */}
        {page === 'academic_years' && (
          <section>
            <div className="heading">
              <div>
                <h2>Daftar Tahun Akademik</h2>
                <p>Kelola periode pembelajaran sekolah. Hanya admin sekolah yang dapat mengubah data.</p>
              </div>
              {role === 'admin' && (
                <button onClick={openAcademicAdd}>
                  <Plus size={15} /> Tambah Tahun Akademik
                </button>
              )}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: 9,
              border: '1px solid #e2e8f0', borderRadius: 8,
              padding: '9px 12px', marginBottom: 18
            }}>
              <Search size={17} color="#64748b" />
              <input
                value={academicSearch}
                onChange={e => setAcademicSearch(e.target.value)}
                placeholder="Cari tahun akademik..."
                style={{ border: 0, outline: 0, width: '100%', fontSize: 12 }}
              />
            </div>

            {academicYearLoading ? (
              <p>Memuat tahun akademik...</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Tahun Akademik</th>
                      <th>Tanggal Mulai</th>
                      <th>Tanggal Selesai</th>
                      <th>Status</th>
                      {role === 'admin' && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAcademicYears.map((item, i) => (
                      <tr key={item.id}>
                        <td>{i + 1}</td>
                        <td><b>{item.name}</b></td>
                        <td>{item.starts_on || '-'}</td>
                        <td>{item.ends_on || '-'}</td>
                        <td>
                          <span style={{
                            color: item.is_active ? '#15803d' : '#64748b',
                            background: item.is_active ? '#dcfce7' : '#f1f5f9',
                            padding: '5px 9px', borderRadius: 20, fontSize: 10
                          }}>
                            {item.is_active ? 'Aktif' : 'Tidak aktif'}
                          </span>
                        </td>
                        {role === 'admin' && (
                          <td>
                            <div style={{ display: 'flex', gap: 7 }}>
                              <button title="Edit" onClick={() => openAcademicEdit(item)} disabled={busy}>
                                <Pencil size={14} />
                              </button>
                              <button title="Hapus" onClick={() => deleteAcademicYear(item)} disabled={busy} style={{ background: '#dc2626' }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {filteredAcademicYears.length === 0 && (
                      <tr>
                        <td colSpan={role === 'admin' ? 6 : 5} style={{ textAlign: 'center', padding: 30 }}>
                          {academicSearch ? 'Tahun akademik tidak ditemukan.' : 'Belum ada tahun akademik. Silakan tambahkan.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <button onClick={loadAcademicYears} disabled={academicYearLoading || busy} style={{ marginTop: 15 }}>
              Muat ulang data
            </button>
          </section>
        )}

        {/* FORM TAHUN AKADEMIK */}
        {academicModal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveAcademicYear}>
              <div className="heading">
                <h2>{academicEditing ? 'Edit Tahun Akademik' : 'Tambah Tahun Akademik'}</h2>
                <button type="button" className="light" onClick={() => setAcademicModal(false)}>
                  <X size={16} />
                </button>
              </div>
              <div className="form">
                <label>
                  Nama Tahun Akademik *
                  <input
                    value={academicForm.name}
                    onChange={e => setAcademicForm(v => ({ ...v, name: e.target.value }))}
                    placeholder="Contoh: 2026/2027"
                    required
                    style={inputStyle}
                  />
                </label>
                <label>
                  Tanggal Mulai
                  <input
                    type="date"
                    value={academicForm.starts_on}
                    onChange={e => setAcademicForm(v => ({ ...v, starts_on: e.target.value }))}
                    style={inputStyle}
                  />
                </label>
                <label>
                  Tanggal Selesai
                  <input
                    type="date"
                    value={academicForm.ends_on}
                    onChange={e => setAcademicForm(v => ({ ...v, ends_on: e.target.value }))}
                    min={academicForm.starts_on || undefined}
                    style={inputStyle}
                  />
                </label>
                <label>
                  Status Tahun Akademik
                  <select
                    value={String(academicForm.is_active)}
                    onChange={e => setAcademicForm(v => ({ ...v, is_active: e.target.value === 'true' }))}
                  >
                    <option value="false">Tidak aktif</option>
                    <option value="true">Aktif</option>
                  </select>
                </label>
              </div>
              <div className="actions">
                <button type="button" className="light" onClick={() => setAcademicModal(false)}>Batal</button>
                <button type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Tahun Akademik'}</button>
              </div>
            </form>
          </div>
        )}

        {/* DATA GURU */}
        {page === 'teachers' && (
          <section>
            <div className="heading">
              <div>
                <h2>Daftar Guru</h2>
                <p>Total {teachers.length} guru terdaftar</p>
              </div>

              {role === 'admin' && (
                <button onClick={openAdd}>
                  <Plus size={15} /> Tambah Guru
                </button>
              )}
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: '9px 12px',
              marginBottom: 18
            }}>
              <Search size={17} color="#64748b" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama atau NIP guru..."
                style={{
                  border: 0,
                  outline: 0,
                  width: '100%',
                  fontSize: 12
                }}
              />
            </div>

            {teacherLoading ? (
              <p>Memuat data guru...</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>NIP / Kode Guru</th>
                      <th>Nama Lengkap</th>
                      <th>Status</th>
                      {role === 'admin' && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTeachers.map((t, i) => (
                      <tr key={t.id}>
                        <td>{i + 1}</td>
                        <td>{t.teacher_code || '-'}</td>
                        <td><b>{t.full_name}</b></td>
                        <td>
                          <span style={{
                            color: t.is_active ? '#16a34a' : '#dc2626',
                            background: t.is_active ? '#dcfce7' : '#fee2e2',
                            padding: '5px 9px',
                            borderRadius: 20,
                            fontSize: 10
                          }}>
                            {t.is_active ? 'Aktif' : 'Tidak aktif'}
                          </span>
                        </td>
                        {role === 'admin' && (
                          <td>
                            <div style={{ display: 'flex', gap: 7 }}>
                              <button
                                title="Edit"
                                onClick={() => openEdit(t)}
                                disabled={busy}>
                                <Pencil size={14} />
                              </button>
                              <button
                                title="Hapus"
                                onClick={() => deleteTeacher(t)}
                                disabled={busy}
                                style={{ background: '#dc2626' }}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}

                    {filteredTeachers.length === 0 && (
                      <tr>
                        <td colSpan={role === 'admin' ? 5 : 4}
                          style={{ textAlign: 'center', padding: 30 }}>
                          {search
                            ? 'Guru tidak ditemukan.'
                            : 'Belum ada data guru. Silakan tambahkan guru.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <button
              onClick={loadTeachers}
              disabled={teacherLoading || busy}
              style={{ marginTop: 15 }}>
              Muat ulang data
            </button>
          </section>
        )}

        {/* FORM GURU */}
        {modal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveTeacher}>
              <div className="heading">
                <h2>{editing ? 'Edit Data Guru' : 'Tambah Guru Baru'}</h2>
                <button type="button"
                  onClick={() => setModal(false)}
                  className="light">
                  <X size={16} />
                </button>
              </div>

              <div className="form">
                <label>
                  NIP / Kode Guru
                  <input
                    value={form.teacher_code}
                    onChange={e => setForm({
                      ...form, teacher_code: e.target.value
                    })}
                    placeholder="Masukkan NIP atau kode"
                    style={inputStyle}
                  />
                </label>

                <label>
                  Nama Lengkap *
                  <input
                    value={form.full_name}
                    onChange={e => setForm({
                      ...form, full_name: e.target.value
                    })}
                    placeholder="Nama lengkap guru"
                    required
                    style={inputStyle}
                  />
                </label>

                <label>
                  Status Guru
                  <select
                    value={String(form.is_active)}
                    onChange={e => setForm({
                      ...form, is_active: e.target.value === 'true'
                    })}>
                    <option value="true">Aktif</option>
                    <option value="false">Tidak aktif</option>
                  </select>
                </label>
              </div>

              <div className="actions">
                <button type="button" className="light"
                  onClick={() => setModal(false)}>
                  Batal
                </button>
                <button type="submit" disabled={busy}>
                  {busy ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* JADWAL PELAJARAN */}
        {page === 'schedule' && (
          <section>
            <div className="heading">
              <div><h2>Daftar Jadwal Pelajaran</h2><p>Total {schedules.length} sesi pembelajaran.</p></div>
              {role === 'admin' && <button onClick={() => openScheduleAdd()}><Plus size={15} /> Tambah Jadwal</button>}
            </div>
            {scheduleLoading ? <p>Memuat jadwal...</p> : (
              <div className="scroll">
                <table>
                  <thead><tr><th>No.</th><th>Hari</th><th>Jam</th><th>Tahun Akademik</th><th>Kelas</th><th>Mata Pelajaran</th><th>Guru</th><th>Ruangan</th><th>Status</th>{role === 'admin' && <th>Aksi</th>}</tr></thead>
                  <tbody>
                    {schedules.map((item, i) => (
                      <tr key={item.id}>
                        <td>{i + 1}</td><td>{scheduleDays[item.day_of_week - 1] || '-'}</td>
                        <td>{item.starts_at?.slice(0,5)}–{item.ends_at?.slice(0,5)}</td>
                        <td>{academicYearName(item.academic_year_id)}</td>
                        <td>{(() => { const c = classGroups.find(x => x.id === item.class_group_id); return c ? `${c.level} ${c.grade} ${c.group_name}` : '-'; })()}</td>
                        <td>{scheduleName(subjects, item.subject_id, 'name')}</td>
                        <td>{scheduleName(teachers, item.teacher_id, 'full_name')}</td>
                        <td>{scheduleName(rooms, item.room_id, 'name')}</td>
                        <td>{item.status === 'published' ? 'Terbit' : 'Draft'}</td>
                        {role === 'admin' && <td><div style={{display:'flex',gap:6}}><button title="Edit" onClick={() => openScheduleEdit(item)}><Pencil size={14}/></button><button title="Hapus" onClick={() => deleteSchedule(item)} style={{background:'#dc2626'}}><Trash2 size={14}/></button></div></td>}
                      </tr>
                    ))}
                    {schedules.length === 0 && <tr><td colSpan={role === 'admin' ? 10 : 9} style={{textAlign:'center',padding:28}}>Belum ada jadwal. Silakan tambahkan jadwal pertama.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            <button onClick={loadSchedules} disabled={scheduleLoading || busy} style={{marginTop:15}}>Muat ulang data</button>
          </section>
        )}

        {scheduleModal && (
          <div className="overlay">
            <form className="dialog" onSubmit={saveSchedule}>
              <div className="heading"><h2>{scheduleEditing ? 'Edit Jadwal' : 'Tambah Jadwal'}</h2><button type="button" className="light" onClick={() => setScheduleModal(false)}><X size={16}/></button></div>
              <div className="form">
                <label>Tahun Akademik *<select required value={scheduleForm.academic_year_id} onChange={e => setScheduleForm(v => ({...v,academic_year_id:e.target.value}))} style={inputStyle}><option value="">Pilih tahun akademik</option>{academicYears.map(x => <option key={x.id} value={x.id}>{x.name}{x.is_active ? ' (Aktif)' : ''}</option>)}</select></label>
                <label>Kelas *<select required value={scheduleForm.class_group_id} onChange={e => setScheduleForm(v => ({...v,class_group_id:e.target.value,subject_id:''}))} style={inputStyle}><option value="">Pilih kelas</option>{classGroups.filter(x => !scheduleForm.academic_year_id || x.academic_year_id === scheduleForm.academic_year_id).map(x => <option key={x.id} value={x.id}>{x.level} {x.grade} {x.group_name}</option>)}</select></label>
                <label>Mata Pelajaran *<select required value={scheduleForm.subject_id} onChange={e => setScheduleForm(v => ({...v,subject_id:e.target.value}))} style={inputStyle}><option value="">Pilih mata pelajaran</option>{subjects.filter(x => {const c=classGroups.find(y=>y.id===scheduleForm.class_group_id);return !c || x.level===c.level;}).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label>Guru *<select required value={scheduleForm.teacher_id} onChange={e => setScheduleForm(v => ({...v,teacher_id:e.target.value}))} style={inputStyle}><option value="">Pilih guru</option>{teachers.map(x => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select></label>
                <label>Ruangan<select value={scheduleForm.room_id} onChange={e => setScheduleForm(v => ({...v,room_id:e.target.value}))} style={inputStyle}><option value="">Belum ditentukan</option>{rooms.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label>Hari *<select value={scheduleForm.day_of_week} onChange={e => setScheduleForm(v => ({...v,day_of_week:e.target.value}))} style={inputStyle}>{scheduleDays.map((x,i)=><option key={i} value={i+1}>{x}</option>)}</select></label>
                <label>Jam Mulai *<input type="time" required value={scheduleForm.starts_at} onChange={e => setScheduleForm(v => ({...v,starts_at:e.target.value}))} style={inputStyle}/></label>
                <label>Jam Selesai *<input type="time" required value={scheduleForm.ends_at} onChange={e => setScheduleForm(v => ({...v,ends_at:e.target.value}))} style={inputStyle}/></label>
                <label>Status<select value={scheduleForm.status} onChange={e => setScheduleForm(v => ({...v,status:e.target.value}))} style={inputStyle}><option value="draft">Draft</option><option value="published">Terbit</option></select></label>
              </div>
              <p style={{fontSize:11,color:'#64748b'}}>Sistem memeriksa bentrok guru, kelas, dan ruangan pada hari serta jam yang sama.</p>
              <div className="actions"><button type="button" className="light" onClick={() => setScheduleModal(false)}>Batal</button><button type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Jadwal'}</button></div>
            </form>
          </div>
        )}

        {page !== 'dashboard' && page !== 'teachers' && page !== 'academic_years' && page !== 'classes' && page !== 'subjects' && page !== 'rooms' && page !== 'schedule' && (
          <section>
            <h2>{title}</h2>
            <p>Modul ini akan diaktifkan pada tahap integrasi berikutnya.</p>
          </section>
        )}

        <footer>SIPAB · Connected to Supabase</footer>
      </main>
    </div>
  );
}

const centerStyle = {
  minHeight: '100vh',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  fontFamily: 'Arial, sans-serif'
};

const loginPageStyle = {
  minHeight: '100vh',
  background: '#f4f7fb',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 20
};

const loginCardStyle = {
  background: 'white',
  position: 'relative',
  width: '100%',
  maxWidth: 400,
  padding: 35,
  borderRadius: 16,
  boxShadow: '0 8px 35px rgba(0,0,0,0.08)',
  boxSizing: 'border-box'
};

const labelStyle = {
  display: 'block',
  textAlign: 'left',
  marginTop: 18,
  marginBottom: 7,
  fontWeight: 600
};

const inputStyle = {
  width: '100%',
  padding: 11,
  border: '1px solid #d8e0ec',
  borderRadius: 7,
  boxSizing: 'border-box',
  fontSize: 13
};

const loginButtonStyle = {
  width: '100%',
  padding: 14,
  marginTop: 22,
  background: '#2563eb',
  color: 'white',
  border: 0,
  borderRadius: 7,
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 15
};

const errorStyle = {
  color: '#c53030',
  background: '#fff5f5',
  padding: 10,
  borderRadius: 6,
  fontSize: 13
};
