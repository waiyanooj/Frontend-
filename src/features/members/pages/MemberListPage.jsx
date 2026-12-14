
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { membersApi } from '../api/membersApi';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import ExportButton from '../../../components/common/ExportButton';

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  image: '',
};

export default function MemberListPage() {
  const { withAccessToken } = useAuth();

  const [query, setQuery] = useState('');
  const [members, setMembers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [refreshKey, setRefreshKey] = useState(0);

  // Fetch members
  const fetchMembers = useCallback(async (signal) => {
    try {
      setLoading(true);
      setError('');

      const result = await membersApi.searchMembers(query, {
        withAccessToken,
        page,
        limit: 8,
        signal,
      });

      if (signal?.aborted) return;

      setMembers(result.data || []);
      setPagination(result.pagination || null);
    } catch (err) {
      if (signal?.aborted) return;

      setError(err.message || 'Failed to load members.');
      setMembers([]);
      setPagination(null);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [query, page, withAccessToken]);

  useEffect(() => {
    const controller = new AbortController();

    fetchMembers(controller.signal);

    return () => controller.abort();
  }, [fetchMembers, refreshKey]);

  // Open create form
  function handleAdd() {
    setEditingMember(null);
    setForm(EMPTY_FORM);
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // Open edit form
  function handleEdit(member) {
    setEditingMember(member);

    setForm({
      fullName: member.fullName || '',
      phone: member.phone || '',
      email: member.email || '',
      image: member.image || '',
      status: member.status || 'active',
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // Form input changes
  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // Create or update member
  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        image: form.image.trim() || null,
      };

      if (editingMember) {
        payload.status = form.status;

        await membersApi.updateMember(
          editingMember.memberId,
          payload,
          { withAccessToken }
        );

        setSuccess('Member updated successfully.');
      } else {
        await membersApi.createMember(
          payload,
          { withAccessToken }
        );

        setSuccess('Member created successfully.');
        setPage(1);
      }

      setShowForm(false);
      setEditingMember(null);
      setForm(EMPTY_FORM);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(err.message || 'Unable to save member.');
    } finally {
      setSaving(false);
    }
  }

  // Deactivate member
  async function handleDeactivate(member) {
    const confirmed = window.confirm(
      `Deactivate ${member.fullName}?`
    );

    if (!confirmed) return;

    try {
      setError('');
      setSuccess('');

      await membersApi.deleteMember(
        member.memberId,
        { withAccessToken }
      );

      setSuccess('Member deactivated successfully.');
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(err.message || 'Unable to deactivate member.');
    }
  }

  // Reactivate member
  async function handleReactivate(member) {
    try {
      setError('');
      setSuccess('');

      await membersApi.updateMember(
        member.memberId,
        { status: 'active' },
        { withAccessToken }
      );

      setSuccess('Member reactivated successfully.');
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(err.message || 'Unable to reactivate member.');
    }
  }

  const exportRows = members.map((member) => ({
    id: member.memberId,
    member_code: member.memberCode,
    full_name: member.fullName,
    phone: member.phone,
    email: member.email,
    status: member.status,
  }));

  return (
    <>
      <PageHeader
        title="Members"
        description="Manage your gym members."
      >
        <ExportButton
          name="members"
          title="Members"
          rows={exportRows}
        />

        <button
          type="button"
          className="button primary"
          onClick={handleAdd}
        >
          <Icon name="plus" size={16} />
          Add Member
        </button>
      </PageHeader>

      {success && (
        <div className="alert" role="status">
          {success}
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {/* Create / Edit Form */}
      {showForm && (
        <section className="panel">
          <div className="panel-header">
            <h2>
              {editingMember ? 'Edit Member' : 'Add New Member'}
            </h2>

            <button
              type="button"
              className="text-button"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSubmit} className="record-form">
            <label>
              Full Name
              <input
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={handleChange}
                maxLength={120}
                required
              />
            </label>

            <label>
              Phone
              <input
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                maxLength={30}
                required
              />
            </label>

            <label>
              Email
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                maxLength={150}
              />
            </label>

            <label>
              Image URL
              <input
                name="image"
                type="url"
                value={form.image}
                onChange={handleChange}
                maxLength={255}
              />
            </label>

            {editingMember && (
              <label>
                Status
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="blocked">Blocked</option>
                </select>
              </label>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="button primary"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingMember
                    ? 'Update Member'
                    : 'Create Member'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Member List */}
      <section className="panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Icon name="search" size={18} />

            <input
              aria-label="Search members"
              placeholder="Search by name, code, phone..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <span className="muted">
            {pagination?.total ?? 0} records
          </span>
        </div>

        {loading && (
          <p className="muted">Loading members...</p>
        )}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Member ID</th>
                <th>Member Code</th>
                <th>Full Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {!loading && members.map((member) => (
                <tr key={member.memberId}>
                  <td>{member.memberId}</td>

                  <td className="reference">
                    {member.memberCode}
                  </td>

                  <td className="strong-cell">
                    {member.fullName}
                  </td>

                  <td>{member.phone || '—'}</td>

                  <td>{member.email || '—'}</td>

                  <td>
                    <Badge>{member.status}</Badge>
                  </td>

                  <td>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => handleEdit(member)}
                    >
                      Edit
                    </button>

                    {member.status === 'active' ? (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => handleDeactivate(member)}
                      >
                        Deactivate
                      </button>
                    ) : member.status === 'inactive' ? (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => handleReactivate(member)}
                      >
                        Reactivate
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && members.length === 0 && (
            <div className="empty-state">
              <Icon name="search" size={32} />
              <h3>No members found</h3>
              <p>
                {query.trim()
                  ? 'Try another search.'
                  : 'No members available yet.'}
              </p>
            </div>
          )}
        </div>

        {pagination && !error && (
          <div className="table-footer">
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>

            <div>
              <button
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>

              <span>{page}</span>

              <button
                disabled={
                  loading ||
                  page >= pagination.totalPages
                }
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
