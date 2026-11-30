import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api } from './api.js';

const LABELS = ['Bug', 'Feature', 'Urgent', 'Design'];
const day = 864e5;
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : '');

function CardModal({ card, onClose, onSave, onDelete }) {
  const [c, setC] = useState({ ...card, due: d(card.due), start: d(card.start) });
  const toggle = (l) => setC({ ...c, labels: c.labels.includes(l) ? c.labels.filter((x) => x !== l) : [...c.labels, l] });
  return <div className="overlay" onClick={onClose}><div className="panel modal" onClick={(e) => e.stopPropagation()}>
    <input className="title-in" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} />
    <label>Description<textarea rows={3} value={c.description} onChange={(e) => setC({ ...c, description: e.target.value })} /></label>
    <div className="row"><label>Start<input type="date" value={c.start} onChange={(e) => setC({ ...c, start: e.target.value })} /></label>
      <label>Due date<input type="date" value={c.due} onChange={(e) => setC({ ...c, due: e.target.value })} /></label></div>
    <div className="labels">{LABELS.map((l, i) => <button type="button" key={l} className={'chip t' + i + (c.labels.includes(l) ? ' on' : '')} onClick={() => toggle(l)}>{l}</button>)}</div>
    <div className="row end"><button className="btn ghost danger" onClick={() => onDelete(card._id)}>Delete</button><button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn" onClick={() => onSave(card._id, { title: c.title, description: c.description, labels: c.labels, due: c.due || null, start: c.start || null })}>Save changes</button></div></div></div>;
}

function Timeline({ cards, lists }) {
  const dated = cards.filter((c) => c.due);
  if (!dated.length) return <p className="muted pad">Add a due date to a card and it appears here.</p>;
  const s = (c) => +new Date(c.start || c.due), e = (c) => +new Date(c.due);
  const min = Math.min(...dated.map(s)) - day, max = Math.max(...dated.map(e)) + 2 * day, span = Math.max(max - min, 7 * day);
  const ticks = [...Array(Math.ceil(span / day / 7) + 1)].map((_, i) => min + i * 7 * day);
  return <div className="gantt"><div className="gwrap">
    <div className="grow ghead"><div className="gname" />{<div className="gbar">{ticks.map((t) => <span key={t} style={{ left: ((t - min) / span) * 100 + '%' }}>{new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>)}</div>}</div>
    {dated.map((c) => { const l = lists.find((x) => x._id === c.list); const w = Math.max(((e(c) - s(c)) / span) * 100, 1.5);
      return <div className="grow" key={c._id}><div className="gname" title={c.title}>{c.title}<small>{l?.title}</small></div>
        <div className="gbar"><i className={'bar t' + Math.max(LABELS.indexOf(c.labels[0]), 0)} style={{ left: ((s(c) - min) / span) * 100 + '%', width: w + '%' }} /></div></div>; })}</div></div>;
}

export default function Board({ dark, setDark }) {
  const { id } = useParams(); const [data, setData] = useState(null); const [view, setView] = useState('board');
  const [edit, setEdit] = useState(null); const [email, setEmail] = useState(''); const [msg, setMsg] = useState(''); const [drag, setDrag] = useState(null); const [log, setLog] = useState(false);
  const load = useCallback(() => api('/boards/' + id).then(setData).catch((e) => setMsg(e.message)), [id]);
  useEffect(() => { load(); const s = io(); s.emit('join', id); s.on('board:changed', load); return () => s.disconnect(); }, [id, load]);
  if (!data) return <p className="pad">{msg || 'Loading board…'}</p>;
  const { board, lists, cards, logs } = data;
  const inList = (l) => cards.filter((c) => c.list === l._id).sort((a, b) => a.order - b.order);
  const drop = async (list, index) => { if (!drag) return; const card = drag; setDrag(null);
    setData({ ...data, cards: cards.map((c) => (c._id === card._id ? { ...c, list: list._id } : c)) });
    await api('/cards/' + card._id, 'PUT', { list: list._id, index }); };
  const invite = async (e) => { e.preventDefault(); try { await api(`/boards/${id}/invite`, 'POST', { email }); setMsg('Invited ' + email); setEmail(''); } catch (x) { setMsg(x.message); } };
  const addCard = async (e, l) => { e.preventDefault(); const t = e.target.t.value.trim(); if (t) await api('/cards', 'POST', { board: id, list: l._id, title: t }); e.target.reset(); };
  const addList = async (e) => { e.preventDefault(); const t = e.target.t.value.trim(); if (t) await api('/lists', 'POST', { board: id, title: t }); e.target.reset(); };
  const late = (c) => c.due && new Date(c.due) < new Date() && !/done/i.test(lists.find((l) => l._id === c.list)?.title);

  return <div className="boardpage">
    <header className="nav"><div className="row"><Link to="/app" className="btn ghost">‹ Boards</Link><h2 className="btitle">{board.title}</h2></div>
      <nav><div className="seg"><button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Board</button><button className={view === 'time' ? 'on' : ''} onClick={() => setView('time')}>Timeline</button></div>
        <button className="btn ghost" onClick={() => setLog(!log)}>Activity</button><button className="btn ghost" onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button></nav></header>
    <div className="bar2"><div className="avatars">{board.members.map((m) => <span key={m._id} title={m.name + ' · ' + m.email}>{m.name[0].toUpperCase()}</span>)}</div>
      <form className="row" onSubmit={invite}><input type="email" required placeholder="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="btn">Invite</button></form>{msg && <span className="muted">{msg}</span>}</div>
    <div className="content">
      {view === 'time' ? <Timeline cards={cards} lists={lists} /> :
        <div className="lists">{lists.map((l) => <section key={l._id} className="col" onDragOver={(e) => e.preventDefault()} onDrop={() => drop(l, inList(l).length)}>
          <h4>{l.title} <span className="muted">{inList(l).length}</span></h4>
          {inList(l).map((c, i) => <article key={c._id} className={'card' + (drag?._id === c._id ? ' dragging' : '')} draggable onDragStart={() => setDrag(c)} onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(l, i); }} onClick={() => setEdit(c)}>
            <div className="labels">{c.labels.map((x) => <span key={x} className={'tag t' + LABELS.indexOf(x)}>{x}</span>)}</div><p>{c.title}</p>
            {c.due && <small className={late(c) ? 'late' : 'muted'}>Due {new Date(c.due).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>}</article>)}
          <form onSubmit={(e) => addCard(e, l)}><input name="t" placeholder="+ Add a card" /></form></section>)}
          <form className="col newlist" onSubmit={addList}><input name="t" placeholder="+ Add a list" /></form></div>}
      {log && <aside className="log"><h4>Activity</h4>{logs.map((l) => <p key={l._id}><b>{l.user?.name}</b> {l.text}<small className="muted">{new Date(l.createdAt).toLocaleString()}</small></p>)}</aside>}
    </div>
    {edit && <CardModal card={edit} onClose={() => setEdit(null)} onSave={async (cid, b) => { await api('/cards/' + cid, 'PUT', b); setEdit(null); }} onDelete={async (cid) => { await api('/cards/' + cid, 'DELETE'); setEdit(null); }} />}
  </div>;
}
