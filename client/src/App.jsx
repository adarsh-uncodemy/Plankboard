import { useEffect, useState } from 'react';
import { Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import Board from './Board.jsx';

const Theme = ({ dark, setDark }) => <button className="btn ghost" onClick={() => setDark(!dark)} aria-label="Toggle dark mode">{dark ? 'Light' : 'Dark'}</button>;

function Landing({ dark, setDark }) {
  const feats = [['Boards, lists and cards', 'Organise every project the way your team already thinks.'], ['Drag and drop', 'Move work between lists in one gesture, on any device.'],
    ['Live collaboration', 'Everyone sees changes the moment they happen.'], ['Due dates and labels', 'Never lose track of what is late or what matters.'],
    ['Timeline view', 'See cards as a schedule and spot clashes early.'], ['Activity log', 'A clear history of who changed what.']];
  return <div>
    <header className="nav"><b className="logo">Plankboard</b><nav><Theme dark={dark} setDark={setDark} /><Link className="btn ghost" to="/login">Log in</Link><Link className="btn" to="/signup">Sign up free</Link></nav></header>
    <section className="hero"><div><h1>Plan the work. Move it forward. Together.</h1>
      <p>Plankboard gives your team boards, a timeline and a shared activity feed, so everyone knows what is next.</p>
      <Link className="btn big" to="/signup">Start your first board</Link></div>
      <div className="mock" aria-hidden>{['To do', 'In progress', 'Done'].map((t, i) => <div className="col" key={t}><h4>{t}</h4>
        {[...Array(3 - i)].map((_, j) => <div className="card" key={j}><span className={'tag t' + ((i + j) % 4)} /> <i /><i style={{ width: '60%' }} /></div>)}</div>)}</div></section>
    <section className="feats">{feats.map(([h, p]) => <div className="feat" key={h}><h3>{h}</h3><p>{p}</p></div>)}</section>
    <footer className="foot">© {new Date().getFullYear()} Plankboard. Built with MongoDB, Express, React and Node.</footer></div>;
}

function Auth({ mode, onAuth }) {
  const [f, setF] = useState({ name: '', email: '', password: '' }); const [err, setErr] = useState(''); const nav = useNavigate();
  const submit = async (e) => { e.preventDefault(); try { const r = await api('/auth/' + mode, 'POST', f); localStorage.token = r.token; onAuth(r.user); nav('/app'); } catch (x) { setErr(x.message); } };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <div className="authwrap"><form className="panel" onSubmit={submit}><Link to="/" className="logo">Plankboard</Link>
    <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
    {mode === 'signup' && <label>Name<input required value={f.name} onChange={set('name')} /></label>}
    <label>Email<input type="email" required value={f.email} onChange={set('email')} /></label>
    <label>Password<input type="password" required minLength={6} value={f.password} onChange={set('password')} /></label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn big">{mode === 'login' ? 'Log in' : 'Sign up'}</button>
    <p className="muted">{mode === 'login' ? <>New here? <Link to="/signup">Create an account</Link></> : <>Have an account? <Link to="/login">Log in</Link></>}</p></form></div>;
}

function Dashboard({ user, logout, dark, setDark }) {
  const [boards, setBoards] = useState([]); const [title, setTitle] = useState('');
  const load = () => api('/boards').then(setBoards).catch(() => {});
  useEffect(() => { load(); }, []);
  const add = async (e) => { e.preventDefault(); if (!title.trim()) return; await api('/boards', 'POST', { title }); setTitle(''); load(); };
  return <div><header className="nav"><Link to="/" className="logo">Plankboard</Link><nav><span className="muted hide-sm">{user.name}</span><Theme dark={dark} setDark={setDark} /><button className="btn ghost" onClick={logout}>Log out</button></nav></header>
    <main className="page"><h2>Your boards</h2>
      <form className="row" onSubmit={add}><input placeholder="New board name" value={title} onChange={(e) => setTitle(e.target.value)} /><button className="btn">Create board</button></form>
      <div className="grid">{boards.map((b) => <Link key={b._id} to={'/app/board/' + b._id} className="bcard"><h3>{b.title}</h3><span className="muted">{b.members.length} member{b.members.length > 1 && 's'}</span></Link>)}
        {!boards.length && <p className="muted">No boards yet. Name one above to get started.</p>}</div></main></div>;
}

export default function App() {
  const [user, setUser] = useState(null); const [ready, setReady] = useState(false);
  const [dark, setDark] = useState(localStorage.dark === '1' || (localStorage.dark == null && matchMedia('(prefers-color-scheme: dark)').matches));
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.dark = dark ? '1' : '0'; }, [dark]);
  useEffect(() => { api('/auth/me').then(setUser).catch(() => {}).finally(() => setReady(true)); }, []);
  const logout = () => { delete localStorage.token; setUser(null); };
  if (!ready) return null;
  const guard = (el) => (user ? el : <Navigate to="/login" />);
  return <Routes>
    <Route path="/" element={<Landing dark={dark} setDark={setDark} />} />
    <Route path="/login" element={<Auth mode="login" onAuth={setUser} />} />
    <Route path="/signup" element={<Auth mode="signup" onAuth={setUser} />} />
    <Route path="/app" element={guard(<Dashboard user={user} logout={logout} dark={dark} setDark={setDark} />)} />
    <Route path="/app/board/:id" element={guard(<Board user={user} dark={dark} setDark={setDark} />)} />
    <Route path="*" element={<Navigate to="/" />} /></Routes>;
}
