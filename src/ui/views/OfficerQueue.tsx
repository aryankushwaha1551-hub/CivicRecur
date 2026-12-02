import { useCallback, useEffect, useState } from 'react';
import { ComplaintRequestError, complaintRequest, complaintStatuses, complaintStatusLabel, type ComplaintRow } from '../citizenApi.ts';

export function OfficerAccess({ token, onExit, onDemo }: { token: string; onExit: () => void; onDemo: () => void }) {
  const [rows, setRows] = useState<ComplaintRow[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const [offset, setOffset] = useState(0);
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ scope: 'officer', offset: String(offset) });
    if (district) query.set('district', district);
    if (category) query.set('category', category);
    if (status) query.set('status', status);
    setRows(null);
    setMessage('');
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    void complaintRequest<{ complaints: ComplaintRow[] }>(token, '?' + query, { signal })
      .then(result => {
        if (!Array.isArray(result.complaints)) throw new Error('Officer access could not be verified.');
        if (!controller.signal.aborted) setRows(result.complaints);
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setMessage(error instanceof ComplaintRequestError ? error.message : 'Officer access could not be verified. Try again.');
        }
      });
    return () => controller.abort();
  }, [token, revision, offset, district, category, status]);

  const reload = useCallback(() => {
    setRows(null);
    setMessage('');
    refresh(value => value + 1);
  }, []);

  const verified = rows !== null;
  useEffect(() => {
    if (!verified || busy) return;
    const timer = window.setTimeout(reload, 30_000);
    window.addEventListener('focus', reload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', reload);
    };
  }, [verified, busy, reload]);

  async function advance(row: ComplaintRow) {
    const next = complaintStatuses[complaintStatuses.indexOf(row.status) + 1];
    if (!next || busy) return;
    setBusy(true);
    try {
      await complaintRequest(token, '', {
        method: 'PATCH', body: JSON.stringify({ reference: row.reference, status: next }),
        signal: AbortSignal.timeout(10000)
      });
      reload();
    } catch (error) {
      setRows(null);
      setMessage(error instanceof ComplaintRequestError ? error.message : 'The status update could not be verified. Check access and reload the queue.');
    } finally { setBusy(false); }
  }

  if (!rows) return <main className="card stack" style={{ maxWidth: 480, margin: '3rem auto' }}>
    <p role="status">{message || 'Checking officer access…'}</p>
    {message && <button className="btn" onClick={reload}>Check access again</button>}
    <button className="btn" onClick={onExit}>Sign out</button>
    <button className="btn" onClick={onDemo}>Open public synthetic demo</button>
  </main>;

  return <main className="card stack" style={{ maxWidth: 960, margin: '2rem auto' }}>
    <header className="page-header">
      <h1 className="page-title">Incoming citizen complaints</h1>
      <button className="btn" onClick={onExit}>Sign out</button>
    </header>
    <div className="row">
      <button className="btn" onClick={onDemo}>Open public synthetic demo</button>
      <button className="btn" disabled={busy} onClick={reload}>Refresh queue</button>
    </div>
    {rows && <div className="row">
      <label>District <select className="select" value={district} disabled={busy} onChange={e => { setRows(null); setOffset(0); setDistrict(e.target.value); }}>
        <option value="">All</option>{['Bhopal', 'Indore', 'Sehore'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Category <select className="select" value={category} disabled={busy} onChange={e => { setRows(null); setOffset(0); setCategory(e.target.value); }}>
        <option value="">All</option>{['water', 'electricity', 'roads', 'sanitation'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Status <select className="select" value={status} disabled={busy} onChange={e => { setRows(null); setOffset(0); setStatus(e.target.value); }}>
        <option value="">All</option>{complaintStatuses.map(value => <option key={value} value={value}>{complaintStatusLabel[value]}</option>)}
      </select></label>
    </div>}
    <p role="status">{rows.length === 0 ? 'No matching complaints.' : ''}</p>
    {rows?.map(row => <article key={row.reference} className="card stack">
      <strong>{row.district} · {row.area} · {row.category}</strong>
      <span className="mono">{row.reference}</span>
      <p>{row.description}</p>
      <span>{complaintStatusLabel[row.status]}</span>
      {row.status !== 'resolved' && <button className="btn" disabled={busy} onClick={() => void advance(row)}>
        Move to {complaintStatusLabel[complaintStatuses[complaintStatuses.indexOf(row.status) + 1]!]}
      </button>}
    </article>)}
    {rows && (offset > 0 || rows.length === 50) && <div className="row">
      <button className="btn" disabled={busy || offset === 0} onClick={() => { setRows(null); setOffset(value => value - 50); }}>Previous</button>
      <button className="btn" disabled={busy || rows.length < 50} onClick={() => { setRows(null); setOffset(value => value + 50); }}>Next</button>
    </div>}
  </main>;
}
