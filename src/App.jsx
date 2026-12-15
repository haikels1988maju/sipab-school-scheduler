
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

export default function App() {
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState(null);
  const [role, setRole] = useState('');
  const [counts, setCounts] = useState({
    teachers: 0, classes: 0, schedules: 0, conflicts: '-'
  });

  const [teachers, setTeachers] = useState([]);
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

        {page !== 'dashboard' && page !== 'teachers' && (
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
