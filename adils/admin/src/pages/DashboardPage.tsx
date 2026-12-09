import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dashboardApi } from '../api/dashboardApi';
import { ordersApi } from '../api/ordersApi';
import { usersApi } from '../api/usersApi';
import { DashboardStats, Order, UserSummary } from '../types';
import { StatCard } from '../components/dashboard/StatCard';
import { RevenueChart } from '../components/dashboard/RevenueChart';
import { OrdersStatusChart } from '../components/dashboard/OrdersStatusChart';
import { PopularProductsList } from '../components/dashboard/PopularProductsList';
import { PendingActionsCard } from '../components/dashboard/PendingActionsCard';
import { RecentOrdersTable } from '../components/dashboard/RecentOrdersTable';
import { RecentUsersTable } from '../components/dashboard/RecentUsersTable';
import { ProductFormModal } from '../components/products/ProductFormModal';
import { CourseFormModal } from '../components/courses/CourseFormModal';
import { StatCardSkeleton } from '../components/common/LoadingSkeleton';
import { ErrorState } from '../components/common/ErrorState';
import { formatCurrency } from '../utils/currency';
import {
  Users,
  Package,
  ShoppingBag,
  Clock,
  CheckCircle2,
  CakeSlice,
  GraduationCap,
  BookOpenCheck,
  TrendingUp,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';

export function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [recentUsers, setRecentUsers] = useState<UserSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick action modals
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);

  const loadDashboardData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, ordersRes, usersRes] = await Promise.all([
        dashboardApi.getStats(),
        ordersApi.getAll({ limit: 5 }),
        usersApi.getAll({ limit: 5 }),
      ]);

      if (statsRes.success) setStats(statsRes.stats);
      if (ordersRes.success) setRecentOrders(ordersRes.orders);
      if (usersRes.success) setRecentUsers(usersRes.users);
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve dashboard analytics');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  if (error) {
    return (
      <div className="py-12">
        <ErrorState message={error} onRetry={loadDashboardData} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Overview & Quick Actions */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 p-5 sm:p-6 text-white shadow-xl shadow-stone-900/10">
        <div aria-hidden="true" className="absolute -right-16 -top-24 h-64 w-64 rounded-full border-[34px] border-white/[0.04]" />
        <div aria-hidden="true" className="absolute right-24 -bottom-28 h-56 w-56 rounded-full bg-amber-500/10 blur-2xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
              <CakeSlice className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">BakeHouse Admin</p>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight font-sans">
                Bakery Operations Dashboard
              </h1>
              <p className="mt-1 text-xs text-stone-300 font-medium">
                Real-time sales, fulfillment, and bakery performance at a glance
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDashboardData}
            className="p-2 rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 transition-colors"
            title="Refresh dashboard metrics"
            aria-label="Refresh dashboard metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsProductModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400 text-stone-950 text-xs font-bold hover:bg-amber-300 transition-colors shadow-md shadow-black/10"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Product</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCourseModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 text-xs font-medium transition-colors"
          >
            <GraduationCap className="w-3.5 h-3.5 text-amber-200" />
            <span>Create Course</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/media')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 text-xs font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-amber-200" />
            <span>Media</span>
          </button>
          </div>
        </div>
      </div>

      {/* KPI Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {isLoading || !stats ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Total Revenue"
              value={formatCurrency(Number(stats?.totalRevenue || stats?.revenue || 0))}
              subtitle={`${formatCurrency(Number(stats?.todayRevenue || 0))} recorded today`}
              icon={TrendingUp}
              badge={{ text: 'Live Financials', type: 'positive' }}
            />
            <StatCard
              title="Total Orders"
              value={stats.totalOrders ?? 0}
              subtitle={`${stats.ordersToday ?? 0} today · ${stats.ordersThisWeek ?? 0} this week`}
              icon={ShoppingBag}
              onClick={() => navigate('/admin/orders')}
            />
            <StatCard
              title="Pending Orders"
              value={stats.pendingOrders ?? 0}
              subtitle={`${stats.processingOrders ?? 0} in production`}
              icon={Clock}
              badge={(stats.pendingOrders ?? 0) > 0 ? { text: 'Action required', type: 'warning' } : undefined}
              onClick={() => navigate('/admin/orders?status=pending')}
            />
            <StatCard
              title="Custom Cake Requests"
              value={stats.pendingCustomRequests ?? 0}
              subtitle="Pending review & estimates"
              icon={CakeSlice}
              badge={(stats.pendingCustomRequests ?? 0) > 0 ? { text: 'Unreviewed', type: 'warning' } : undefined}
              onClick={() => navigate('/admin/custom-requests')}
            />
          </>
        )}
      </div>

      {/* Secondary KPI Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {isLoading || !stats ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Total Products"
              value={stats.totalProducts ?? 0}
              subtitle={`${stats.lowStockCount ?? 0} out of stock`}
              icon={Package}
              onClick={() => navigate('/admin/products')}
            />
            <StatCard
              title="Total Registered Users"
              value={stats.totalUsers ?? 0}
              subtitle="Active mobile & web patrons"
              icon={Users}
              onClick={() => navigate('/admin/users')}
            />
            <StatCard
              title="Culinary Courses"
              value={stats.totalCourses ?? 0}
              subtitle="Viennoiserie & baking masterclasses"
              icon={GraduationCap}
              onClick={() => navigate('/admin/courses')}
            />
            <StatCard
              title="Active Enrollments"
              value={stats.totalEnrollments ?? 0}
              subtitle="Students progressing through courses"
              icon={BookOpenCheck}
              onClick={() => navigate('/admin/enrollments')}
            />
          </>
        )}
      </div>

      {/* Pending Actions Callout */}
      {stats && <PendingActionsCard stats={stats} />}

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RevenueChart />
        </div>
        <div className="lg:col-span-1">
          <OrdersStatusChart />
        </div>
      </div>

      {/* Popular Products & Recent Orders Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <PopularProductsList />
        </div>
        <div className="lg:col-span-2">
          <RecentOrdersTable orders={recentOrders} />
        </div>
      </div>

      {/* Recent Users Section */}
      <div>
        <RecentUsersTable users={recentUsers} />
      </div>

      {/* Modals for Quick Actions */}
      <ProductFormModal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        onSuccess={() => loadDashboardData()}
      />

      <CourseFormModal
        isOpen={isCourseModalOpen}
        onClose={() => setIsCourseModalOpen(false)}
        onSuccess={() => loadDashboardData()}
      />
    </div>
  );
}
