import '../styles/staff.css';
import { useEffect, useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Badge from '../../../components/ui/Badge';
import Icon from '../../../components/ui/Icon';
import StaffAccountManagement from '../components/StaffAccountManagement.jsx';
import StaffAvatar from '../components/StaffAvatar.jsx';
import StaffEmploymentStatusManagement from '../components/StaffEmploymentStatusManagement.jsx';
import StaffFormModal from '../components/StaffFormModal.jsx';
import StaffProfileImageManagement from '../components/StaffProfileImageManagement.jsx';
import { StaffDetailsMutationProvider } from '../context/StaffDetailsMutationContext.jsx';
import { useStaffDetailsMutation } from '../context/staffDetailsMutationContext.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { shouldCloseStaffDetailsDialog, useStaffDetails } from '../hooks/useStaffDetails.js';
import { formatStaffSalary, staffSalaryTypeLabel } from '../utils/staffValidation.js';
import { useNotifications } from '../../../components/notifications/notificationContext.js';

function display(value) {
  return value || '—';
}

function DetailField({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children || '—'}</dd>
    </div>
  );
}

function DetailsLayout({ headerActions, children }) {
  return (
    <>
      <PageHeader title="Staff details" description="Review an individual staff record.">
        {headerActions}
      </PageHeader>
      {children}
    </>
  );
}

function DetailsContent({ staff, withAccessToken, canManageDetails, onRefreshFailure }) {
  return (
    <>
      <section className="staff-details-identity">
        <div className="staff-details-summary">
          <StaffAvatar staff={staff} withAccessToken={withAccessToken} alt="" />
          <div>
            <p className="eyebrow">Staff profile</p>
            <h2>{staff.fullName}</h2>
            <p>{display(staff.position)}</p>
          </div>
          <Badge>{staff.status}</Badge>
        </div>
        {canManageDetails && (
          <StaffProfileImageManagement
            staff={staff}
            onRefreshFailure={onRefreshFailure}
          />
        )}
      </section>
      <div className="staff-details-grid">
      <section className="panel staff-details-card">
        <div className="panel-heading">
          <div>
            <h2>Personal information</h2>
            <p>Employment contact information.</p>
          </div>
        </div>
        <dl className="detail-list">
          <DetailField label="Staff ID">{staff.staffId}</DetailField>
          <DetailField label="Full name">{staff.fullName}</DetailField>
          <DetailField label="Phone">{display(staff.phone)}</DetailField>
          <DetailField label="Contact email">{display(staff.contactEmail)}</DetailField>
        </dl>
      </section>
      <section className="panel staff-details-card">
        <div className="panel-heading">
          <div>
            <h2>Employment information</h2>
            <p>Current staff record details.</p>
          </div>
          <Badge>{staff.status}</Badge>
        </div>
        <dl className="detail-list">
          <DetailField label="Position">{display(staff.position)}</DetailField>
          <DetailField label="Hire date">{display(staff.hireDate)}</DetailField>
          <DetailField label="Employment status">{staff.status}</DetailField>
          <DetailField label="Salary type">{staffSalaryTypeLabel(staff.salaryType)}</DetailField>
          <DetailField label="Base salary">{formatStaffSalary(staff.baseSalary)}</DetailField>
        </dl>
        {canManageDetails && (
          <StaffEmploymentStatusManagement
            staff={staff}
            onRefreshFailure={onRefreshFailure}
          />
        )}
      </section>
      <section className="panel staff-details-card staff-account-card">
        <div className="panel-heading">
          <div>
            <h2>Linked user account</h2>
            <p>Login identity, separate from employment data.</p>
          </div>
          {canManageDetails && (
            <StaffAccountManagement
              staff={staff}
              onRefreshFailure={onRefreshFailure}
            />
          )}
        </div>
        {staff.user ? (
          <dl className="detail-list">
            <DetailField label="User ID">{staff.user.userId}</DetailField>
            <DetailField label="Login email">{staff.user.email}</DetailField>
            <DetailField label="Assigned role">{staff.user.role?.name}</DetailField>
            <DetailField label="Account status">{staff.user.status}</DetailField>
          </dl>
        ) : (
          <div className="staff-account-empty-state">
            <h3>No linked account</h3>
            <p>This staff member does not have a system login account.</p>
          </div>
        )}
      </section>
      </div>
    </>
  );
}

function StaffDetailsPageContent({ staffId }) {
  const { withAccessToken } = useAuth();
  const { status, staff, retry, refreshError } = useStaffDetails(staffId, { withAccessToken });
  const [mutationNotice, setMutationNotice] = useState('');
  const { notify } = useNotifications();
  const { activeDialog, openDialog, closeDialog, pending: detailsPending, run } = useStaffDetailsMutation();
  const canManageDetails = status === 'success' && !refreshError;

  useEffect(() => {
    if (shouldCloseStaffDetailsDialog({ activeDialog, pending: detailsPending, status, refreshError })) {
      closeDialog(activeDialog);
    }
  }, [activeDialog, closeDialog, detailsPending, refreshError, status]);

  const headerActions = (
    <>
      <a className="button secondary" href="#/staff">Back to staff</a>
      {canManageDetails && (
        <button className="button primary" type="button" onClick={() => openDialog('edit')}>
          Edit staff
        </button>
      )}
    </>
  );

  function notifyRefreshFailure(operation) {
    setMutationNotice(`${operation} was saved, but the latest staff details could not be refreshed. Reload before making another change.`);
    notify({
      id: `staff:${staffId}:${operation}:refresh-failed`,
      type: 'warning',
      message: `${operation} was saved, but the latest details could not be refreshed. Reload before making another change.`,
    });
  }

  if (status === 'invalid') {
    return (
      <DetailsLayout headerActions={headerActions}>
        <div className="empty-state">
          <h2>Invalid staff record</h2>
          <p>The staff identifier is not valid.</p>
        </div>
      </DetailsLayout>
    );
  }
  if (status === 'loading') {
    return (
      <DetailsLayout headerActions={headerActions}>
        <div className="empty-state"><p role="status">Loading staff details…</p></div>
      </DetailsLayout>
    );
  }
  if (status === 'not-found') {
    return (
      <DetailsLayout headerActions={headerActions}>
        <div className="empty-state">
          <h2>Staff record not found</h2>
          <p>This staff record may have been removed.</p>
        </div>
      </DetailsLayout>
    );
  }
  if (status === 'denied') {
    return (
      <DetailsLayout headerActions={headerActions}>
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to this staff record.</p>
        </div>
      </DetailsLayout>
    );
  }
  if (status === 'error') {
    return (
      <DetailsLayout headerActions={headerActions}>
        {mutationNotice && <div className="alert" role="status">{mutationNotice}</div>}
        <div className="empty-state">
          <Icon name="members" size={32} />
          <h2>Unable to load staff details</h2>
          <p>Please try again.</p>
          <button className="button secondary" type="button" onClick={retry}>Retry</button>
        </div>
      </DetailsLayout>
    );
  }

  return (
    <DetailsLayout headerActions={headerActions}>
      {canManageDetails && activeDialog === 'edit' && (
        <StaffFormModal
          staff={staff}
          onClose={() => closeDialog('edit')}
          runMutation={run}
          coordinatedPending={detailsPending}
          onRefreshFailure={notifyRefreshFailure}
        />
      )}
      {mutationNotice && <div className="alert" role="status">{mutationNotice}</div>}
      {refreshError && (
        <div className="alert" role="status">
          Showing previously loaded staff details. The latest refresh failed; reload before making another change.
        </div>
      )}
      <DetailsContent
        staff={staff}
        withAccessToken={withAccessToken}
        canManageDetails={canManageDetails}
        onRefreshFailure={notifyRefreshFailure}
      />
    </DetailsLayout>
  );
}

export default function StaffDetailsPage({ staffId }) {
  return (
    <StaffDetailsMutationProvider key={staffId} staffId={staffId}>
      <StaffDetailsPageContent staffId={staffId} />
    </StaffDetailsMutationProvider>
  );
}
