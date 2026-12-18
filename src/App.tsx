import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { Bot, CheckCircle2, Globe2, LogOut, MapPin, Truck } from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { AiConciergeDrawer } from './components/AiConciergeDrawer';
import { AuthModal } from './components/AuthModal';
import { CorporatePortal } from './components/CorporatePortal';
import { CustomerPortal } from './components/CustomerPortal';
import { DriverPortal } from './components/DriverPortal';
import { LiveFuelMap } from './components/LiveFuelMap';
import { InvoiceModal } from './components/InvoiceModal';
import { SafetyComplianceView } from './components/SafetyComplianceView';
import { SupplierPortal } from './components/SupplierPortal';
import { formatLitres, formatMoney, getStatusStyle } from './lib/format';
import type {
  BootstrapPayload,
  FuelOrder,
  LaunchMarketId,
  SupportTicket,
  UserAccount,
} from './types';

type ActiveSection =
  | 'customer'
  | 'tracking'
  | 'corporate'
  | 'driver'
  | 'supplier'
  | 'admin'
  | 'safety';

export default function App() {
  const [marketId, setMarketId] = useState<LaunchMarketId>('rwanda');
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [activeSection, setActiveSection] = useState<ActiveSection>('customer');

  // Session state kept strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [orders, setOrders] = useState<FuelOrder[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);

  // Modals & Drawers
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'admin'>('login');
  const [invoiceOrder, setInvoiceOrder] = useState<FuelOrder | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  // Google Maps Platform Demo Key quota banner state
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const fetchBootstrap = useCallback(async (targetMarket: LaunchMarketId) => {
    setLoadingBootstrap(true);
    try {
      const res = await fetch(`/api/bootstrap?market=${encodeURIComponent(targetMarket)}`);
      if (res.ok) {
        const data = (await res.json()) as BootstrapPayload;
        setBootstrap(data);
      }
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  const fetchUserData = useCallback(async (token: string) => {
    try {
      const [ordRes, tktRes] = await Promise.all([
        fetch('/api/orders', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/support/tickets', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setOrders(ordData.orders || []);
      }
      if (tktRes.ok) {
        const tktData = await tktRes.json();
        setTickets(tktData.tickets || []);
      }
    } catch {
      // handled silently
    }
  }, []);

  useEffect(() => {
    void fetchBootstrap(marketId);
  }, [marketId, fetchBootstrap]);

  useEffect(() => {
    if (authToken) {
      void fetchUserData(authToken);
    } else {
      setOrders([]);
      setTickets([]);
    }
  }, [authToken, fetchUserData]);

  function handleAuthenticated(token: string, user: UserAccount) {
    setAuthToken(token);
    setCurrentUser(user);
    if (user.role === 'driver') setActiveSection('driver');
    else if (user.role === 'supplier') setActiveSection('supplier');
    else if (user.role === 'corporate') setActiveSection('corporate');
    else if (user.role === 'admin') setActiveSection('admin');
    else setActiveSection('customer');
  }

  function handleLogout() {
    setAuthToken(null);
    setCurrentUser(null);
    setOrders([]);
    setTickets([]);
    setActiveSection('customer');
  }

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const activeMarket = bootstrap?.activeMarket;

  const trackedOrder =
    orders.find((o) => o.id === trackedOrderId) ||
    orders.find((o) => !['Delivered', 'Cancelled'].includes(o.status)) ||
    orders[0] ||
    null;

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="en"
      region={activeMarket?.regionCode || 'RW'}
      libraries={['places', 'routes', 'marker']}
    >
      <div className="min-h-screen flex flex-col bg-[#F6F7F8] text-[#111318]">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar */}
        <header className="border-b border-slate-200 bg-[#111318] text-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 py-4">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => setActiveSection('customer')}
              className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              FUEL EXPRESS
            </button>

            {/* Zone 2: 5 concise single-line navigation links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
              {(
                [
                  ['customer', 'Order Fuel'],
                  ['tracking', 'Live Tracking'],
                  ['corporate', 'Corporate'],
                  ['supplier', 'Suppliers'],
                  ['safety', 'Safety'],
                ] as const
              ).map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setActiveSection(sec)}
                  className={`pb-0.5 transition-colors whitespace-nowrap shrink-0 ${
                    activeSection === sec
                      ? 'border-b-2 border-orange-500 text-white'
                      : 'hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="flex items-center gap-3 shrink-0">
              {currentUser ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="max-w-[130px] truncate">{currentUser.name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Workspace & Launch Market Toolbar (Below Header) */}
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
            {/* Portal Switcher */}
            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['customer', 'Customer'],
                  ['tracking', 'Live GPS'],
                  ['driver', 'Driver'],
                  ['supplier', 'Supplier'],
                  ['corporate', 'Fleet'],
                  ['admin', 'Admin'],
                  ['safety', 'Compliance'],
                ] as const
              ).map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setActiveSection(sec)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeSection === sec
                      ? 'bg-[#111318] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Market Selector & AI Concierge */}
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Globe2 className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                <select
                  aria-label="Launch market"
                  value={marketId}
                  onChange={(e) => setMarketId(e.target.value as LaunchMarketId)}
                  className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="rwanda">Rwanda (RWF)</option>
                  <option value="east_africa">Rwanda & East Africa (USD)</option>
                  <option value="africa">Entire Africa (USD)</option>
                  <option value="worldwide">Worldwide (USD)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setAiDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 whitespace-nowrap shrink-0"
              >
                <Bot className="h-3.5 w-3.5" />
                Dispatch AI
              </button>
            </div>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-8">
          {loadingBootstrap || !bootstrap || !activeMarket ? (
            <div className="space-y-4">
              <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="h-72 rounded-xl bg-slate-200 animate-pulse" />
                <div className="h-72 rounded-xl bg-slate-200 animate-pulse" />
                <div className="h-72 rounded-xl bg-slate-200 animate-pulse" />
              </div>
            </div>
          ) : activeSection === 'customer' ? (
            <CustomerPortal
              market={activeMarket}
              products={bootstrap.products}
              suppliers={bootstrap.suppliers}
              orders={orders}
              tickets={tickets}
              settings={bootstrap.settings}
              publicStats={bootstrap.publicStats}
              currentUser={currentUser}
              authToken={authToken}
              onRequireAuth={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              onOrderCreated={(newOrder) => {
                setOrders((prev) => [newOrder, ...prev]);
                setTrackedOrderId(newOrder.id);
                setInvoiceOrder(newOrder);
                void fetchBootstrap(marketId);
              }}
              onOrderUpdated={(updated) => {
                setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                void fetchBootstrap(marketId);
              }}
              onTrackOrder={(order) => {
                setTrackedOrderId(order.id);
                setActiveSection('tracking');
              }}
              onOpenInvoice={(order) => setInvoiceOrder(order)}
              onTicketCreated={(ticket) => setTickets((prev) => [ticket, ...prev])}
              onProfileUpdated={(user) => setCurrentUser(user)}
            />
          ) : activeSection === 'tracking' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    Live GPS Fuel Delivery Tracking
                  </h2>
                  <p className="text-sm text-slate-600">
                    Real-time tanker position, road routing, and arrival estimates across {activeMarket.name}.
                  </p>
                </div>

                {orders.length > 0 && (
                  <select
                    value={trackedOrder?.id || ''}
                    onChange={(e) => setTrackedOrderId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.invoiceNumber} — {o.productName} ({o.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8">
                  <LiveFuelMap
                    market={activeMarket}
                    suppliers={bootstrap.suppliers}
                    activeOrder={trackedOrder}
                    heightClassName="h-[480px]"
                  />
                </div>

                <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                  {trackedOrder ? (
                    <>
                      <div className="border-b border-slate-200 pb-4 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono-tabular font-semibold text-slate-900">
                            {trackedOrder.invoiceNumber}
                          </span>
                          <span className={`font-semibold ${getStatusStyle(trackedOrder.status).text}`}>
                            {trackedOrder.status}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {trackedOrder.productName} ({formatLitres(trackedOrder.quantityLitres)})
                        </h3>
                        <p className="text-xs text-slate-600 flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                          {trackedOrder.deliveryAddress}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                        <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-orange-600" />
                          {trackedOrder.driverName || 'Assigning Hazmat Driver'}
                        </p>
                        <p className="text-slate-600 font-mono-tabular">
                          Vehicle: {trackedOrder.vehiclePlate || 'Pending'} · Total:{' '}
                          {formatMoney(trackedOrder.totalUsd, activeMarket)}
                        </p>
                      </div>

                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-700">
                          Delivery Progression Timeline
                        </p>
                        <div className="space-y-3">
                          {trackedOrder.timeline.map((step, i) => (
                            <div key={i} className="flex items-start gap-2.5 text-xs">
                              <CheckCircle2 className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-semibold text-slate-900">{step.status}</p>
                                <p className="text-slate-600">{step.note}</p>
                                <p className="text-[11px] text-slate-400 font-mono-tabular">
                                  {new Date(step.timestamp).toLocaleTimeString()} · {step.actor}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(trackedOrder)}
                        className="w-full rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        View Digital Receipt
                      </button>
                    </>
                  ) : (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-900">
                        No Active Order Selected
                      </p>
                      <p className="text-xs text-slate-500">
                        Sign in as a Customer or Driver, or place a fuel order to track live GPS tanker routes on the map.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthModalMode('login');
                          setAuthModalOpen(true);
                        }}
                        className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        Sign In to Track Orders
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : activeSection === 'driver' ? (
            <DriverPortal
              market={activeMarket}
              suppliers={bootstrap.suppliers}
              orders={orders}
              currentUser={currentUser}
              authToken={authToken}
              onOrderUpdated={(updated) => {
                setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                void fetchBootstrap(marketId);
              }}
              onRequireDriverAuth={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
            />
          ) : activeSection === 'supplier' ? (
            <SupplierPortal
              market={activeMarket}
              currentUser={currentUser}
              authToken={authToken}
              onRequireSupplierAuth={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              onDataChanged={() => void fetchBootstrap(marketId)}
            />
          ) : activeSection === 'corporate' ? (
            <CorporatePortal
              market={activeMarket}
              currentUser={currentUser}
              authToken={authToken}
              onRequireCorporateAuth={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              onOpenBulkOrder={() => setActiveSection('customer')}
              onOpenInvoice={(order) => setInvoiceOrder(order)}
            />
          ) : activeSection === 'admin' ? (
            <AdminPortal
              market={activeMarket}
              currentUser={currentUser}
              authToken={authToken}
              onRequireAdminAuth={() => {
                setAuthModalMode('admin');
                setAuthModalOpen(true);
              }}
              onSettingsUpdated={() => void fetchBootstrap(marketId)}
            />
          ) : (
            <SafetyComplianceView market={activeMarket} settings={bootstrap.settings} />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 py-6 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-slate-900">Fuel Express</strong>
              <span aria-hidden="true">·</span>
              <span>Fuel Delivered. Anytime. Anywhere.</span>
              <span aria-hidden="true">·</span>
              <span>{activeMarket?.regulatoryBody || 'Licensed Petroleum Network'}</span>
            </div>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setActiveSection('safety')}
                className="hover:text-slate-900"
              >
                Safety & Compliance
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('corporate')}
                className="hover:text-slate-900"
              >
                Fleet Contracts
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('admin');
                  setAuthModalOpen(true);
                }}
                className="hover:text-slate-900"
              >
                Admin Console
              </button>
            </div>
          </div>
        </footer>

        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          activeMarketId={marketId}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />

        <InvoiceModal
          order={invoiceOrder}
          market={
            activeMarket || {
              id: 'rwanda',
              name: 'Rwanda',
              currency: 'RWF',
              currencySymbol: 'RWF',
              exchangeRateFromUsd: 1380,
              center: { lat: -1.9441, lng: 30.0619 },
              zoom: 12,
              regionCode: 'RW',
              regulatoryBody: 'RURA',
              supportedPayments: ['mtn_momo'],
              hubCities: [],
            }
          }
          onClose={() => setInvoiceOrder(null)}
        />

        <AiConciergeDrawer
          isOpen={aiDrawerOpen}
          onClose={() => setAiDrawerOpen(false)}
          marketId={marketId}
          role={currentUser?.role || 'customer'}
        />
      </div>
    </APIProvider>
  );
}
