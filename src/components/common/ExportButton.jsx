import { useState } from 'react';
import Icon from '../ui/Icon';
import Modal from '../ui/Modal';
import { exportExcel, exportPdf } from '../../lib/exportDocument';

export default function ExportButton({ name, title, rows, subtitle = '', disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download(format) {
    setError('');
    setBusy(true);
    try {
      const options = { name, title, rows, subtitle };
      if (format === 'excel') await exportExcel(options);
      else exportPdf(options);
      setOpen(false);
    } catch (err) { setError(err.message || 'Export failed. Please try again.'); }
    finally { setBusy(false); }
  }
  return <>
    <button className="button secondary" disabled={disabled || !rows.length} title={!rows.length ? 'No records to export' : 'Export filtered records'} onClick={() => { setError(''); setOpen(true); }}><Icon name="download" size={16} />Export</button>
    {open && <Modal title="Export records" onClose={() => { if (!busy) setOpen(false); }}>
      <p>{title} · {rows.length} records{subtitle && <><br />{subtitle}</>}</p>
      <p>Excel downloads an .xlsx file. For PDF, choose <strong>Save as PDF</strong> in the print dialog.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="form-actions"><button className="button secondary" disabled={busy} onClick={() => download('pdf')}>PDF / Print</button><button className="button primary" disabled={busy} onClick={() => download('excel')}>{busy ? 'Preparing…' : 'Download Excel (.xlsx)'}</button></div>
    </Modal>}
  </>;
}
