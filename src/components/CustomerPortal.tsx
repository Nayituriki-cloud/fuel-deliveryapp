import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  LocateFixed,
  MapPin,
  MessageSquarePlus,
  Receipt,
  Star,
  Truck,
} from 'lucide-react';
import { formatLitres, formatMoney, getStatusStyle, PAYMENT_LABELS } from '../lib/format';
import type {
  FuelCategory,
  FuelOrder,
  FuelProduct,
  LatLng,
  MarketConfig,
  PaymentMethod,
  PlatformSettings,
  SupplierProfile,
  SupportTicket,
  UserAccount,
} from '../types';
import { AddressAutocompleteInput, LiveFuelMap } from './LiveFuelMap';

interface CustomerPortalProps {
  market: MarketConfig;
  products: FuelProduct[];
  suppliers: SupplierProfile[];
  orders: FuelOrder[];
  tickets: SupportTicket[];
  settings: PlatformSettings;
  publicStats: {
    activeDepots: number;
    verifiedDrivers: number;
    litresDelivered: number;
    avgDispatchMins: number;
  };
  currentUser: UserAccount | null;
  authToken: string | null;
  onRequireAuth: () => void;
  onOrderCreated: (order: FuelOrder) => void;
  onOrderUpdated: (order: FuelOrder) => void;
  onTrackOrder: (order: FuelOrder) => void;
  onOpenInvoice: (order: FuelOrder) => void;
  onTicketCreated: (ticket: SupportTicket) => void;
  onProfileUpdated: (user: UserAccount) => void;
}

export function CustomerPortal({
  market,
  products,
  suppliers,
  orders,
  tickets,
  settings,
  publicStats,
  currentUser,
  authToken,
  onRequireAuth,
  onOrderCreated,
  onOrderUpdated,
  onTrackOrder,
  onOpenInvoice,
  onTicketCreated,
  onProfileUpdated,
}: CustomerPortalProps) {
  const orderSectionRef = useRef<HTMLDivElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | FuelCategory>('all');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [quantityLitres, setQuantityLitres] = useState<number>(50);
  const [deliveryAddress, setDeliveryAddress] = useState<string>(
    currentUser?.deliveryAddress || market.hubCities[0]?.name || ''
  );
  const [deliveryLocation, setDeliveryLocation] = useState<LatLng>(
    currentUser?.location || market.center
  );
  const [scheduleType, setScheduleType] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledFor, setScheduledFor] = useState<string>('Tomorrow 08:30 AM');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    market.supportedPayments[0] || 'mtn_momo'
  );
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Profile & Support sub-tabs
  const [customerSubTab, setCustomerSubTab] = useState<'orders' | 'profile' | 'support'>('orders');
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');

  // Profile form state
  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileAddress, setProfileAddress] = useState(currentUser?.deliveryAddress || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Support ticket state
  const [ticketCategory, setTicketCategory] = useState('Delivery Delay');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketOrderId, setTicketOrderId] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  const visibleProducts = useMemo(() => {
    if (categoryFilter === 'all') return products;
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter]);

  const activeProduct =
    products.find((p) => p.id === selectedProductId) || visibleProducts[0] || products[0];

  const estimatedPricing = useMemo(() => {
    if (!activeProduct) {
      return { subtotalUsd: 0, deliveryUsd: 0, taxUsd: 0, totalUsd: 0 };
    }
    const qty = Math.max(activeProduct.minOrderLitres, quantityLitres || activeProduct.minOrderLitres);
    const subtotalUsd = qty * activeProduct.pricePerLitreUsd;
    const deliveryUsd = activeProduct.deliveryFeeUsd;
    const taxUsd = (subtotalUsd * settings.taxRatePercent) / 100;
    return {
      subtotalUsd,
      deliveryUsd,
      taxUsd,
      totalUsd: subtotalUsd + deliveryUsd + taxUsd,
    };
  }, [activeProduct, quantityLitres, settings.taxRatePercent]);

  function selectProductForOrder(product: FuelProduct) {
    setSelectedProductId(product.id);
    if (quantityLitres < product.minOrderLitres) {
      setQuantityLitres(product.minOrderLitres);
    }
    orderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleUseBrowserGps() {
    if (!navigator.geolocation) {
      setOrderFeedback({ type: 'error', message: 'Browser GPS is not available on this device.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setDeliveryLocation(coords);
        setDeliveryAddress(`GPS Pin (${coords.lat}, ${coords.lng})`);
        setOrderFeedback({
          type: 'success',
          message: 'Current GPS coordinates captured for delivery.',
        });
      },
      () => {
        setOrderFeedback({
          type: 'error',
          message: 'Location permission was declined. Pick a hub or type your address.',
        });
      }
    );
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !currentUser) {
      onRequireAuth();
      return;
    }
    if (!activeProduct) return;

    setOrderSubmitting(true);
    setOrderFeedback(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          productId: activeProduct.id,
          quantityLitres: Number(quantityLitres),
          deliveryAddress,
          deliveryLocation,
          scheduleType,
          scheduledFor: scheduleType === 'scheduled' ? scheduledFor : undefined,
          paymentMethod,
          marketId: market.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to place order.');
      onOrderCreated(data.order);
      setOrderFeedback({
        type: 'success',
        message: `Order ${data.order.invoiceNumber} confirmed (${data.order.transactionRef}). Tanker dispatch initialized.`,
      });
    } catch (err: unknown) {
      setOrderFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Order failed.',
      });
    } finally {
      setOrderSubmitting(false);
    }
  }

  async function handleCancelOrder(orderId: string) {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: 'Cancelled', note: 'Cancelled by customer.' }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        onOrderUpdated(data.order);
      }
    } catch {
      // handled silently
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !reviewOrderId) return;
    try {
      const res = await fetch(`/api/orders/${reviewOrderId}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        onOrderUpdated(data.order);
        setReviewOrderId(null);
        setReviewComment('');
      }
    } catch {
      // ignore
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: profileName,
          phone: profilePhone,
          deliveryAddress: profileAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile.');
      onProfileUpdated(data.user);
      setProfileMsg('Profile saved.');
    } catch (err: unknown) {
      setProfileMsg(err instanceof Error ? err.message : 'Update error.');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setTicketSubmitting(true);
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          category: ticketCategory,
          subject: ticketSubject,
          message: ticketMessage,
          orderId: ticketOrderId || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ticket) {
        onTicketCreated(data.ticket);
        setTicketSubject('');
        setTicketMessage('');
      }
    } finally {
      setTicketSubmitting(false);
    }
  }

  return (
    <div className="space-y-12">
      {/* Hero Split */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-[#111318] text-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <p className="text-xs font-semibold tracking-wide text-orange-400">
                Licensed Petroleum Delivery · {market.name} · {market.regulatoryBody}
              </p>
              <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-balance">
                Fuel at your doorstep.
              </h1>
              <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
                Order certified petrol, ultra-low sulfur diesel, and bulk commercial fuel directly from licensed stations. Track every metered tanker in real time with digital invoicing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  orderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0"
              >
                Order Fuel Now
              </button>
              <span className="text-xs text-slate-400">
                Instant MoMo, Card & Corporate Net-30
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[380px] bg-gradient-to-br from-slate-800 to-slate-950">
            <img
              src="/src/assets/images/hero_fuel_tanker_1796441001113.jpg"
              alt="Fuel Express mobile petroleum delivery tanker arriving at logistics hub"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111318]/80 via-[#111318]/20 to-transparent lg:bg-gradient-to-r lg:from-[#111318] lg:via-transparent lg:to-transparent" />
          </div>
        </div>
      </section>

      {/* 4-Column Full-Width KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Average Dispatch ETA</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
            {publicStats.avgDispatchMins} min
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Licensed Depots</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
            {publicStats.activeDepots}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Certified Tanker Drivers</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
            {publicStats.verifiedDrivers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Metered Fuel Delivered</p>
          <p className="mt-1 text-2xl font-bold text-orange-600 font-mono-tabular">
            {formatLitres(publicStats.litresDelivered)}
          </p>
        </div>
      </section>

      {/* Fuel Products Catalog */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Certified Petroleum Products
            </h2>
            <p className="text-sm text-slate-600">
              Compare live depot stock, calibrated unit prices, and delivery fees in {market.currency}.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 overflow-x-auto">
            {(
              [
                ['all', 'All Fuels'],
                ['petrol', 'Petrol'],
                ['diesel', 'Diesel'],
                ['bulk_diesel', 'Bulk Fleet'],
                ['kerosene', 'Kerosene'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCategoryFilter(val)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleProducts.map((product) => {
            const isSelected = activeProduct?.id === product.id;
            const supplier = suppliers.find((s) => s.id === product.supplierId);
            return (
              <article
                key={product.id}
                className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
                  isSelected ? 'border-orange-500 ring-2 ring-orange-500/15' : 'border-slate-200'
                }`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{product.octaneOrGrade}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{formatLitres(product.stockLitres)} in tank</span>
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">{product.name}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{product.description}</p>
                    <p className="text-xs text-slate-500 pt-1">
                      Supplier: <strong className="text-slate-800">{product.supplierName}</strong>
                      {supplier ? ` · ★ ${supplier.rating}` : ''}
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xl font-bold text-slate-900 font-mono-tabular">
                        {formatMoney(product.pricePerLitreUsd, market)}
                        <span className="text-xs font-normal text-slate-500"> / L</span>
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-tabular">
                        Min {formatLitres(product.minOrderLitres)} · Fee{' '}
                        {formatMoney(product.deliveryFeeUsd, market)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectProductForOrder(product)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-orange-600 text-white'
                          : 'bg-[#111318] text-white hover:bg-orange-600'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Order Fuel'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Online Fuel Ordering & Checkout */}
      <section
        ref={orderSectionRef}
        className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
      >
        <div className="border-b border-slate-200 bg-[#111318] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Online Fuel Ordering & Dispatch</h2>
            <p className="text-xs text-slate-400">
              Select volume in litres, pin GPS delivery site, and confirm payment for automated tanker allocation.
            </p>
          </div>
          {!currentUser && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Sign In to Place Order
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form onSubmit={handleSubmitOrder} className="lg:col-span-7 p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-200">
            {orderFeedback && (
              <div
                className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                  orderFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {orderFeedback.message}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Fuel Grade & Supplier
                </label>
                <select
                  value={activeProduct?.id || ''}
                  onChange={(e) => {
                    const next = products.find((p) => p.id === e.target.value);
                    if (next) {
                      setSelectedProductId(next.id);
                      if (quantityLitres < next.minOrderLitres) {
                        setQuantityLitres(next.minOrderLitres);
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.supplierName} ({formatMoney(p.pricePerLitreUsd, market)}/L)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quantity (Litres)
                </label>
                <input
                  type="number"
                  min={activeProduct?.minOrderLitres || 10}
                  max={activeProduct?.maxOrderLitres || 50000}
                  value={quantityLitres}
                  onChange={(e) => setQuantityLitres(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular focus:border-orange-500 focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[25, 50, 200, 1000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuantityLitres(preset)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-mono-tabular font-medium text-slate-700 hover:border-orange-400 hover:text-orange-700"
                    >
                      {preset.toLocaleString()} L
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Delivery Address & GPS Coordinates
                </label>
                <button
                  type="button"
                  onClick={handleUseBrowserGps}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  <LocateFixed className="h-3.5 w-3.5" /> Use Current GPS
                </button>
              </div>

              <AddressAutocompleteInput
                value={deliveryAddress}
                onChange={setDeliveryAddress}
                onPlacePicked={(addr, coords) => {
                  setDeliveryAddress(addr);
                  setDeliveryLocation(coords);
                }}
                regionCode={market.regionCode}
              />

              <div className="flex flex-wrap gap-1.5 pt-1">
                {market.hubCities.map((hub) => (
                  <button
                    key={hub.name}
                    type="button"
                    onClick={() => {
                      setDeliveryAddress(hub.name);
                      setDeliveryLocation({ lat: hub.lat, lng: hub.lng });
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-orange-400 hover:text-slate-900"
                  >
                    {hub.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Delivery Schedule
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleType('immediate')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      scheduleType === 'immediate'
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    Immediate (~18 min)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('scheduled')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      scheduleType === 'scheduled'
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    Schedule Window
                  </button>
                </div>
                {scheduleType === 'scheduled' && (
                  <input
                    type="text"
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    placeholder="e.g. Tomorrow 06:30 AM"
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Gateway
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
                >
                  {market.supportedPayments.map((pm) => (
                    <option key={pm} value={pm}>
                      {PAYMENT_LABELS[pm].label} — {PAYMENT_LABELS[pm].detail}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs font-mono-tabular">
              <div className="flex justify-between text-slate-600">
                <span>
                  Fuel ({formatLitres(quantityLitres || 0)} ×{' '}
                  {activeProduct ? formatMoney(activeProduct.pricePerLitreUsd, market) : '--'})
                </span>
                <span>{formatMoney(estimatedPricing.subtotalUsd, market)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tanker Delivery & Metering</span>
                <span>{formatMoney(estimatedPricing.deliveryUsd, market)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Regulatory & VAT ({settings.taxRatePercent}%)</span>
                <span>{formatMoney(estimatedPricing.taxUsd, market)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Total Payable</span>
                <span className="text-orange-600">
                  {formatMoney(estimatedPricing.totalUsd, market)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={orderSubmitting}
              className="w-full rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {orderSubmitting
                ? 'Confirming Payment & Dispatching Tanker...'
                : currentUser
                  ? 'Confirm & Dispatch Fuel Order'
                  : 'Sign In & Confirm Order'}
            </button>
          </form>

          <div className="lg:col-span-5 p-6 flex flex-col justify-between space-y-4 bg-slate-50">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Click Map to Pin Exact Drop-Off Location
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                Selected Coordinates: {deliveryLocation.lat.toFixed(5)}, {deliveryLocation.lng.toFixed(5)}
              </p>
            </div>
            <LiveFuelMap
              market={market}
              suppliers={suppliers}
              activeOrder={null}
              selectedDeliveryPin={deliveryLocation}
              onMapPickLocation={(coords) => {
                setDeliveryLocation(coords);
                setDeliveryAddress(`Pinned Site (${coords.lat}, ${coords.lng})`);
              }}
              heightClassName="h-[340px]"
            />
          </div>
        </div>
      </section>

      {/* Customer Orders, Profile & Support */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['orders', 'Order History & Invoices'],
                ['profile', 'Personal Profile'],
                ['support', 'Customer Support'],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCustomerSubTab(tab)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  customerSubTab === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500">
            {currentUser
              ? `Signed in as ${currentUser.name}`
              : 'Sign in to view your orders, invoices, and support tickets'}
          </span>
        </div>

        <div className="p-6">
          {!currentUser ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Sign in or create a customer account to view live order timelines, digital invoices, and support tickets.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-lg bg-[#111318] px-5 py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
              >
                Open Account Sign-In
              </button>
            </div>
          ) : customerSubTab === 'orders' ? (
            orders.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">No fuel orders yet</p>
                <p className="text-xs text-slate-500">
                  Place your first fuel order above to track live delivery and view digital receipts.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const style = getStatusStyle(order.status);
                  return (
                    <div
                      key={order.id}
                      className="rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-tabular font-semibold text-slate-900">
                            {order.invoiceNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${style.text}`}>{order.status}</span>
                          <span aria-hidden="true">·</span>
                          <span>{PAYMENT_LABELS[order.paymentMethod].label}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{order.transactionRef}</span>
                        </div>
                        <h4 className="text-base font-semibold text-slate-900">
                          {order.productName} —{' '}
                          <span className="font-mono-tabular">
                            {formatLitres(order.quantityLitres)}
                          </span>
                        </h4>
                        <p className="text-xs text-slate-600 flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {order.deliveryAddress} · {order.supplierName}
                        </p>
                        {order.driverName && (
                          <p className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Truck className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                            Driver: {order.driverName} ({order.vehiclePlate}) ·{' '}
                            {order.status === 'Delivered'
                              ? 'Delivery Verified'
                              : `ETA ${order.etaMinutes} min`}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                        <div className="mr-2 text-left lg:text-right">
                          <p className="text-base font-bold text-slate-900 font-mono-tabular">
                            {formatMoney(order.totalUsd, market)}
                          </p>
                          <p className="text-[11px] text-slate-500">{order.paymentStatus}</p>
                        </div>

                        {!['Delivered', 'Cancelled'].includes(order.status) && (
                          <button
                            type="button"
                            onClick={() => onTrackOrder(order)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Track Live GPS
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenInvoice(order)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Invoice
                        </button>

                        {order.status === 'Delivered' && !order.rating && (
                          <button
                            type="button"
                            onClick={() => setReviewOrderId(order.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <Star className="h-3.5 w-3.5" />
                            Rate Delivery
                          </button>
                        )}

                        {order.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => void handleCancelOrder(order.id)}
                            className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {reviewOrderId && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      Submit Supplier & Driver Rating
                    </p>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                            reviewRating >= star
                              ? 'bg-amber-500 text-white'
                              : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          {star} ★
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share feedback on delivery punctuality and metered volume..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        Save Review
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewOrderId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )
          ) : customerSubTab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="max-w-xl space-y-4">
              {profileMsg && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  {profileMsg}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Delivery Address
                </label>
                <input
                  type="text"
                  value={profileAddress}
                  onChange={(e) => setProfileAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={profileSaving}
                className="rounded-lg bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                {profileSaving ? 'Saving...' : 'Update Profile'}
              </button>
            </form>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleCreateTicket} className="space-y-3.5">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <MessageSquarePlus className="h-4 w-4 text-orange-600" />
                  Submit Customer Support or Safety Report
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option>Delivery Delay</option>
                    <option>Billing & MoMo</option>
                    <option>Safety & Spill Protocol</option>
                    <option>Account Verification</option>
                  </select>
                  <input
                    type="text"
                    value={ticketOrderId}
                    onChange={(e) => setTicketOrderId(e.target.value)}
                    placeholder="Order ID (optional)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={3}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Describe your request or delivery issue..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={ticketSubmitting}
                  className="rounded-lg bg-[#111318] px-4 py-2 text-xs font-semibold text-white hover:bg-orange-600"
                >
                  {ticketSubmitting ? 'Submitting...' : 'Send Support Ticket'}
                </button>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-500" />
                  Your Support Tickets
                </h3>
                {tickets.length === 0 ? (
                  <p className="text-xs text-slate-500">No support tickets filed yet.</p>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{t.subject}</span>
                        <span className="text-orange-600">{t.status}</span>
                      </div>
                      <p className="text-slate-600">{t.message}</p>
                      {t.resolutionNote && (
                        <p className="text-emerald-700 font-medium pt-1">
                          Resolution: {t.resolutionNote}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
