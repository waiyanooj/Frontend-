import { useRef, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import {
  MM_PHONE_09_REGEX,
  EMAIL_REGEX,
  MYANMAR_CHAR_REGEX,
  ensureStartsWith09,
} from '../utils/memberHelpers';

function buildInitialEditForm(member) {
  return {
    image: member?.image || member?.photo_url || '',
    full_name: member?.full_name || '',
    phone: ensureStartsWith09(member?.phone || '09'),
    email: member?.email || '',
  };
}

export default function MemberEditModal({
  member,
  userRole,
  onClose,
  onSaveMember,
}) {
  const fileInputRef = useRef(null);

  const [editForm, setEditForm] = useState(() => buildInitialEditForm(member));
  const [editError, setEditError] = useState('');

  if (!member) return null;

  function handleResetEdits() {
    setEditForm(buildInitialEditForm(member));
    setEditError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleRemovePhoto() {
    setEditForm((prev) => ({ ...prev, image: '' }));
    setEditError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handlePhotoFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setEditError('Please choose a valid image file.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setEditError('Photo size must be 3 MB or less.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setEditError('');
      setEditForm((prev) => ({
        ...prev,
        image: typeof reader.result === 'string' ? reader.result : prev.image,
      }));
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e) {
    e.preventDefault();

    const cleanName = editForm.full_name.trim();
    const rawPhone = editForm.phone.trim();
    const cleanEmail = editForm.email.trim();
    const cleanImage = editForm.image || '';

    if (!cleanName) {
      setEditError('Full name is required.');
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

    const oldPhone = String(member.phone || '').trim();
    const oldName = String(member.full_name || '').trim();

    const prevPhones = new Set(
      Array.isArray(member.previous_phones) ? member.previous_phones : []
    );
    if (oldPhone && oldPhone !== rawPhone) {
      prevPhones.add(oldPhone);
    }

    const prevNames = new Set(
      Array.isArray(member.previous_names) ? member.previous_names : []
    );
    if (oldName && oldName.toLowerCase() !== cleanName.toLowerCase()) {
      prevNames.add(oldName);
    }

    const resolvedId = member.member_id ?? member.id;

    const updated = {
      ...member,
      ...(resolvedId != null ? { id: resolvedId, member_id: resolvedId } : {}),
      image: cleanImage,
      photo_url: cleanImage,
      full_name: cleanName,
      phone: rawPhone,
      email: cleanEmail,
      previous_phones: Array.from(prevPhones),
      previous_names: Array.from(prevNames),
      updated_by: userRole || 'Receptionist',
      updated_at: new Date().toISOString(),
    };

    onSaveMember?.(updated);
  }

  return (
    <Modal title="Edit Member Information" onClose={onClose}>
      <form className="record-form mlp-edit-form" onSubmit={handleSubmit}>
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
            {editForm.image ? (
              <img
                src={editForm.image}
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
              Choose an image file. Remove or replace anytime before saving.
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
                accept="image/*"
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

        {editError && <p className="alert">{editError}</p>}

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
            title="Revert edits back to original member values"
          >
            ↻ Refresh
          </button>

          <button type="submit" className="button primary">
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}