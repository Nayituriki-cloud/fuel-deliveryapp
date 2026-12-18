export type LaunchMarketId = 'rwanda' | 'east_africa' | 'africa' | 'worldwide';

export type UserRole = 'customer' | 'corporate' | 'driver' | 'supplier' | 'admin';

export type FuelCategory = 'petrol' | 'diesel' | 'kerosene' | 'bulk_diesel' | 'hfo';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Dispatched'
  | 'On the Way'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'mtn_momo'
  | 'airtel_money'
  | 'card'
  | 'bank_transfer'
  | 'corporate_account'
  | 'cash';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MarketConfig {
  id: LaunchMarketId;
  name: string;
  currency: string;
  currencySymbol: string;
  exchangeRateFromUsd: number;
  center: LatLng;
  zoom: number;
  regionCode: string;
  regulatoryBody: string;
  supportedPayments: PaymentMethod[];
  hubCities: Array<{ name: string; lat: number; lng: number }>;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  marketId: LaunchMarketId;
  verified: boolean;
  verificationStatus: 'pending' | 'approved' | 'suspended';
  companyName?: string;
  corporateSector?:
    | 'Transport'
    | 'Taxi & Ride-Hailing'
    | 'Bus & Transit'
    | 'Construction'
    | 'Manufacturing & Factory'
    | 'Agriculture'
    | 'Government';
  licenseNumber?: string;
  vehiclePlate?: string;
  tankCapacityLitres?: number;
  deliveryAddress?: string;
  location?: LatLng;
  createdAt: string;
}

export interface FuelProduct {
  id: string;
  supplierId: string;
  supplierName: string;
  category: FuelCategory;
  name: string;
  octaneOrGrade: string;
  description: string;
  pricePerLitreUsd: number;
  deliveryFeeUsd: number;
  minOrderLitres: number;
  maxOrderLitres: number;
  stockLitres: number;
  tankCapacityLitres: number;
  isBulk: boolean;
  imageUrl: string;
}

export interface SupplierProfile {
  id: string;
  userId?: string;
  name: string;
  marketId: LaunchMarketId;
  city: string;
  address: string;
  location: LatLng;
  licenseNumber: string;
  regulatoryAuthority: string;
  licenseDocumentName: string;
  fireSafetyCertified: boolean;
  verified: boolean;
  verificationStatus: 'pending' | 'approved' | 'suspended';
  rating: number;
  reviewCount: number;
  activeVehicles: number;
  totalRevenueUsd: number;
}

export interface DeliveryVehicle {
  id: string;
  supplierId: string;
  plateNumber: string;
  model: string;
  capacityLitres: number;
  compartmentCount: number;
  hazmatCertExpiry: string;
  safetyInspectionStatus: 'Passed' | 'Due Soon';
  assignedDriverId?: string;
  assignedDriverName?: string;
  status: 'Available' | 'En Route' | 'Loading' | 'Maintenance';
  currentLocation: LatLng;
}

export interface FleetVehicle {
  id: string;
  corporateUserId: string;
  plateNumber: string;
  vehicleType: string;
  fuelCategory: FuelCategory;
  monthlyLimitLitres: number;
  consumedThisMonthLitres: number;
  assignedDriver: string;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  timestamp: string;
  note: string;
  actor: string;
}

export interface ProofOfDelivery {
  recipientName: string;
  verificationCode: string;
  meteredLitres: number;
  groundingWireVerified: boolean;
  fireExtinguisherChecked: boolean;
  confirmedAt: string;
}

export interface FuelOrder {
  id: string;
  invoiceNumber: string;
  transactionRef: string;
  marketId: LaunchMarketId;
  customerId: string;
  customerName: string;
  customerPhone: string;
  isCorporate: boolean;
  companyName?: string;
  supplierId: string;
  supplierName: string;
  supplierLocation: LatLng;
  productId: string;
  productName: string;
  fuelCategory: FuelCategory;
  quantityLitres: number;
  unitPriceUsd: number;
  subtotalUsd: number;
  deliveryFeeUsd: number;
  commissionUsd: number;
  taxUsd: number;
  totalUsd: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'Paid' | 'Corporate Net-30' | 'Cash Pending';
  deliveryAddress: string;
  deliveryLocation: LatLng;
  scheduleType: 'immediate' | 'scheduled';
  scheduledFor?: string;
  status: OrderStatus;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  driverLocation: LatLng;
  etaMinutes: number;
  distanceKm: number;
  proofOfDelivery?: ProofOfDelivery;
  rating?: number;
  reviewComment?: string;
  fraudRiskScore: 'Low' | 'Review';
  timeline: OrderTimelineEntry[];
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  orderId?: string;
  category: 'Delivery Delay' | 'Billing & MoMo' | 'Safety & Spill Protocol' | 'Account Verification';
  subject: string;
  message: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  resolutionNote?: string;
  createdAt: string;
}

export interface PlatformSettings {
  commissionRatePercent: number;
  baseDeliveryFeeUsd: number;
  taxRatePercent: number;
  emergencyHotline: string;
}

export interface BootstrapPayload {
  markets: MarketConfig[];
  activeMarket: MarketConfig;
  products: FuelProduct[];
  suppliers: SupplierProfile[];
  settings: PlatformSettings;
  publicStats: {
    activeDepots: number;
    verifiedDrivers: number;
    litresDelivered: number;
    avgDispatchMins: number;
  };
}
