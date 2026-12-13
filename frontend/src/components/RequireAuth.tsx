import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { useMe } from "../lib/queries";
import { Loading } from "./ui";

export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { data: user, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <Loading label="Checking your account" />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }
  if (admin && user.role !== "admin") return <Navigate to="/account" replace />;
  return <>{children}</>;
}
