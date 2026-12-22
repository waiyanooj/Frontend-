import { useState } from 'react';
import Icon from '../../../components/ui/Icon';
import Modal from '../../../components/ui/Modal';
import { exportExcel, exportPdf } from '../../../lib/exportDocument';

/**
 * Export button for a report. `loadRows` is called when the dialog opens so the
 * file can contain every matching record, not only what is on screen.
 */
export default function ReportExport({ name, title, subtitle = '', disabled = false, loadRows }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function openDialog() {
    setOpen(true);
    setError('');
    setRows([]);
    setLoading(true);
    try {
      setRows(await loadRows());
    } catch (caught) {
      setError(caught?.message || 'Unable to prepare the export. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function download(format) {
    setError('');
    setBusy(true);
    try {
      const options = { name, title, rows, subtitle };
      if (format === 'excel') await exportExcel(options);
      else exportPdf(options);
      setOpen(false);
    } catch (caught) {
      setError(caught?.message || 'Export failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="button secondary" type="button" disabled={disabled} onClick={openDialog}>
        <Icon name="download" size={16} />
        Export
      </button>
      {open && (
        <Modal title="Export report" dismissible={!busy && !loading} onClose={() => setOpen(false)}>
          <p>
            {title}
            {subtitle && <><br />{subtitle}</>}
          </p>
          {loading && <p role="status">Preparing the export…</p>}
          {!loading && !error && (
            <p>
              {rows.length} {rows.length === 1 ? 'row' : 'rows'} ready. Excel downloads an .xlsx file. For PDF, choose
              <strong> Save as PDF</strong> in the print dialog.
            </p>
          )}
          {error && <p className="alert" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="button secondary" disabled={busy || loading || !rows.length} onClick={() => download('pdf')}>
              PDF / Print
            </button>
            <button type="button" className="button primary" disabled={busy || loading || !rows.length} onClick={() => download('excel')}>
              {busy ? 'Preparing…' : 'Download Excel (.xlsx)'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}