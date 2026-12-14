
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  LayoutDashboard, CalendarDays, Users, BookOpen,
  School, DoorOpen, WandSparkles, FileSpreadsheet,
  LogOut, ShieldCheck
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

export default function App() {
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState(null);
  const [role, setRole] = useState('');
  const [counts, setCounts] = useState({
    teachers: 0,
    classes: 0,
    schedules: 0,
    conflicts: '-'
  });

  const [page, setPage] = useState('dashboard');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  // Memeriksa sesi login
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

  // Mengambil sekolah dan role pengguna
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

      if (error) {
        setMessage('Gagal memeriksa keanggotaan: ' + error.message);
        setLoading(false);
        return;
      }

      if (!memberships?.length) {
        setMessage(
          'Akun belum terhubung dengan sekolah. Hubungi administrator.'
        );
        setLoading(false);
        return;
      }

      const membership = memberships[0];

      const { data: schoolData, error: schoolError } =
        await supabase
          .from('schools')
          .select('id, name')
          .eq('id', membership.school_id)
          .single();

      if (!active) return;

      if (schoolError) {
        setMessage('Gagal mengambil data sekolah: ' + schoolError.message);
        setLoading(false);
        return;
      }

      setSchool(schoolData);
      setRole(membership.role);
      setLoading(false);
    }

    loadSchool();

    return () => {
      active = false;
    };
  }, [user]);

  // Mengambil statistik dashboard dari database
  useEffect(() => {
    if (!user || !school) return;

    let active = true;

    async function loadDashboard() {
      const tables = [
        'teachers',
        'class_groups',
        'schedules'
      ];

      const results = await Promise.all(
        tables.map(table =>
          supabase
            .from(table)
            .select('*', { count: 'exact', head: true })
            .eq('school_id', school.id)
        )
      );

      if (!active) return;

      const failed = results.find(result => result.error);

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

    return () => {
      active = false;
    };
  }, [user, school]);

  // Login
  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      setMessage('Login gagal: ' + error.message);
    }

    setBusy(false);
  }

  // Logout
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
    } else {
      setSchool(null);
      setRole('');
      setPage('dashboard');
    }
  }

  if (loading) {
    return (
      <div style={centerStyle}>
        <h2>SIPAB</h2>
        <p>Menghubungkan ke database...</p>
      </div>
    );
  }

  // Halaman login
  if (!user) {
    return (
      <div style={loginPageStyle}>
        <form onSubmit={handleLogin} style={loginCardStyle}>
          <div style={{ fontSize: 38, marginBottom: 8 }}>◷</div>
          <h1 style={{ margin: 0 }}>SIPAB</h1>
          <p style={{ color: '#718096', marginBottom: 28 }}>
            SMART SCHOOL SCHEDULER
          </p>

          <h2 style={{ textAlign: 'left' }}>Login Admin</h2>

          <label style={labelStyle}>Email</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Masukkan email"
            required
            style={inputStyle}
          />

          <label style={labelStyle}>Password</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Masukkan password"
            required
            style={inputStyle}
          />

          {message && (
            <p style={errorStyle}>{message}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            style={loginButtonStyle}
          >
            {busy ? 'Memeriksa akun...' : 'Masuk ke SIPAB'}
          </button>

          <small style={{ color: '#718096', display: 'block', marginTop: 22 }}>
            Sistem Informasi Penjadwalan Sekolah
          </small>
        </form>
      </div>
    );
  }

  // Pemeriksaan keanggotaan sekolah
  if (!school) {
    return (
      <div style={centerStyle}>
        <h2>SIPAB</h2>
        <p>{message || 'Memeriksa akses sekolah...'}</p>
        <button onClick={handleLogout}>Keluar</button>
      </div>
    );
  }

  const title = menu.find(item => item[0] === page)?.[1];

  return (
    <div className="app">
      <aside>
        <div className="brand">
          ◷ <span>SIPAB<small>SMART SCHOOL SCHEDULER</small></span>
        </div>

        <p>MENU UTAMA</p>

        {menu.map(([id, label, Icon]) => (
          <button
            key={id}
            className={page === id ? 'active' : ''}
            onClick={() => setPage(id)}
          >
            <Icon size={16} />
            {label}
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
          <div className="msg">{message}</div>
        )}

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
              <h2>
                Atur jadwal lebih mudah.
                <br />
                Hindari bentrok sejak awal.
              </h2>
              <p>
                Selamat datang di sistem penjadwalan sekolah.
              </p>
              <button onClick={() => setPage('schedule')}>
                Lihat jadwal →
              </button>
            </section>

            <section>
              <h2>Informasi Sekolah</h2>
              <p><b>Nama sekolah:</b> {school.name}</p>
              <p><b>Email pengguna:</b> {user.email}</p>
              <p><b>Hak akses:</b> {role}</p>
              <p>
                <b>Status koneksi:</b>{' '}
                <span style={{ color: 'green' }}>Terhubung</span>
              </p>
            </section>
          </>
        )}

        {page !== 'dashboard' && (
          <section>
            <h2>{title}</h2>
            <p>
              Modul ini akan kita hubungkan dengan tabel Supabase
              pada tahap integrasi berikutnya.
            </p>
          </section>
        )}

        <footer>
          SIPAB · Connected to Supabase
        </footer>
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
  background: '#eff7f3',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 20,
  fontFamily: 'Arial, sans-serif'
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
  padding: 13,
  border: '1px solid #d8e0dc',
  borderRadius: 7,
  boxSizing: 'border-box',
  fontSize: 15
};

const loginButtonStyle = {
  width: '100%',
  padding: 14,
  marginTop: 22,
  background: '#17634c',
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
