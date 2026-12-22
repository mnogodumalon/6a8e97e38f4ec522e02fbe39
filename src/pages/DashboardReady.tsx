import { useDashboardData } from '@/hooks/useDashboardData';
import { DashboardSkeleton, DashboardError } from '@/components/DashboardStates';
import DashboardOverview from './DashboardOverview';

export default function DashboardReady() {
  const data = useDashboardData();
  if (data.loading) return <DashboardSkeleton />;
  if (data.error) return <DashboardError error={data.error} onRetry={data.fetchAll} />;
  return <DashboardOverview data={data} />;
}
