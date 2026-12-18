import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  hashPassword,
  requireAuth,
  requireRole,
  signToken,
  verifyPassword,
} from './server/auth';
import { dbStore, MARKETS, StoredUser } from './server/store';
import type {
  FuelCategory,
  FuelOrder,
  FuelProduct,
  LaunchMarketId,
  OrderStatus,
  PaymentMethod,
  SupplierProfile,
  SupportTicket,
  UserAccount,
  UserRole,
} from './src/types';

const PORT = Number(process.env.PORT) || 3000;

function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.max(0.5, Number((R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))).toFixed(1)));
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Confirmed', 'Preparing', 'Cancelled'],
  Confirmed: ['Preparing', 'Dispatched', 'Cancelled'],
  Preparing: ['Dispatched', 'On the Way', 'Cancelled'],
  Dispatched: ['On the Way', 'Delivered', 'Cancelled'],
  'On the Way': ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- Bootstrap & Markets ---
  app.get('/api/bootstrap', (req, res) => {
    const marketId = typeof req.query.market === 'string' ? req.query.market : 'rwanda';
    const activeMarket = dbStore.getMarket(marketId);
    const state = dbStore.getState();

    const approvedSuppliers = state.suppliers.filter((s) => s.verificationStatus === 'approved');
    const marketSuppliers =
      activeMarket.id === 'worldwide' || activeMarket.id === 'africa'
        ? approvedSuppliers
        : approvedSuppliers.filter(
            (s) =>
              s.marketId === activeMarket.id ||
              (activeMarket.id === 'east_africa' && s.marketId === 'rwanda')
          );

    const supplierIds = new Set(marketSuppliers.map((s) => s.id));
    const marketProducts = state.products.filter((p) => supplierIds.has(p.supplierId));

    const totalLitresDelivered = state.orders
      .filter((o) => o.status === 'Delivered')
      .reduce((acc, o) => acc + o.quantityLitres, 48200);

    res.json({
      markets: MARKETS,
      activeMarket,
      suppliers: marketSuppliers,
      products: marketProducts,
      settings: state.settings,
      publicStats: {
        activeDepots: approvedSuppliers.length,
        verifiedDrivers: state.users.filter((u) => u.role === 'driver' && u.verified).length,
        litresDelivered: totalLitresDelivered,
        avgDispatchMins: 18,
      },
    });
  });

  // --- Authentication & Registration ---
  app.get('/api/auth/admin-status', (_req, res) => {
    const state = dbStore.getState();
    const usesEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    res.json({
      claimed: usesEnvPasscode || Boolean(state.adminPasswordHash),
      usesEnvPasscode,
    });
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const state = dbStore.getState();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(403).json({ error: 'Administrator passcode is configured via environment secret.' });
      return;
    }
    if (state.adminPasswordHash) {
      res.status(409).json({ error: 'Administrator credentials have already been claimed.' });
      return;
    }
    const { password, name, email } = req.body as {
      password?: string;
      name?: string;
      email?: string;
    };
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
      return;
    }

    state.adminPasswordHash = hashPassword(password);
    let adminUser = state.users.find((u) => u.role === 'admin');
    if (!adminUser) {
      adminUser = {
        id: 'usr-admin-1',
        name: (name && name.trim()) || 'Fuel Express Operations Admin',
        email: (email && email.trim().toLowerCase()) || 'admin@fuelexpress.global',
        phone: '+250 788 100 001',
        role: 'admin',
        marketId: 'rwanda',
        verified: true,
        verificationStatus: 'approved',
        createdAt: new Date().toISOString(),
      };
      state.users.push(adminUser);
    }
    dbStore.save();

    const token = signToken({ userId: adminUser.id, role: 'admin', email: adminUser.email });
    res.status(201).json({ token, user: sanitizeUser(adminUser) });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const state = dbStore.getState();
    const { password } = req.body as { password?: string };
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let valid = false;
    if (envPasscode) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (state.adminPasswordHash) {
      valid = verifyPassword(password, state.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'Administrator account has not been set up yet.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    let adminUser = state.users.find((u) => u.role === 'admin');
    if (!adminUser) {
      adminUser = {
        id: 'usr-admin-1',
        name: 'Fuel Express Operations Admin',
        email: 'admin@fuelexpress.global',
        phone: '+250 788 100 001',
        role: 'admin',
        marketId: 'rwanda',
        verified: true,
        verificationStatus: 'approved',
        createdAt: new Date().toISOString(),
      };
      state.users.push(adminUser);
      dbStore.save();
    }

    const token = signToken({ userId: adminUser.id, role: 'admin', email: adminUser.email });
    res.json({ token, user: sanitizeUser(adminUser) });
  });

  app.post('/api/auth/register', (req, res) => {
    const {
      name,
      email,
      password,
      phone,
      role,
      marketId,
      companyName,
      corporateSector,
      licenseNumber,
      vehiclePlate,
      tankCapacityLitres,
      deliveryAddress,
    } = req.body as Record<string, unknown>;

    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof password !== 'string' ||
      password.length < 6 ||
      typeof phone !== 'string' ||
      phone.trim().length < 6
    ) {
      res.status(400).json({ error: 'Valid name, email, phone, and 6+ character password are required.' });
      return;
    }

    const allowedRoles: UserRole[] = ['customer', 'corporate', 'driver', 'supplier'];
    const assignedRole: UserRole = allowedRoles.includes(role as UserRole)
      ? (role as UserRole)
      : 'customer';

    const state = dbStore.getState();
    const normalizedEmail = email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const market = dbStore.getMarket(typeof marketId === 'string' ? marketId : 'rwanda');
    const needsVerification = assignedRole === 'driver' || assignedRole === 'supplier';
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;

    const newUser: StoredUser = {
      id: userId,
      name: name.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      role: assignedRole,
      marketId: market.id,
      verified: !needsVerification,
      verificationStatus: needsVerification ? 'pending' : 'approved',
      companyName: typeof companyName === 'string' ? companyName.trim() : undefined,
      corporateSector:
        typeof corporateSector === 'string'
          ? (corporateSector as UserAccount['corporateSector'])
          : undefined,
      licenseNumber: typeof licenseNumber === 'string' ? licenseNumber.trim() : undefined,
      vehiclePlate: typeof vehiclePlate === 'string' ? vehiclePlate.trim().toUpperCase() : undefined,
      tankCapacityLitres:
        typeof tankCapacityLitres === 'number' && Number.isFinite(tankCapacityLitres)
          ? tankCapacityLitres
          : undefined,
      deliveryAddress:
        typeof deliveryAddress === 'string' && deliveryAddress.trim()
          ? deliveryAddress.trim()
          : market.hubCities[0].name,
      location: { ...market.center },
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    state.users.push(newUser);

    if (assignedRole === 'supplier') {
      const supId = `sup-${crypto.randomUUID().slice(0, 8)}`;
      const supplierProfile: SupplierProfile = {
        id: supId,
        userId,
        name: newUser.companyName || newUser.name,
        marketId: market.id,
        city: market.hubCities[0].name.split(',')[0],
        address: newUser.deliveryAddress || market.hubCities[0].name,
        location: {
          lat: market.center.lat + (Math.random() - 0.5) * 0.04,
          lng: market.center.lng + (Math.random() - 0.5) * 0.04,
        },
        licenseNumber: newUser.licenseNumber || `PENDING-${supId.toUpperCase()}`,
        regulatoryAuthority: market.regulatoryBody,
        licenseDocumentName: 'Uploaded_Petroleum_License.pdf',
        fireSafetyCertified: true,
        verified: false,
        verificationStatus: 'pending',
        rating: 5.0,
        reviewCount: 0,
        activeVehicles: 1,
        totalRevenueUsd: 0,
      };
      state.suppliers.push(supplierProfile);
    }

    dbStore.save();
    const token = signToken({ userId: newUser.id, role: newUser.role, email: newUser.email });
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const state = dbStore.getState();
    const user = state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken({ userId: user.id, role: user.role, email: user.email });
    res.json({ token, user: sanitizeUser(user) });
  });

  // Curated non-admin workspace role switch for immediate Customer/Corporate/Driver/Supplier testing
  app.post('/api/auth/demo-role', (req, res) => {
    const { role } = req.body as { role?: string };
    const allowedDemoRoles: UserRole[] = ['customer', 'corporate', 'driver', 'supplier'];
    if (!allowedDemoRoles.includes(role as UserRole)) {
      res.status(400).json({ error: 'Invalid workspace role requested.' });
      return;
    }

    const state = dbStore.getState();
    const user = state.users.find((u) => u.role === role);
    if (!user) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }

    const token = signToken({ userId: user.id, role: user.role, email: user.email });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const user = state.users.find((u) => u.id === req.authUser!.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const user = state.users.find((u) => u.id === req.authUser!.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const { name, phone, deliveryAddress, location, companyName } = req.body as Record<string, unknown>;
    if (typeof name === 'string' && name.trim()) user.name = name.trim();
    if (typeof phone === 'string' && phone.trim()) user.phone = phone.trim();
    if (typeof deliveryAddress === 'string' && deliveryAddress.trim()) {
      user.deliveryAddress = deliveryAddress.trim();
    }
    if (typeof companyName === 'string' && companyName.trim()) {
      user.companyName = companyName.trim();
    }
    if (
      location &&
      typeof location === 'object' &&
      typeof (location as { lat?: unknown }).lat === 'number' &&
      typeof (location as { lng?: unknown }).lng === 'number'
    ) {
      user.location = {
        lat: (location as { lat: number }).lat,
        lng: (location as { lng: number }).lng,
      };
    }

    dbStore.save();
    res.json({ user: sanitizeUser(user) });
  });

  // --- Orders & Payments ---
  app.get('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const { role, userId } = req.authUser!;

    let filtered = state.orders;
    if (role === 'customer' || role === 'corporate') {
      filtered = state.orders.filter((o) => o.customerId === userId);
    } else if (role === 'driver') {
      filtered = state.orders.filter((o) => o.driverId === userId || o.status === 'Confirmed');
    } else if (role === 'supplier') {
      const mySuppliers = state.suppliers.filter((s) => s.userId === userId).map((s) => s.id);
      filtered = state.orders.filter(
        (o) => mySuppliers.includes(o.supplierId) || mySuppliers.length === 0
      );
    }

    const sorted = [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ orders: sorted });
  });

  app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const customer = state.users.find((u) => u.id === req.authUser!.userId);
    if (!customer) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    const {
      productId,
      quantityLitres,
      deliveryAddress,
      deliveryLocation,
      scheduleType,
      scheduledFor,
      paymentMethod,
      marketId,
    } = req.body as {
      productId?: string;
      quantityLitres?: number;
      deliveryAddress?: string;
      deliveryLocation?: { lat: number; lng: number };
      scheduleType?: 'immediate' | 'scheduled';
      scheduledFor?: string;
      paymentMethod?: PaymentMethod;
      marketId?: LaunchMarketId;
    };

    const product = state.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Selected fuel product not found.' });
      return;
    }

    const supplier = state.suppliers.find((s) => s.id === product.supplierId);
    if (!supplier || supplier.verificationStatus !== 'approved') {
      res.status(400).json({ error: 'Supplier is currently not licensed/active for dispatch.' });
      return;
    }

    if (
      typeof quantityLitres !== 'number' ||
      !Number.isFinite(quantityLitres) ||
      quantityLitres < product.minOrderLitres ||
      quantityLitres > product.maxOrderLitres
    ) {
      res.status(400).json({
        error: `Quantity must be between ${product.minOrderLitres} and ${product.maxOrderLitres} litres.`,
      });
      return;
    }

    if (quantityLitres > product.stockLitres) {
      res.status(400).json({
        error: `Insufficient depot stock. Only ${product.stockLitres.toLocaleString()} L currently available.`,
      });
      return;
    }

    if (typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 4) {
      res.status(400).json({ error: 'Please provide a valid delivery street address or GPS pin.' });
      return;
    }

    const validPayments: PaymentMethod[] = [
      'mtn_momo',
      'airtel_money',
      'card',
      'bank_transfer',
      'corporate_account',
      'cash',
    ];
    const chosenPayment: PaymentMethod = validPayments.includes(paymentMethod as PaymentMethod)
      ? (paymentMethod as PaymentMethod)
      : 'mtn_momo';

    const market = dbStore.getMarket(marketId || customer.marketId);
    const destLoc =
      deliveryLocation &&
      Number.isFinite(deliveryLocation.lat) &&
      Number.isFinite(deliveryLocation.lng)
        ? deliveryLocation
        : customer.location || {
            lat: supplier.location.lat + 0.022,
            lng: supplier.location.lng + 0.019,
          };

    const distanceKm = haversineKm(supplier.location, destLoc);
    const etaMinutes = Math.max(8, Math.round(distanceKm * 2.4 + 6));

    // Server-authoritative financial breakdown
    const subtotalUsd = Number((quantityLitres * product.pricePerLitreUsd).toFixed(2));
    const deliveryFeeUsd = Number(
      (product.deliveryFeeUsd + Math.max(0, distanceKm - 5) * 0.35).toFixed(2)
    );
    const commissionUsd = Number(
      ((subtotalUsd * state.settings.commissionRatePercent) / 100).toFixed(2)
    );
    const taxUsd = Number(((subtotalUsd * state.settings.taxRatePercent) / 100).toFixed(2));
    const totalUsd = Number((subtotalUsd + deliveryFeeUsd + taxUsd).toFixed(2));

    // Smart driver allocation: pick verified driver matching capacity
    const availableDrivers = state.users.filter(
      (u) =>
        u.role === 'driver' &&
        u.verified &&
        (u.tankCapacityLitres || 12000) >= quantityLitres
    );
    const assignedDriver = availableDrivers[0];

    // Fraud check heuristic for unusually high cash orders
    const fraudRiskScore: 'Low' | 'Review' =
      chosenPayment === 'cash' && totalUsd > 1500 ? 'Review' : 'Low';

    // Reserve stock atomically
    product.stockLitres -= quantityLitres;
    supplier.totalRevenueUsd = Number((supplier.totalRevenueUsd + subtotalUsd).toFixed(2));

    const orderNum = 1043 + state.orders.length;
    const txPrefix =
      chosenPayment === 'mtn_momo'
        ? 'MOMO'
        : chosenPayment === 'airtel_money'
          ? 'AIRTEL'
          : chosenPayment === 'corporate_account'
            ? 'CORP'
            : chosenPayment === 'card'
              ? 'CARD'
              : chosenPayment === 'bank_transfer'
                ? 'BANK'
                : 'CASH';

    const nowIso = new Date().toISOString();
    const newOrder: FuelOrder = {
      id: `ord-fx-${orderNum}`,
      invoiceNumber: `INV-FX-2026-${orderNum}`,
      transactionRef: `${txPrefix}-${market.regionCode}-${Math.floor(1000000 + Math.random() * 8999999)}`,
      marketId: market.id,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      isCorporate: customer.role === 'corporate',
      companyName: customer.companyName,
      supplierId: supplier.id,
      supplierName: supplier.name,
      supplierLocation: { ...supplier.location },
      productId: product.id,
      productName: product.name,
      fuelCategory: product.category,
      quantityLitres,
      unitPriceUsd: product.pricePerLitreUsd,
      subtotalUsd,
      deliveryFeeUsd,
      commissionUsd,
      taxUsd,
      totalUsd,
      paymentMethod: chosenPayment,
      paymentStatus:
        chosenPayment === 'corporate_account'
          ? 'Corporate Net-30'
          : chosenPayment === 'cash'
            ? 'Cash Pending'
            : 'Paid',
      deliveryAddress: deliveryAddress.trim(),
      deliveryLocation: destLoc,
      scheduleType: scheduleType === 'scheduled' ? 'scheduled' : 'immediate',
      scheduledFor: scheduleType === 'scheduled' ? scheduledFor || 'Tomorrow 08:00 AM' : undefined,
      status: assignedDriver && fraudRiskScore === 'Low' ? 'Confirmed' : 'Pending',
      driverId: assignedDriver?.id,
      driverName: assignedDriver?.name,
      driverPhone: assignedDriver?.phone,
      vehiclePlate: assignedDriver?.vehiclePlate,
      driverLocation: { ...supplier.location },
      etaMinutes,
      distanceKm,
      fraudRiskScore,
      timeline: [
        {
          status: 'Pending',
          timestamp: nowIso,
          note: `Order submitted via ${chosenPayment.replace('_', ' ').toUpperCase()}.`,
          actor: customer.name,
        },
        ...(assignedDriver && fraudRiskScore === 'Low'
          ? [
              {
                status: 'Confirmed' as OrderStatus,
                timestamp: nowIso,
                note: `Smart allocation assigned ${assignedDriver.name} (${assignedDriver.vehiclePlate}).`,
                actor: 'Smart Dispatch',
              },
            ]
          : []),
      ],
      createdAt: nowIso,
    };

    state.orders.unshift(newOrder);
    dbStore.save();
    res.status(201).json({ order: newOrder });
  });

  app.patch(
    '/api/orders/:id/status',
    requireAuth,
    requireRole('driver', 'supplier', 'admin', 'customer', 'corporate'),
    (req: AuthenticatedRequest, res) => {
      const state = dbStore.getState();
      const order = state.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const { role, userId } = req.authUser!;
      if ((role === 'customer' || role === 'corporate') && order.customerId !== userId) {
        res.status(403).json({ error: 'Cannot modify another customer order.' });
        return;
      }

      const { status, note, proofOfDelivery } = req.body as {
        status?: OrderStatus;
        note?: string;
        proofOfDelivery?: {
          recipientName: string;
          verificationCode: string;
          meteredLitres: number;
          groundingWireVerified: boolean;
          fireExtinguisherChecked: boolean;
        };
      };

      if (!status || !VALID_TRANSITIONS[order.status].includes(status)) {
        res.status(400).json({
          error: `Invalid status transition from ${order.status} to ${status || 'unknown'}.`,
        });
        return;
      }

      if ((role === 'customer' || role === 'corporate') && status !== 'Cancelled') {
        res.status(403).json({ error: 'Customers may only cancel pending/in-progress orders.' });
        return;
      }

      if (status === 'Delivered') {
        if (
          !proofOfDelivery ||
          !proofOfDelivery.recipientName?.trim() ||
          !proofOfDelivery.groundingWireVerified ||
          !proofOfDelivery.fireExtinguisherChecked
        ) {
          res.status(400).json({
            error:
              'Electronic Proof of Delivery requires recipient name and both grounding wire & fire safety checks.',
          });
          return;
        }
        order.proofOfDelivery = {
          ...proofOfDelivery,
          confirmedAt: new Date().toISOString(),
        };
        order.driverLocation = { ...order.deliveryLocation };
        order.etaMinutes = 0;
        order.paymentStatus = order.paymentMethod === 'corporate_account' ? 'Corporate Net-30' : 'Paid';
      }

      if (status === 'Cancelled') {
        const product = state.products.find((p) => p.id === order.productId);
        if (product) {
          product.stockLitres += order.quantityLitres;
        }
      }

      const actorUser = state.users.find((u) => u.id === userId);
      order.status = status;
      order.timeline.push({
        status,
        timestamp: new Date().toISOString(),
        note: note?.trim() || `Status updated to ${status}.`,
        actor: actorUser?.name || role,
      });

      dbStore.save();
      res.json({ order });
    }
  );

  app.post(
    '/api/orders/:id/location',
    requireAuth,
    requireRole('driver', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const state = dbStore.getState();
      const order = state.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const { lat, lng, advanceStep } = req.body as {
        lat?: number;
        lng?: number;
        advanceStep?: boolean;
      };

      if (advanceStep) {
        // Move driver 35% closer to destination along vector
        const nextLat =
          order.driverLocation.lat + (order.deliveryLocation.lat - order.driverLocation.lat) * 0.35;
        const nextLng =
          order.driverLocation.lng + (order.deliveryLocation.lng - order.driverLocation.lng) * 0.35;
        order.driverLocation = {
          lat: Number(nextLat.toFixed(6)),
          lng: Number(nextLng.toFixed(6)),
        };
      } else if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        order.driverLocation = { lat, lng };
      } else {
        res.status(400).json({ error: 'Provide valid GPS coordinates or advanceStep.' });
        return;
      }

      const remainingKm = haversineKm(order.driverLocation, order.deliveryLocation);
      order.etaMinutes = remainingKm < 0.8 ? 2 : Math.max(2, Math.round(remainingKm * 2.2));
      if (order.status === 'Confirmed' || order.status === 'Preparing' || order.status === 'Dispatched') {
        order.status = 'On the Way';
        order.timeline.push({
          status: 'On the Way',
          timestamp: new Date().toISOString(),
          note: `Live GPS ping received (${remainingKm} km from drop-off).`,
          actor: order.driverName || 'Driver Telemetry',
        });
      }

      dbStore.save();
      res.json({ order });
    }
  );

  app.post('/api/orders/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const order = state.orders.find((o) => o.id === req.params.id);
    if (!order || order.customerId !== req.authUser!.userId) {
      res.status(404).json({ error: 'Order not found for this account.' });
      return;
    }
    if (order.status !== 'Delivered') {
      res.status(400).json({ error: 'Reviews can only be submitted after delivery is completed.' });
      return;
    }

    const { rating, comment } = req.body as { rating?: number; comment?: string };
    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }

    order.rating = Math.round(rating);
    order.reviewComment = typeof comment === 'string' ? comment.trim() : '';

    const supplier = state.suppliers.find((s) => s.id === order.supplierId);
    if (supplier) {
      const totalWeight = supplier.rating * supplier.reviewCount + order.rating;
      supplier.reviewCount += 1;
      supplier.rating = Number((totalWeight / supplier.reviewCount).toFixed(2));
    }

    dbStore.save();
    res.json({ order });
  });

  // --- Supplier Operations ---
  app.get('/api/suppliers/dashboard', requireAuth, requireRole('supplier', 'admin'), (_req, res) => {
    const state = dbStore.getState();
    res.json({
      suppliers: state.suppliers,
      products: state.products,
      vehicles: state.vehicles,
      orders: state.orders,
    });
  });

  app.patch(
    '/api/suppliers/inventory/:productId',
    requireAuth,
    requireRole('supplier', 'admin'),
    (req, res) => {
      const state = dbStore.getState();
      const product = state.products.find((p) => p.id === req.params.productId);
      if (!product) {
        res.status(404).json({ error: 'Fuel product not found.' });
        return;
      }

      const { stockLitres, pricePerLitreUsd, deliveryFeeUsd } = req.body as {
        stockLitres?: number;
        pricePerLitreUsd?: number;
        deliveryFeeUsd?: number;
      };

      if (typeof stockLitres === 'number' && Number.isFinite(stockLitres) && stockLitres >= 0) {
        product.stockLitres = Math.min(product.tankCapacityLitres, Math.round(stockLitres));
      }
      if (
        typeof pricePerLitreUsd === 'number' &&
        Number.isFinite(pricePerLitreUsd) &&
        pricePerLitreUsd > 0.2
      ) {
        product.pricePerLitreUsd = Number(pricePerLitreUsd.toFixed(2));
      }
      if (
        typeof deliveryFeeUsd === 'number' &&
        Number.isFinite(deliveryFeeUsd) &&
        deliveryFeeUsd >= 0
      ) {
        product.deliveryFeeUsd = Number(deliveryFeeUsd.toFixed(2));
      }

      dbStore.save();
      res.json({ product });
    }
  );

  app.post(
    '/api/suppliers/products',
    requireAuth,
    requireRole('supplier', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const state = dbStore.getState();
      const { supplierId, category, name, octaneOrGrade, description, pricePerLitreUsd, stockLitres } =
        req.body as {
          supplierId?: string;
          category?: FuelCategory;
          name?: string;
          octaneOrGrade?: string;
          description?: string;
          pricePerLitreUsd?: number;
          stockLitres?: number;
        };

      const supplier =
        state.suppliers.find((s) => s.id === supplierId) ||
        state.suppliers.find((s) => s.userId === req.authUser!.userId) ||
        state.suppliers[0];

      if (!name || typeof pricePerLitreUsd !== 'number' || typeof stockLitres !== 'number') {
        res.status(400).json({ error: 'Product name, unit price, and initial stock are required.' });
        return;
      }

      const imageByCategory: Record<FuelCategory, string> = {
        petrol: '/src/assets/images/product_petrol_nozzle_1796441001608.jpg',
        diesel: '/src/assets/images/product_diesel_fleet_1796441002003.jpg',
        bulk_diesel: '/src/assets/images/product_bulk_depot_1796441002350.jpg',
        kerosene: '/src/assets/images/hero_fuel_tanker_1796441001113.jpg',
        hfo: '/src/assets/images/product_bulk_depot_1796441002350.jpg',
      };

      const cat: FuelCategory = category && imageByCategory[category] ? category : 'diesel';
      const newProduct: FuelProduct = {
        id: `prod-${crypto.randomUUID().slice(0, 6)}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        category: cat,
        name: name.trim(),
        octaneOrGrade: octaneOrGrade?.trim() || 'ISO Certified Grade',
        description: description?.trim() || 'Licensed petroleum delivery from verified depot.',
        pricePerLitreUsd: Number(pricePerLitreUsd.toFixed(2)),
        deliveryFeeUsd: 4.5,
        minOrderLitres: cat === 'bulk_diesel' ? 1000 : 20,
        maxOrderLitres: 50000,
        stockLitres: Math.round(stockLitres),
        tankCapacityLitres: Math.max(50000, Math.round(stockLitres * 1.5)),
        isBulk: cat === 'bulk_diesel' || cat === 'hfo',
        imageUrl: imageByCategory[cat],
      };

      state.products.push(newProduct);
      dbStore.save();
      res.status(201).json({ product: newProduct });
    }
  );

  app.post('/api/suppliers/vehicles', requireAuth, requireRole('supplier', 'admin'), (req, res) => {
    const state = dbStore.getState();
    const { supplierId, plateNumber, model, capacityLitres } = req.body as {
      supplierId?: string;
      plateNumber?: string;
      model?: string;
      capacityLitres?: number;
    };

    if (!plateNumber || !model || typeof capacityLitres !== 'number') {
      res.status(400).json({ error: 'Vehicle plate, model, and tank capacity are required.' });
      return;
    }

    const supplier = state.suppliers.find((s) => s.id === supplierId) || state.suppliers[0];
    const newVehicle = {
      id: `veh-${crypto.randomUUID().slice(0, 6)}`,
      supplierId: supplier.id,
      plateNumber: plateNumber.trim().toUpperCase(),
      model: model.trim(),
      capacityLitres: Math.round(capacityLitres),
      compartmentCount: 3,
      hazmatCertExpiry: '2027-12-31',
      safetyInspectionStatus: 'Passed' as const,
      status: 'Available' as const,
      currentLocation: { ...supplier.location },
    };

    state.vehicles.push(newVehicle);
    supplier.activeVehicles += 1;
    dbStore.save();
    res.status(201).json({ vehicle: newVehicle });
  });

  // --- Corporate Fleet ---
  app.get('/api/corporate/dashboard', requireAuth, requireRole('corporate', 'admin'), (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const corpId = req.authUser!.role === 'admin' ? 'usr-corporate-1' : req.authUser!.userId;
    const fleet = state.fleetVehicles.filter((v) => v.corporateUserId === corpId);
    const orders = state.orders.filter((o) => o.customerId === corpId || o.isCorporate);
    res.json({ fleet, orders });
  });

  app.post('/api/corporate/vehicles', requireAuth, requireRole('corporate', 'admin'), (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const { plateNumber, vehicleType, fuelCategory, monthlyLimitLitres, assignedDriver } =
      req.body as {
        plateNumber?: string;
        vehicleType?: string;
        fuelCategory?: FuelCategory;
        monthlyLimitLitres?: number;
        assignedDriver?: string;
      };

    if (!plateNumber || !vehicleType || typeof monthlyLimitLitres !== 'number') {
      res.status(400).json({ error: 'Plate number, vehicle type, and monthly limit are required.' });
      return;
    }

    const newFleet = {
      id: `flt-${crypto.randomUUID().slice(0, 6)}`,
      corporateUserId: req.authUser!.userId,
      plateNumber: plateNumber.trim().toUpperCase(),
      vehicleType: vehicleType.trim(),
      fuelCategory: fuelCategory || 'diesel',
      monthlyLimitLitres: Math.round(monthlyLimitLitres),
      consumedThisMonthLitres: 0,
      assignedDriver: assignedDriver?.trim() || 'Unassigned',
    };

    state.fleetVehicles.push(newFleet);
    dbStore.save();
    res.status(201).json({ vehicle: newFleet });
  });

  // --- Support Tickets & Safety Incidents ---
  app.get('/api/support/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const tickets =
      req.authUser!.role === 'admin'
        ? state.tickets
        : state.tickets.filter((t) => t.userId === req.authUser!.userId);
    res.json({ tickets });
  });

  app.post('/api/support/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = dbStore.getState();
    const user = state.users.find((u) => u.id === req.authUser!.userId);
    const { category, subject, message, orderId } = req.body as {
      category?: string;
      subject?: string;
      message?: string;
      orderId?: string;
    };

    if (!subject?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }

    const ticket = {
      id: `tkt-${Math.floor(300 + Math.random() * 900)}`,
      userId: req.authUser!.userId,
      userName: user?.companyName || user?.name || 'Customer',
      orderId,
      category: (category as SupportTicket['category']) || 'Delivery Delay',
      subject: subject.trim(),
      message: message.trim(),
      status: 'Open' as const,
      createdAt: new Date().toISOString(),
    };

    state.tickets.unshift(ticket);
    dbStore.save();
    res.status(201).json({ ticket });
  });

  // --- Admin Controls ---
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const state = dbStore.getState();
    const totalRevenueUsd = state.orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((acc, o) => acc + o.totalUsd, 0);
    const totalCommissionUsd = state.orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((acc, o) => acc + o.commissionUsd, 0);

    res.json({
      users: state.users.map(sanitizeUser),
      suppliers: state.suppliers,
      products: state.products,
      orders: state.orders,
      tickets: state.tickets,
      settings: state.settings,
      metrics: {
        totalRevenueUsd: Number(totalRevenueUsd.toFixed(2)),
        totalCommissionUsd: Number(totalCommissionUsd.toFixed(2)),
        activeOrders: state.orders.filter(
          (o) => !['Delivered', 'Cancelled'].includes(o.status)
        ).length,
        pendingVerifications:
          state.users.filter((u) => u.verificationStatus === 'pending').length +
          state.suppliers.filter((s) => s.verificationStatus === 'pending').length,
        fraudFlaggedOrders: state.orders.filter((o) => o.fraudRiskScore === 'Review').length,
      },
    });
  });

  app.patch('/api/admin/verifications/:kind/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = dbStore.getState();
    const { kind, id } = req.params;
    const { status } = req.body as { status?: 'approved' | 'suspended' };
    if (status !== 'approved' && status !== 'suspended') {
      res.status(400).json({ error: 'Status must be approved or suspended.' });
      return;
    }

    if (kind === 'user') {
      const user = state.users.find((u) => u.id === id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      user.verificationStatus = status;
      user.verified = status === 'approved';
      // Sync matching supplier profile if supplier
      const sup = state.suppliers.find((s) => s.userId === user.id);
      if (sup) {
        sup.verificationStatus = status;
        sup.verified = status === 'approved';
      }
    } else if (kind === 'supplier') {
      const sup = state.suppliers.find((s) => s.id === id);
      if (!sup) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      sup.verificationStatus = status;
      sup.verified = status === 'approved';
      if (sup.userId) {
        const usr = state.users.find((u) => u.id === sup.userId);
        if (usr) {
          usr.verificationStatus = status;
          usr.verified = status === 'approved';
        }
      }
    } else {
      res.status(400).json({ error: 'Invalid verification target.' });
      return;
    }

    dbStore.save();
    res.json({ ok: true });
  });

  app.patch('/api/admin/commission', requireAuth, requireRole('admin'), (req, res) => {
    const state = dbStore.getState();
    const { commissionRatePercent, baseDeliveryFeeUsd, taxRatePercent } = req.body as {
      commissionRatePercent?: number;
      baseDeliveryFeeUsd?: number;
      taxRatePercent?: number;
    };

    if (typeof commissionRatePercent === 'number' && commissionRatePercent >= 0 && commissionRatePercent <= 25) {
      state.settings.commissionRatePercent = Number(commissionRatePercent.toFixed(2));
    }
    if (typeof baseDeliveryFeeUsd === 'number' && baseDeliveryFeeUsd >= 0) {
      state.settings.baseDeliveryFeeUsd = Number(baseDeliveryFeeUsd.toFixed(2));
    }
    if (typeof taxRatePercent === 'number' && taxRatePercent >= 0 && taxRatePercent <= 30) {
      state.settings.taxRatePercent = Number(taxRatePercent.toFixed(2));
    }

    dbStore.save();
    res.json({ settings: state.settings });
  });

  app.patch('/api/admin/tickets/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = dbStore.getState();
    const ticket = state.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const { status, resolutionNote } = req.body as {
      status?: 'Open' | 'Investigating' | 'Resolved';
      resolutionNote?: string;
    };
    if (status) ticket.status = status;
    if (typeof resolutionNote === 'string') ticket.resolutionNote = resolutionNote.trim();
    dbStore.save();
    res.json({ ticket });
  });

  // --- Smart Technology: Server-Side Gemini AI Endpoints ---
  app.post('/api/ai/assistant', async (req, res) => {
    const { message, marketId, role } = req.body as {
      message?: string;
      marketId?: string;
      role?: string;
    };

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please enter a question for the Fuel Express assistant.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const state = dbStore.getState();
      const market = dbStore.getMarket(marketId);

      const catalogSummary = state.products
        .map(
          (p) =>
            `- ${p.name} (${p.octaneOrGrade}) by ${p.supplierName}: ${(
              p.pricePerLitreUsd * market.exchangeRateFromUsd
            ).toFixed(market.currency === 'RWF' ? 0 : 2)} ${market.currency}/L, ${p.stockLitres}L in tank`
        )
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: message.trim(),
        config: {
          systemInstruction: `You are the Fuel Express AI Operations Concierge.
Current launch market: ${market.name} (${market.currency}), Regulator: ${market.regulatoryBody}.
User role context: ${role || 'customer'}.
Supported payments in this market: ${market.supportedPayments.join(', ')}.
Live licensed fuel inventory:
${catalogSummary}

Safety & Compliance rules:
- Only licensed depots with fire safety certification and grounded tanker delivery operate on Fuel Express.
- Emergency hazmat hotline: ${state.settings.emergencyHotline}.
- Give concise, practical, accurate answers (max 140 words) with exact pricing in ${market.currency}.`,
        },
      });

      res.json({ reply: response.text || 'I could not generate a response right now.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gemini AI service error.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/ai/dispatch-optimize', requireAuth, requireRole('supplier', 'admin'), async (req, res) => {
    const { marketId } = req.body as { marketId?: string };
    try {
      const ai = getGeminiClient();
      const state = dbStore.getState();
      const market = dbStore.getMarket(marketId);

      const inventorySnapshot = state.products.map((p) => ({
        id: p.id,
        name: p.name,
        supplier: p.supplierName,
        stockLitres: p.stockLitres,
        capacityLitres: p.tankCapacityLitres,
        fillPct: Math.round((p.stockLitres / p.tankCapacityLitres) * 100),
      }));

      const activeOrdersSnapshot = state.orders
        .filter((o) => !['Delivered', 'Cancelled'].includes(o.status))
        .map((o) => ({
          id: o.id,
          fuel: o.productName,
          litres: o.quantityLitres,
          status: o.status,
          etaMinutes: o.etaMinutes,
          address: o.deliveryAddress,
        }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this fuel depot inventory and active dispatch queue for ${market.name}:
Inventory: ${JSON.stringify(inventorySnapshot)}
Active Orders: ${JSON.stringify(activeOrdersSnapshot)}`,
        config: {
          systemInstruction:
            'You are a petroleum logistics & predictive inventory optimizer. Return crisp operational recommendations.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              restockAlerts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productName: { type: Type.STRING },
                    urgency: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                  },
                },
              },
              routeOptimizations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ insights: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to run dispatch optimization.';
      res.status(502).json({ error: msg });
    }
  });

  // --- Vite Dev Middleware / Production Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fuel Express server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fuel Express server:', err);
  process.exit(1);
});
