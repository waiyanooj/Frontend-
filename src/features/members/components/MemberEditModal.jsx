import { useEffect, useRef, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import useMemberPhoto from './useMemberPhoto';
import { PHOTO_HINT, PHOTO_TYPES, photoError } from '../api/memberPhoto';
import { memberNameError } from '../utils/memberNormalization';
import {
  MM_PHONE_09_REGEX,
  EMAIL_REGEX,
  MYANMAR_CHAR_REGEX,
  ensureStartsWith09,
} from '../utils/memberHelpers';

function buildInitialEditForm(member) {
  return {
    full_name: member?.full_name || '',
    phone: ensureStartsWith09(member?.phone || '09'),
    email: member?.email || '',
  };
}

export default function MemberEditModal({
  member,
  onClose,
  onSaveMember,
}) {
  const fileInputRef = useRef(null);

  const [editForm, setEditForm] = useState(() => buildInitialEditForm(member));
  const [editError, setEditError] = useState('');
  const [file, setFile] = useState();
  const [saving, setSaving] = useState(false);
  const image = useMemberPhoto(member, file);

  useEffect(() => {
    if (!member) return;
    setEditForm(buildInitialEditForm(member));
    setEditError('');
    setFile(undefined);
  }, [member]);

  if (!member) return null;

  function handleResetEdits() {
    setFile(undefined);
    setEditForm({ full_name: '', phone: '', email: '' });
    setEditError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleRemovePhoto() {
    setFile(member.image ? null : undefined);
    setEditError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handlePhotoFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';
    const error = photoError(file);
    setEditError(error);
    if (!error) setFile(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;

    const cleanName = editForm.full_name.trim();
    const rawPhone = editForm.phone.trim();
    const cleanEmail = editForm.email.trim();
    const nameError = memberNameError(editForm.full_name);
    if (nameError) {
      setEditError(nameError);
      return;
    }

    if (!rawPhone || rawPhone === '09') {
      setEditError('Phone number is required.');
      return;
    }
    if (MYANMAR_CHAR_REGEX.test(rawPhone) || /[၀-၉]/.test(rawPhone)) {
      setEditError('Enter phone number in English digits.');
      return;
    }
    if (!MM_PHONE_09_REGEX.test(rawPhone)) {
      setEditError('Phone number must start with 09 followed by 9 digits.');
      return;
    }

    if (cleanEmail) {
      if (MYANMAR_CHAR_REGEX.test(cleanEmail) || !EMAIL_REGEX.test(cleanEmail)) {
        setEditError('Please enter a valid email address.');
        return;
      }
    }

    setSaving(true);
    setEditError('');
    try {
      await onSaveMember({ ...member, full_name: cleanName, phone: rawPhone, email: cleanEmail }, file);
    } catch (error) {
      setEditError(error.message || 'Could not update member.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Edit Member Information" onClose={onClose} dismissible={!saving}>
      <form className="record-form mlp-edit-form" onSubmit={handleSubmit} inert={saving} aria-busy={saving}>
        <div
          className="mlp-reg-photo-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            padding: '12px',
            borderRadius: '12px',
          }}
        >
          <div
            className="mlp-reg-photo-thumb"
            style={{
              width: '76px',
              height: '76px',
              minWidth: '76px',
              maxWidth: '76px',
              borderRadius: '50%',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            {image ? (
              <img
                src={image}
                alt={editForm.full_name || 'Member'}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
            ) : (
              <div className="mlp-reg-default-avatar" aria-hidden="true">
                <span className="mlp-reg-avatar-head" />
                <span className="mlp-reg-avatar-shoulders" />
              </div>
            )}
          </div>

          <div
            className="mlp-reg-photo-info"
            style={{ minWidth: 0, flex: 1 }}
          >
            <strong>Member Photo</strong>
            <p className="mlp-reg-photo-hint">
              {PHOTO_HINT}
            </p>
            <div
              className="mlp-reg-photo-btns"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                marginTop: '8px',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={PHOTO_TYPES}
                className="mlp-hidden-file"
                onChange={handlePhotoFileChange}
              />
              <button
                type="button"
                className="button secondary mlp-photo-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Change Photo
              </button>
              <button
                type="button"
                className="button secondary mlp-photo-btn"
                onClick={handleRemovePhoto}
              >
                Remove Photo
              </button>
            </div>
          </div>
        </div>

        <label>
          Full Name *
          <input
            required
            placeholder="e.g. Aung Kyaw"
            value={editForm.full_name}
            onChange={(e) =>
              setEditForm((prev) => ({
                ...prev,
                full_name: e.target.value,
              }))
            }
          />
        </label>

        <label>
          Phone Number *
          <input
            required
            maxLength={11}
            placeholder="09xxxxxxxxx"
            value={editForm.phone}
            onChange={(e) =>
              setEditForm((prev) => ({
                ...prev,
                phone: ensureStartsWith09(e.target.value),
              }))
            }
          />
        </label>

        <label>
          Email
          <input
            type="email"
            placeholder="member@example.com"
            value={editForm.email}
            onChange={(e) =>
              setEditForm((prev) => ({ ...prev, email: e.target.value }))
            }
          />
        </label>

        {editError && <p className="alert" role="alert">{editError}</p>}

        <div
          className="form-actions"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <button
            type="button"
            className="button secondary"
            onClick={handleResetEdits}
            title="Clear the form fields"
          >
            Reset
          </button>

          <button type="submit" className="button primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
