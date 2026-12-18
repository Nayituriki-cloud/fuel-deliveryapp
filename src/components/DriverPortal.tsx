import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Navigation,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { formatLitres, formatMoney, getStatusStyle } from '../lib/format';
import type { FuelOrder, MarketConfig, OrderStatus, SupplierProfile, UserAccount } from '../types';
import { LiveFuelMap } from './LiveFuelMap';

interface DriverPortalProps {
  market: MarketConfig;
  suppliers: SupplierProfile[];
  orders: FuelOrder[];
  currentUser: UserAccount | null;
  authToken: string | null;
  onOrderUpdated: (order: FuelOrder) => void;
  onRequireDriverAuth: () => void;
}

const NEXT_STATUS_MAP: Partial<Record<OrderStatus, OrderStatus>> = {
  Pending: 'Confirmed',
  Confirmed: 'Preparing',
  Preparing: 'Dispatched',
  Dispatched: 'On the Way',
};

export function DriverPortal({
  market,
  suppliers,
  orders,
  currentUser,
  authToken,
  onOrderUpdated,
  onRequireDriverAuth,
}: DriverPortalProps) {
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [epodOrder, setEpodOrder] = useState<FuelOrder | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [verificationCode, setVerificationCode] = useState('FX-9410');
  const [meteredLitres, setMeteredLitres] = useState<number>(0);
  const [groundingWireVerified, setGroundingWireVerified] = useState(false);
  const [fireExtinguisherChecked, setFireExtinguisherChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!currentUser || (currentUser.role !== 'driver' && currentUser.role !== 'admin')) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <Truck className="mx-auto h-10 w-10 text-orange-600" />
        <h2 className="text-xl font-bold text-slate-900">Driver Dispatch & e-POD Portal</h2>
        <p className="mx-auto max-w-md text-sm text-slate-600">
          Sign in with a verified Fuel Express hazmat driver account to manage assigned deliveries, broadcast live GPS coordinates, and capture electronic proof of delivery.
        </p>
        <button
          type="button"
          onClick={onRequireDriverAuth}
          className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Sign In as Verified Driver
        </button>
      </div>
    );
  }

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;

  async function advanceOrderStatus(order: FuelOrder, nextStatus: OrderStatus) {
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update status.');
      onOrderUpdated(data.order);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function sendGpsPing(order: FuelOrder, useDeviceGps: boolean) {
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);

    if (useDeviceGps && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await fetch(`/api/orders/${order.id}/location`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${authToken}`,
              },
              body: JSON.stringify({
                lat: Number(pos.coords.latitude.toFixed(6)),
                lng: Number(pos.coords.longitude.toFixed(6)),
              }),
            });
            const data = await res.json();
            if (res.ok && data.order) onOrderUpdated(data.order);
          } finally {
            setBusy(false);
          }
        },
        async () => {
          setErrorMsg('Device GPS unavailable; advancing route simulation step instead.');
          setBusy(false);
        }
      );
      return;
    }

    try {
      const res = await fetch(`/api/orders/${order.id}/location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ advanceStep: true }),
      });
      const data = await res.json();
      if (res.ok && data.order) onOrderUpdated(data.order);
    } finally {
      setBusy(false);
    }
  }

  async function submitEpod(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !epodOrder) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${epodOrder.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          status: 'Delivered',
          note: `Metered delivery (${meteredLitres} L) confirmed with e-POD.`,
          proofOfDelivery: {
            recipientName,
            verificationCode,
            meteredLitres: Number(meteredLitres),
            groundingWireVerified,
            fireExtinguisherChecked,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not complete e-POD.');
      onOrderUpdated(data.order);
      setEpodOrder(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'e-POD verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Driver Verification Header */}
      <div className="rounded-xl border border-slate-200 bg-[#111318] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-orange-400">
            Driver Telemetry & Delivery Management
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">{currentUser.name}</h2>
          <p className="text-xs text-slate-400 mt-1">
            Hazmat License: {currentUser.licenseNumber || 'Pending'} · Tanker Plate:{' '}
            {currentUser.vehiclePlate || 'Unassigned'} · Capacity:{' '}
            {formatLitres(currentUser.tankCapacityLitres || 12000)}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          {currentUser.verified ? 'Hazmat Verified & Active' : 'Verification Pending Admin Review'}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assigned Deliveries Queue */}
        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Assigned Fuel Deliveries ({orders.length})
          </h3>
          {orders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              No active dispatches assigned right now.
            </div>
          ) : (
            orders.map((order) => {
              const style = getStatusStyle(order.status);
              const nextStatus = NEXT_STATUS_MAP[order.status];
              const isSelected = activeOrder?.id === order.id;

              return (
                <div
                  key={order.id}
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`cursor-pointer rounded-xl border bg-white p-4 space-y-3 transition-colors ${
                    isSelected ? 'border-orange-500 ring-2 ring-orange-500/15' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {order.invoiceNumber}
                    </span>
                    <span className={`font-semibold ${style.text}`}>{order.status}</span>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {order.productName} ·{' '}
                      <span className="font-mono-tabular">
                        {formatLitres(order.quantityLitres)}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{order.deliveryAddress}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Customer: {order.customerName} · {formatMoney(order.totalUsd, market)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={`tel:${order.customerPhone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Customer
                    </a>

                    {!['Delivered', 'Cancelled'].includes(order.status) && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void sendGpsPing(order, false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                        >
                          <Navigation className="h-3.5 w-3.5" /> Move Along Route
                        </button>

                        {nextStatus && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void advanceOrderStatus(order, nextStatus);
                            }}
                            className="rounded-lg bg-[#111318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            Mark {nextStatus}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEpodOrder(order);
                            setRecipientName(order.customerName);
                            setMeteredLitres(order.quantityLitres);
                            setGroundingWireVerified(false);
                            setFireExtinguisherChecked(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" /> Complete e-POD
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Live Driver GPS Map */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Turn-by-Turn GPS Route & Tanker Telemetry
            </h3>
            {activeOrder && !['Delivered', 'Cancelled'].includes(activeOrder.status) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendGpsPing(activeOrder, true)}
                className="text-xs font-semibold text-orange-600 hover:underline"
              >
                Broadcast Device GPS
              </button>
            )}
          </div>
          <LiveFuelMap
            market={market}
            suppliers={suppliers}
            activeOrder={activeOrder}
            heightClassName="h-[460px]"
          />
        </div>
      </div>

      {/* Electronic Proof of Delivery Modal */}
      {epodOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitEpod}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-slate-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <h3 className="text-lg font-bold">Electronic Proof of Delivery</h3>
            </div>
            <p className="text-xs text-slate-600">
              Confirm metered volume and on-site hazmat safety protocols for{' '}
              <strong className="font-mono-tabular">{epodOrder.invoiceNumber}</strong>.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recipient Full Name
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Metered Litres
                </label>
                <input
                  type="number"
                  required
                  value={meteredLitres}
                  onChange={(e) => setMeteredLitres(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer OTP Code
                </label>
                <input
                  type="text"
                  required
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={groundingWireVerified}
                onChange={(e) => setGroundingWireVerified(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-orange-600"
              />
              <span>Static grounding clamp securely bonded prior to fuel transfer.</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={fireExtinguisherChecked}
                onChange={(e) => setFireExtinguisherChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-orange-600"
              />
              <span>9 kg ABC fire extinguisher staged and 15 m no-ignition zone verified.</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEpodOrder(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !groundingWireVerified || !fireExtinguisherChecked}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Confirm Metered Delivery
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
