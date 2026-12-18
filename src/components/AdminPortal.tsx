import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert, ShieldCheck, Sliders } from 'lucide-react';
import { formatLitres, formatMoney } from '../lib/format';
import type {
  FuelOrder,
  MarketConfig,
  PlatformSettings,
  SupplierProfile,
  SupportTicket,
  UserAccount,
} from '../types';

interface AdminPortalProps {
  market: MarketConfig;
  currentUser: UserAccount | null;
  authToken: string | null;
  onRequireAdminAuth: () => void;
  onSettingsUpdated: () => void;
}

export function AdminPortal({
  market,
  currentUser,
  authToken,
  onRequireAdminAuth,
  onSettingsUpdated,
}: AdminPortalProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [orders, setOrders] = useState<FuelOrder[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [metrics, setMetrics] = useState({
    totalRevenueUsd: 0,
    totalCommissionUsd: 0,
    activeOrders: 0,
    pendingVerifications: 0,
    fraudFlaggedOrders: 0,
  });

  const [commissionRate, setCommissionRate] = useState(4.0);
  const [baseDeliveryFee, setBaseDeliveryFee] = useState(3.5);
  const [taxRate, setTaxRate] = useState(3.5);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  async function loadOverview() {
    if (!authToken) return;
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    setUsers(data.users || []);
    setSuppliers(data.suppliers || []);
    setOrders(data.orders || []);
    setTickets(data.tickets || []);
    if (data.settings) {
      setSettings(data.settings);
      setCommissionRate(data.settings.commissionRatePercent);
      setBaseDeliveryFee(data.settings.baseDeliveryFeeUsd);
      setTaxRate(data.settings.taxRatePercent);
    }
    if (data.metrics) setMetrics(data.metrics);
  }

  useEffect(() => {
    if (authToken && currentUser?.role === 'admin') {
      void loadOverview();
    }
  }, [authToken, currentUser?.role]);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <Lock className="mx-auto h-10 w-10 text-slate-900" />
        <h2 className="text-xl font-bold text-slate-900">Platform Administration Console</h2>
        <p className="mx-auto max-w-md text-sm text-slate-600">
          Administrator credentials are required to audit fraud risk, verify supplier licenses and hazmat drivers, configure commission rates, and resolve support escalations.
        </p>
        <button
          type="button"
          onClick={onRequireAdminAuth}
          className="rounded-lg bg-[#111318] px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
        >
          Unlock Admin Console
        </button>
      </div>
    );
  }

  async function handleVerify(kind: 'user' | 'supplier', id: string, status: 'approved' | 'suspended') {
    if (!authToken) return;
    const res = await fetch(`/api/admin/verifications/${kind}/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadOverview();
      onSettingsUpdated();
    }
  }

  async function handleSaveCommission(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    setSaveMsg(null);
    const res = await fetch('/api/admin/commission', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        commissionRatePercent: Number(commissionRate),
        baseDeliveryFeeUsd: Number(baseDeliveryFee),
        taxRatePercent: Number(taxRate),
      }),
    });
    if (res.ok) {
      setSaveMsg('Platform commission & fee rules updated.');
      await loadOverview();
      onSettingsUpdated();
    }
  }

  async function resolveTicket(ticketId: string) {
    if (!authToken) return;
    const res = await fetch(`/api/admin/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        status: 'Resolved',
        resolutionNote: 'Reviewed by Operations Admin and cleared for fleet allocation.',
      }),
    });
    if (res.ok) {
      await loadOverview();
    }
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-[#111318] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-orange-400">
            Global Governance, Fraud & Compliance
          </p>
          <h2 className="text-2xl font-bold mt-0.5">Fuel Express Administration</h2>
          <p className="text-xs text-slate-400 mt-1">
            Active Market View: {market.name} ({market.currency}) · Regulatory Baseline:{' '}
            {settings?.emergencyHotline}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3.5 py-2 text-xs font-semibold text-orange-300">
          <ShieldCheck className="h-4 w-4" />
          Admin Session Verified
        </div>
      </div>

      {/* Platform Financial & Risk Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Gross Fuel Volume</p>
          <p className="mt-1 text-xl font-bold text-slate-900 font-mono-tabular">
            {formatMoney(metrics.totalRevenueUsd, market)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Platform Commission</p>
          <p className="mt-1 text-xl font-bold text-orange-600 font-mono-tabular">
            {formatMoney(metrics.totalCommissionUsd, market)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Active Deliveries</p>
          <p className="mt-1 text-xl font-bold text-slate-900 font-mono-tabular">
            {metrics.activeOrders}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending Verifications</p>
          <p className="mt-1 text-xl font-bold text-amber-600 font-mono-tabular">
            {metrics.pendingVerifications}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Fraud Review Flags</p>
          <p className="mt-1 text-xl font-bold text-rose-600 font-mono-tabular">
            {metrics.fraudFlaggedOrders}
          </p>
        </div>
      </div>

      {/* Commission Settings & Verification Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-orange-600" />
            Commission & Fee Controls
          </h3>
          {saveMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> {saveMsg}
            </div>
          )}
          <form onSubmit={handleSaveCommission} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supplier Commission (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={commissionRate}
                onChange={(e) => setCommissionRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base Delivery Fee (USD)
              </label>
              <input
                type="number"
                step="0.1"
                value={baseDeliveryFee}
                onChange={(e) => setBaseDeliveryFee(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Regulatory & Tax Rate (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Apply Financial Rules
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Account, License & Driver Verifications
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-medium">Entity</th>
                  <th className="py-2 font-medium">Role / Authority</th>
                  <th className="py-2 font-medium">License ID</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((sup) => (
                  <tr key={sup.id}>
                    <td className="py-2.5 font-semibold text-slate-900">{sup.name}</td>
                    <td className="py-2.5 text-slate-600">Supplier · {sup.regulatoryAuthority}</td>
                    <td className="py-2.5 font-mono-tabular">{sup.licenseNumber}</td>
                    <td className="py-2.5 font-semibold">
                      <span
                        className={
                          sup.verificationStatus === 'approved'
                            ? 'text-emerald-700'
                            : sup.verificationStatus === 'pending'
                              ? 'text-amber-600'
                              : 'text-rose-700'
                        }
                      >
                        {sup.verificationStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => void handleVerify('supplier', sup.id, 'approved')}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVerify('supplier', sup.id, 'suspended')}
                        className="rounded border border-rose-200 px-2 py-1 font-semibold text-rose-700"
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}

                {users
                  .filter((u) => u.role === 'driver')
                  .map((drv) => (
                    <tr key={drv.id}>
                      <td className="py-2.5 font-semibold text-slate-900">{drv.name}</td>
                      <td className="py-2.5 text-slate-600">
                        Driver · {drv.vehiclePlate || 'Unassigned'}
                      </td>
                      <td className="py-2.5 font-mono-tabular">{drv.licenseNumber || 'Pending'}</td>
                      <td className="py-2.5 font-semibold">
                        <span
                          className={
                            drv.verificationStatus === 'approved'
                              ? 'text-emerald-700'
                              : 'text-amber-600'
                          }
                        >
                          {drv.verificationStatus}
                        </span>
                      </td>
                      <td className="py-2.5 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => void handleVerify('user', drv.id, 'approved')}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerify('user', drv.id, 'suspended')}
                          className="rounded border border-rose-200 px-2 py-1 font-semibold text-rose-700"
                        >
                          Suspend
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Fraud Prevention & Complaints Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-orange-600" />
            Order Audit & Fraud Prevention Ledger
          </h3>
          {orders.map((o) => (
            <div
              key={o.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900 font-mono-tabular">
                  {o.invoiceNumber} · {formatLitres(o.quantityLitres)}
                </p>
                <p className="text-slate-500">
                  {o.customerName} · {o.paymentMethod}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-tabular font-bold text-slate-900">
                  {formatMoney(o.totalUsd, market)}
                </p>
                <p
                  className={
                    o.fraudRiskScore === 'Review'
                      ? 'font-semibold text-rose-600'
                      : 'text-emerald-700'
                  }
                >
                  Risk: {o.fraudRiskScore}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Customer Complaints & Escalations ({tickets.length})
          </h3>
          {tickets.map((t) => (
            <div key={t.id} className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-2">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>
                  {t.subject} ({t.userName})
                </span>
                <span className={t.status === 'Resolved' ? 'text-emerald-700' : 'text-orange-600'}>
                  {t.status}
                </span>
              </div>
              <p className="text-slate-600">{t.message}</p>
              {t.status !== 'Resolved' && (
                <button
                  type="button"
                  onClick={() => void resolveTicket(t.id)}
                  className="rounded-md bg-[#111318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
