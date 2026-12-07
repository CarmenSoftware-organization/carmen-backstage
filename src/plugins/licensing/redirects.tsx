import React from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';

/** เก็บ id จาก path เก่าแล้วส่งต่อไป path ใหม่ — บุ๊กมาร์กหน้าแก้ใบสัญญาจึงยังใช้ได้ */
export const SubscriptionEditRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/licenses/subscriptions/${id}/edit`} replace />;
};

/** /license-feature-groups/* → /license-modules/* พร้อมคง segment ที่เหลือ (new, :id/edit) และ query/hash */
export const LegacyLicenseModuleRedirect: React.FC = () => {
  const { pathname, search, hash } = useLocation();
  const next = pathname.replace(/^\/license-feature-groups(?=\/|$)/, '/license-modules');
  return <Navigate to={`${next}${search}${hash}`} replace />;
};
