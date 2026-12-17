import React from 'react';

export const StatusBadge: React.FC<{ value: string }> = ({ value }) => {
  const upper = (value || '').toUpperCase();
  let cls = 'badge badge-muted';
  if (['RESOLVED', 'SUCCESS', 'HEALTHY', 'RETAINED', 'ENGINEER_VERIFIED', 'TEST_VERIFIED', 'HIGH', 'ON', 'ACCEPT'].includes(upper)) {
    cls = 'badge badge-green';
  } else if (['FAILED', 'REJECT', 'ERROR'].includes(upper)) {
    cls = 'badge badge-red';
  } else if (['INVESTIGATING', 'PARTIAL', 'MEDIUM', 'CORRECTION', 'PENDING_VERIFICATION', 'UNVERIFIED'].includes(upper)) {
    cls = 'badge badge-yellow';
  } else if (['OPEN', 'SCHEMA_MISMATCH', 'API_FAILURE', 'MISSING_DATA', 'DATABASE_CONNECTION', 'TRANSFORMATION_ERROR'].includes(upper)) {
    cls = 'badge badge-blue';
  } else if (['SIMULATED', 'OFF'].includes(upper)) {
    cls = 'badge badge-purple';
  }
  return <span className={cls}>{value}</span>;
};
