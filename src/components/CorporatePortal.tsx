import React, { useEffect, useState } from 'react';
import { Briefcase, Plus, Receipt, Truck } from 'lucide-react';
import { formatLitres, formatMoney } from '../lib/format';
import type { FleetVehicle, FuelCategory, FuelOrder, MarketConfig, UserAccount } from '../types';

interface CorporatePortalProps {
  market: MarketConfig;
  currentUser: UserAccount | null;
  authToken: string | null;
  onRequireCorporateAuth: () => void;
  onOpenBulkOrder: () => void;
  onOpenInvoice: (order: FuelOrder) => void;
}

export function CorporatePortal({
  market,
  currentUser,
  authToken,
  onRequireCorporateAuth,
  onOpenBulkOrder,
  onOpenInvoice,
}: CorporatePortalProps) {
  const [fleet, setFleet] = useState<FleetVehicle[]>([]);
  const [orders, setOrders] = useState<FuelOrder[]>([]);
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [fuelCategory, setFuelCategory] = useState<FuelCategory>('diesel');
  const [monthlyLimitLitres, setMonthlyLimitLitres] = useState(3000);
  const [assignedDriver, setAssignedDriver] = useState('');

  async function loadCorporate() {
    if (!authToken) return;
    const res = await fetch('/api/corporate/dashboard', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    setFleet(data.fleet || []);
    setOrders(data.orders || []);
  }

  useEffect(() => {
    if (authToken && (currentUser?.role === 'corporate' || currentUser?.role === 'admin')) {
      void loadCorporate();
    }
  }, [authToken, currentUser?.role]);

  if (!currentUser || (currentUser.role !== 'corporate' && currentUser.role !== 'admin')) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <Briefcase className="mx-auto h-10 w-10 text-orange-600" />
        <h2 className="text-xl font-bold text-slate-900">
          Business, Fleet & Bulk Fuel Supply Portal
        </h2>
        <p className="mx-auto max-w-lg text-sm text-slate-600">
          Designed for transport operators, taxi & bus fleets, construction companies, factories, agriculture, and government institutions. Sign in to manage fleet allowances, bulk fuel orders, and Net-30 monthly invoices.
        </p>
        <button
          type="button"
          onClick={onRequireCorporateAuth}
          className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Sign In as Corporate Fleet Account
        </button>
      </div>
    );
  }

  const totalMonthlyLimit = fleet.reduce((a, v) => a + v.monthlyLimitLitres, 0);
  const totalConsumed = fleet.reduce((a, v) => a + v.consumedThisMonthLitres, 0);
  const totalCorpSpendUsd = orders.reduce((a, o) => a + o.totalUsd, 0);

  async function handleAddFleetVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/corporate/vehicles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        plateNumber,
        vehicleType,
        fuelCategory,
        monthlyLimitLitres: Number(monthlyLimitLitres),
        assignedDriver,
      }),
    });
    if (res.ok) {
      setPlateNumber('');
      setVehicleType('');
      setAssignedDriver('');
      await loadCorporate();
    }
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-[#111318] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-orange-400">
            Corporate Contract & Fleet Operations · {currentUser.corporateSector || 'Commercial'}
          </p>
          <h2 className="text-2xl font-bold mt-0.5">
            {currentUser.companyName || currentUser.name}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Net-30 Corporate Billing · Bulk Tanker Allocation · Consolidated Consumption Reports
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBulkOrder}
          className="rounded-lg bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-700"
        >
          Order Bulk Fleet Fuel
        </button>
      </div>

      {/* Corporate KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Registered Fleet Units</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">{fleet.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Monthly Fuel Utilization</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
            {formatLitres(totalConsumed)}{' '}
            <span className="text-xs font-normal text-slate-500">
              / {formatLitres(totalMonthlyLimit)}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Monthly Statement Total</p>
          <p className="mt-1 text-2xl font-bold text-orange-600 font-mono-tabular">
            {formatMoney(totalCorpSpendUsd, market)}
          </p>
        </div>
      </div>

      {/* Fleet Registry + Consumption */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Truck className="h-4 w-4 text-orange-600" />
            Fleet Vehicles & Fuel Consumption Limits
          </h3>
          <div className="space-y-3">
            {fleet.map((v) => {
              const pct = Math.min(
                100,
                Math.round((v.consumedThisMonthLitres / Math.max(1, v.monthlyLimitLitres)) * 100)
              );
              return (
                <div key={v.id} className="rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular font-bold text-slate-900">
                      {v.plateNumber} · {v.vehicleType}
                    </span>
                    <span className="text-slate-600">Driver: {v.assignedDriver}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600 font-mono-tabular">
                    <span>
                      Consumed: {formatLitres(v.consumedThisMonthLitres)} /{' '}
                      {formatLitres(v.monthlyLimitLitres)}
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full ${pct > 85 ? 'bg-amber-500' : 'bg-orange-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Add Fleet Vehicle</h3>
          <form onSubmit={handleAddFleetVehicle} className="space-y-3">
            <input
              type="text"
              required
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              placeholder="Plate Number (e.g. RAF 908 K)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              placeholder="Vehicle Type (e.g. Excavator / Coaster Bus)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={fuelCategory}
                onChange={(e) => setFuelCategory(e.target.value as FuelCategory)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="diesel">Diesel</option>
                <option value="petrol">Petrol</option>
                <option value="bulk_diesel">Bulk Diesel</option>
              </select>
              <input
                type="number"
                required
                min={100}
                value={monthlyLimitLitres}
                onChange={(e) => setMonthlyLimitLitres(Number(e.target.value))}
                placeholder="Monthly Litres"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <input
              type="text"
              required
              value={assignedDriver}
              onChange={(e) => setAssignedDriver(e.target.value)}
              placeholder="Assigned Driver Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#111318] px-4 py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
            >
              <Plus className="h-4 w-4" /> Register Fleet Asset
            </button>
          </form>
        </div>
      </div>

      {/* Corporate Monthly Invoices */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Consolidated Corporate Orders & Monthly Invoices
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 font-medium">Invoice</th>
                <th className="py-2.5 font-medium">Product</th>
                <th className="py-2.5 font-medium text-right">Volume</th>
                <th className="py-2.5 font-medium text-right">Amount</th>
                <th className="py-2.5 font-medium text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-tabular">
              {orders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-3 font-semibold text-slate-900">{ord.invoiceNumber}</td>
                  <td className="py-3 font-sans text-slate-700">{ord.productName}</td>
                  <td className="py-3 text-right">{formatLitres(ord.quantityLitres)}</td>
                  <td className="py-3 text-right font-semibold">
                    {formatMoney(ord.totalUsd, market)}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(ord)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-sans text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Receipt className="h-3.5 w-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
