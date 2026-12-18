import React, { useEffect, useState } from 'react';
import {
  Building2,
  Cpu,
  Fuel,
  Plus,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { formatLitres, formatMoney, getStatusStyle } from '../lib/format';
import type {
  DeliveryVehicle,
  FuelCategory,
  FuelOrder,
  FuelProduct,
  MarketConfig,
  SupplierProfile,
  UserAccount,
} from '../types';

interface SupplierPortalProps {
  market: MarketConfig;
  currentUser: UserAccount | null;
  authToken: string | null;
  onRequireSupplierAuth: () => void;
  onDataChanged: () => void;
}

interface AiInsights {
  summary?: string;
  restockAlerts?: Array<{ productName: string; urgency: string; recommendation: string }>;
  routeOptimizations?: string[];
}

export function SupplierPortal({
  market,
  currentUser,
  authToken,
  onRequireSupplierAuth,
  onDataChanged,
}: SupplierPortalProps) {
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [products, setProducts] = useState<FuelProduct[]>([]);
  const [vehicles, setVehicles] = useState<DeliveryVehicle[]>([]);
  const [orders, setOrders] = useState<FuelOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiInsights, setAiInsights] = useState<AiInsights | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Add Product form
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<FuelCategory>('diesel');
  const [newProdPrice, setNewProdPrice] = useState(1.15);
  const [newProdStock, setNewProdStock] = useState(40000);

  // Add Vehicle form
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleCapacity, setVehicleCapacity] = useState(15000);

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editStock, setEditStock] = useState<number>(0);

  async function loadDashboard() {
    if (!authToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/suppliers/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setSuppliers(data.suppliers || []);
      setProducts(data.products || []);
      setVehicles(data.vehicles || []);
      setOrders(data.orders || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authToken && (currentUser?.role === 'supplier' || currentUser?.role === 'admin')) {
      void loadDashboard();
    }
  }, [authToken, currentUser?.role]);

  if (!currentUser || (currentUser.role !== 'supplier' && currentUser.role !== 'admin')) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <Building2 className="mx-auto h-10 w-10 text-orange-600" />
        <h2 className="text-xl font-bold text-slate-900">Supplier & Petrol Station Portal</h2>
        <p className="mx-auto max-w-md text-sm text-slate-600">
          Sign in with a licensed fuel supplier account to manage depot tanks, update litre pricing, approve orders, dispatch vehicles, and view financial reports.
        </p>
        <button
          type="button"
          onClick={onRequireSupplierAuth}
          className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Sign In as Licensed Supplier
        </button>
      </div>
    );
  }

  const primarySupplier =
    suppliers.find((s) => s.userId === currentUser.id) || suppliers[0] || null;
  const totalRevenueUsd = suppliers.reduce((acc, s) => acc + s.totalRevenueUsd, 0);

  async function handleSaveInventory(productId: string) {
    if (!authToken) return;
    const res = await fetch(`/api/suppliers/inventory/${productId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        pricePerLitreUsd: Number(editPrice),
        stockLitres: Number(editStock),
      }),
    });
    if (res.ok) {
      setEditingProdId(null);
      await loadDashboard();
      onDataChanged();
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/suppliers/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        supplierId: primarySupplier?.id,
        name: newProdName,
        category: newProdCategory,
        pricePerLitreUsd: Number(newProdPrice),
        stockLitres: Number(newProdStock),
      }),
    });
    if (res.ok) {
      setNewProdName('');
      await loadDashboard();
      onDataChanged();
    }
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/suppliers/vehicles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        supplierId: primarySupplier?.id,
        plateNumber,
        model: vehicleModel,
        capacityLitres: Number(vehicleCapacity),
      }),
    });
    if (res.ok) {
      setPlateNumber('');
      setVehicleModel('');
      await loadDashboard();
    }
  }

  async function handleOrderDecision(orderId: string, status: 'Confirmed' | 'Dispatched' | 'Cancelled') {
    if (!authToken) return;
    const res = await fetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadDashboard();
      onDataChanged();
    }
  }

  async function runPredictiveAi() {
    if (!authToken) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/dispatch-optimize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ marketId: market.id }),
      });
      const data = await res.json();
      if (res.ok && data.insights) {
        setAiInsights(data.insights);
      }
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Depot Header */}
      <div className="rounded-xl border border-slate-200 bg-[#111318] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-orange-400">
            Licensed Supplier & Station Operations
          </p>
          <h2 className="text-2xl font-bold mt-0.5">
            {primarySupplier?.name || currentUser.companyName || currentUser.name}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Permit: {primarySupplier?.licenseNumber || currentUser.licenseNumber || 'Pending'} ·{' '}
            {primarySupplier?.regulatoryAuthority || market.regulatoryBody}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <p className="text-xs text-slate-400">Depot Gross Revenue</p>
            <p className="text-xl font-bold text-orange-400 font-mono-tabular">
              {formatMoney(totalRevenueUsd, market)}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            {primarySupplier?.verified ? 'License Verified' : 'Awaiting Approval'}
          </div>
        </div>
      </div>

      {/* Predictive AI Optimization Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Predictive Inventory & Dispatch Intelligence
              </h3>
              <p className="text-xs text-slate-500">
                Analyzes current tank fill percentages and active orders to flag restock priorities.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void runPredictiveAi()}
            disabled={aiLoading}
            className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {aiLoading ? 'Analyzing Depots...' : 'Run Predictive Forecast'}
          </button>
        </div>

        {aiInsights && (
          <div className="border-t border-slate-200 pt-4 space-y-3 text-xs">
            <p className="text-slate-800 font-medium">{aiInsights.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {aiInsights.restockAlerts?.map((alert, idx) => (
                <div key={idx} className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
                  <div className="flex justify-between font-semibold text-amber-900">
                    <span>{alert.productName}</span>
                    <span>{alert.urgency}</span>
                  </div>
                  <p className="text-amber-800">{alert.recommendation}</p>
                </div>
              ))}
            </div>
            {aiInsights.routeOptimizations && aiInsights.routeOptimizations.length > 0 && (
              <ul className="list-disc pl-5 text-slate-600 space-y-1">
                {aiInsights.routeOptimizations.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Tank Inventory & Price Management */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Fuel className="h-4 w-4 text-orange-600" />
            Fuel Tank Inventory & Pricing ({loading ? 'Syncing...' : `${products.length} grades`})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 font-medium">Fuel Product</th>
                <th className="py-2.5 font-medium">Depot</th>
                <th className="py-2.5 font-medium text-right">Tank Level</th>
                <th className="py-2.5 font-medium text-right">Unit Price ({market.currency})</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => {
                const fillPct = Math.round((p.stockLitres / p.tankCapacityLitres) * 100);
                const isEditing = editingProdId === p.id;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.octaneOrGrade}</p>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">{p.supplierName}</td>
                    <td className="py-3 text-right font-mono-tabular">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editStock}
                          onChange={(e) => setEditStock(Number(e.target.value))}
                          className="w-28 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                        />
                      ) : (
                        <div>
                          <span className="font-semibold text-slate-900">
                            {formatLitres(p.stockLitres)}
                          </span>
                          <span className="text-xs text-slate-500 ml-1.5">({fillPct}%)</span>
                          <div className="ml-auto mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full ${
                                fillPct < 25 ? 'bg-rose-600' : 'bg-orange-500'
                              }`}
                              style={{ width: `${Math.min(100, fillPct)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-right font-mono-tabular">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          value={editPrice}
                          onChange={(e) => setEditPrice(Number(e.target.value))}
                          className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                        />
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {formatMoney(p.pricePerLitreUsd, market)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSaveInventory(p.id)}
                            className="rounded-md bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProdId(null)}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProdId(p.id);
                            setEditPrice(p.pricePerLitreUsd);
                            setEditStock(p.stockLitres);
                          }}
                          className="rounded-md border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:border-orange-400"
                        >
                          Edit Price / Stock
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Quick Add Fuel Product */}
        <form
          onSubmit={handleAddProduct}
          className="grid grid-cols-1 sm:grid-cols-5 gap-3 border-t border-slate-200 pt-4"
        >
          <input
            type="text"
            required
            value={newProdName}
            onChange={(e) => setNewProdName(e.target.value)}
            placeholder="New fuel product name"
            className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={newProdCategory}
            onChange={(e) => setNewProdCategory(e.target.value as FuelCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="petrol">Petrol</option>
            <option value="diesel">Diesel</option>
            <option value="bulk_diesel">Bulk Diesel</option>
            <option value="kerosene">Kerosene</option>
          </select>
          <input
            type="number"
            step="0.01"
            required
            value={newProdPrice}
            onChange={(e) => setNewProdPrice(Number(e.target.value))}
            placeholder="USD / L"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111318] px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600"
          >
            <Plus className="h-3.5 w-3.5" /> Add Product
          </button>
        </form>
      </div>

      {/* Incoming Customer Orders & Tanker Fleet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Incoming Station Orders ({orders.length})
          </h3>
          <div className="space-y-3">
            {orders.map((ord) => {
              const style = getStatusStyle(ord.status);
              return (
                <div
                  key={ord.id}
                  className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono-tabular font-semibold">{ord.invoiceNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${style.text}`}>{ord.status}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {ord.productName} ({formatLitres(ord.quantityLitres)})
                    </p>
                    <p className="text-xs text-slate-500">
                      {ord.customerName} · {ord.deliveryAddress}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-sm font-bold text-slate-900 mr-2">
                      {formatMoney(ord.subtotalUsd, market)}
                    </span>
                    {ord.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleOrderDecision(ord.id, 'Confirmed')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOrderDecision(ord.id, 'Cancelled')}
                          className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ord.status === 'Confirmed' && (
                      <button
                        type="button"
                        onClick={() => void handleOrderDecision(ord.id, 'Dispatched')}
                        className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Dispatch Tanker
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Truck className="h-4 w-4 text-orange-600" />
            Delivery Tanker Fleet ({vehicles.length})
          </h3>
          <div className="space-y-3">
            {vehicles.map((v) => (
              <div key={v.id} className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-1">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span className="font-mono-tabular">{v.plateNumber}</span>
                  <span className="text-orange-600">{v.status}</span>
                </div>
                <p className="text-slate-600">
                  {v.model} · {formatLitres(v.capacityLitres)}
                </p>
                <p className="text-slate-500">
                  Hazmat Inspection: {v.safetyInspectionStatus} (Exp: {v.hazmatCertExpiry})
                </p>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddVehicle} className="border-t border-slate-200 pt-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">Register Compliant Tanker</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="Plate (e.g. RAH 890 C)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                required
                value={vehicleCapacity}
                onChange={(e) => setVehicleCapacity(Number(e.target.value))}
                placeholder="Litres"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <input
              type="text"
              required
              value={vehicleModel}
              onChange={(e) => setVehicleModel(e.target.value)}
              placeholder="Truck model (e.g. Isuzu FVZ Tanker)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#111318] px-3 py-2 text-xs font-semibold text-white hover:bg-orange-600"
            >
              Add Vehicle to Fleet
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
