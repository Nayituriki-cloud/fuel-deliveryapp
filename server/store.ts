import fs from 'fs';
import path from 'path';
import type {
  DeliveryVehicle,
  FleetVehicle,
  FuelOrder,
  FuelProduct,
  LaunchMarketId,
  MarketConfig,
  PlatformSettings,
  SupplierProfile,
  SupportTicket,
  UserAccount,
} from '../src/types';

export interface StoredUser extends UserAccount {
  passwordHash?: string;
}

export interface DatabaseState {
  adminPasswordHash: string | null;
  users: StoredUser[];
  suppliers: SupplierProfile[];
  products: FuelProduct[];
  vehicles: DeliveryVehicle[];
  fleetVehicles: FleetVehicle[];
  orders: FuelOrder[];
  tickets: SupportTicket[];
  settings: PlatformSettings;
}

export const MARKETS: MarketConfig[] = [
  {
    id: 'rwanda',
    name: 'Rwanda',
    currency: 'RWF',
    currencySymbol: 'RWF',
    exchangeRateFromUsd: 1380,
    center: { lat: -1.9441, lng: 30.0619 },
    zoom: 12,
    regionCode: 'RW',
    regulatoryBody: 'RURA (Rwanda Utilities Regulatory Authority)',
    supportedPayments: [
      'mtn_momo',
      'airtel_money',
      'card',
      'bank_transfer',
      'corporate_account',
      'cash',
    ],
    hubCities: [
      { name: 'Kigali Central (Nyarugenge)', lat: -1.9441, lng: 30.0619 },
      { name: 'Kigali Special Economic Zone', lat: -1.9495, lng: 30.1502 },
      { name: 'Kicukiro Logistics Park', lat: -1.9885, lng: 30.1055 },
      { name: 'Musanze Hub', lat: -1.4998, lng: 29.6349 },
      { name: 'Huye Southern Hub', lat: -2.5967, lng: 29.7394 },
    ],
  },
  {
    id: 'east_africa',
    name: 'Rwanda & East Africa',
    currency: 'USD',
    currencySymbol: '$',
    exchangeRateFromUsd: 1,
    center: { lat: -1.2921, lng: 34.0 },
    zoom: 6,
    regionCode: 'KE',
    regulatoryBody: 'EAC Petroleum & Energy Regulators (RURA / EPRA / ERA / EWURA)',
    supportedPayments: [
      'mtn_momo',
      'airtel_money',
      'card',
      'bank_transfer',
      'corporate_account',
    ],
    hubCities: [
      { name: 'Kigali Depot, Rwanda', lat: -1.9441, lng: 30.0619 },
      { name: 'Nairobi Industrial Area, Kenya', lat: -1.3093, lng: 36.8548 },
      { name: 'Kampala Namanve Terminal, Uganda', lat: 0.3476, lng: 32.6875 },
      { name: 'Dar es Salaam Kurasini Terminal, Tanzania', lat: -6.8422, lng: 39.2869 },
    ],
  },
  {
    id: 'africa',
    name: 'Entire Africa',
    currency: 'USD',
    currencySymbol: '$',
    exchangeRateFromUsd: 1,
    center: { lat: 1.5, lng: 20.0 },
    zoom: 3,
    regionCode: 'RW',
    regulatoryBody: 'Pan-African Petroleum Transport Compliance Network',
    supportedPayments: [
      'mtn_momo',
      'airtel_money',
      'card',
      'bank_transfer',
      'corporate_account',
    ],
    hubCities: [
      { name: 'Kigali Hub, Rwanda', lat: -1.9441, lng: 30.0619 },
      { name: 'Nairobi Hub, Kenya', lat: -1.2921, lng: 36.8219 },
      { name: 'Lagos Apapa Terminal, Nigeria', lat: 6.4488, lng: 3.359 },
      { name: 'Johannesburg Reef Depot, South Africa', lat: -26.2041, lng: 28.0473 },
      { name: 'Cairo Suez Corridor, Egypt', lat: 30.0444, lng: 31.2357 },
    ],
  },
  {
    id: 'worldwide',
    name: 'Worldwide',
    currency: 'USD',
    currencySymbol: '$',
    exchangeRateFromUsd: 1,
    center: { lat: 20.0, lng: 18.0 },
    zoom: 2,
    regionCode: 'US',
    regulatoryBody: 'ISO 9001 / ADR / UN-1202 & UN-1203 Global Hazmat Standard',
    supportedPayments: ['card', 'bank_transfer', 'corporate_account', 'mtn_momo'],
    hubCities: [
      { name: 'Kigali Regional HQ, Rwanda', lat: -1.9441, lng: 30.0619 },
      { name: 'Dubai Jebel Ali Terminal, UAE', lat: 24.9857, lng: 55.0273 },
      { name: 'London Thames Haven, UK', lat: 51.5072, lng: -0.1276 },
      { name: 'Singapore Jurong Island', lat: 1.2655, lng: 103.6987 },
      { name: 'Houston Energy Corridor, USA', lat: 29.7604, lng: -95.3698 },
    ],
  },
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'fuel-express-db.json');

function buildInitialState(): DatabaseState {
  const now = new Date().toISOString();

  const users: StoredUser[] = [
    {
      id: 'usr-customer-1',
      name: 'Aline Uwimana',
      email: 'aline.uwimana@demo.fuelexpress.rw',
      phone: '+250 788 340 112',
      role: 'customer',
      marketId: 'rwanda',
      verified: true,
      verificationStatus: 'approved',
      deliveryAddress: 'KG 7 Ave, Kigali Heights, Kigali',
      location: { lat: -1.9536, lng: 30.0918 },
      createdAt: now,
    },
    {
      id: 'usr-corporate-1',
      name: 'Jean-Paul Habimana',
      email: 'fleet@kigali-transit.demo.rw',
      phone: '+250 788 900 441',
      role: 'corporate',
      marketId: 'rwanda',
      verified: true,
      verificationStatus: 'approved',
      companyName: 'Kigali Metro Transport Ltd',
      corporateSector: 'Transport',
      licenseNumber: 'RDB-CORP-90421',
      deliveryAddress: 'Kigali Special Economic Zone, Plot E4',
      location: { lat: -1.9495, lng: 30.1502 },
      createdAt: now,
    },
    {
      id: 'usr-driver-1',
      name: 'Emmanuel Mugisha',
      email: 'emmanuel.driver@demo.fuelexpress.rw',
      phone: '+250 783 210 890',
      role: 'driver',
      marketId: 'rwanda',
      verified: true,
      verificationStatus: 'approved',
      licenseNumber: 'RW-HAZMAT-4418',
      vehiclePlate: 'RAF 482 C',
      tankCapacityLitres: 12000,
      location: { lat: -1.9612, lng: 30.0825 },
      createdAt: now,
    },
    {
      id: 'usr-driver-2',
      name: 'David Kiprop',
      email: 'david.kiprop@demo.fuelexpress.com',
      phone: '+254 712 554 310',
      role: 'driver',
      marketId: 'east_africa',
      verified: true,
      verificationStatus: 'approved',
      licenseNumber: 'EAC-ADR-8820',
      vehiclePlate: 'KDL 914 T',
      tankCapacityLitres: 24000,
      location: { lat: -1.3093, lng: 36.8548 },
      createdAt: now,
    },
    {
      id: 'usr-supplier-1',
      name: 'Kigali Energy Depot',
      email: 'dispatch@kigalienergy.demo.rw',
      phone: '+250 788 501 200',
      role: 'supplier',
      marketId: 'rwanda',
      verified: true,
      verificationStatus: 'approved',
      companyName: 'Kigali Energy Petroleum Ltd',
      licenseNumber: 'RURA-PET-2026-019',
      deliveryAddress: 'KK 15 Rd, Gikondo Industrial Zone, Kigali',
      location: { lat: -1.9765, lng: 30.0728 },
      createdAt: now,
    },
  ];

  const suppliers: SupplierProfile[] = [
    {
      id: 'sup-kigali-energy',
      userId: 'usr-supplier-1',
      name: 'Kigali Energy Depot',
      marketId: 'rwanda',
      city: 'Kigali',
      address: 'KK 15 Rd, Gikondo Industrial Zone, Kigali',
      location: { lat: -1.9765, lng: 30.0728 },
      licenseNumber: 'RURA-PET-2026-019',
      regulatoryAuthority: 'RURA',
      licenseDocumentName: 'RURA_Wholesale_Retail_License_2026.pdf',
      fireSafetyCertified: true,
      verified: true,
      verificationStatus: 'approved',
      rating: 4.9,
      reviewCount: 318,
      activeVehicles: 4,
      totalRevenueUsd: 184250,
    },
    {
      id: 'sup-nyabugogo-fuels',
      name: 'Nyabugogo Horizon Fuels',
      marketId: 'rwanda',
      city: 'Kigali',
      address: 'KN 1 Rd, Nyabugogo Commercial Terminal, Kigali',
      location: { lat: -1.9388, lng: 30.0442 },
      licenseNumber: 'RURA-PET-2026-074',
      regulatoryAuthority: 'RURA',
      licenseDocumentName: 'Nyabugogo_Fire_Hazmat_Permit.pdf',
      fireSafetyCertified: true,
      verified: true,
      verificationStatus: 'approved',
      rating: 4.7,
      reviewCount: 194,
      activeVehicles: 3,
      totalRevenueUsd: 112900,
    },
    {
      id: 'sup-east-africa-corridor',
      name: 'Nairobi-Kigali Corridor Supply',
      marketId: 'east_africa',
      city: 'Nairobi',
      address: 'Enterprise Rd, Industrial Area, Nairobi',
      location: { lat: -1.3093, lng: 36.8548 },
      licenseNumber: 'EPRA-BULK-9931',
      regulatoryAuthority: 'EPRA / EAC',
      licenseDocumentName: 'EAC_CrossBorder_Petroleum_License.pdf',
      fireSafetyCertified: true,
      verified: true,
      verificationStatus: 'approved',
      rating: 4.8,
      reviewCount: 245,
      activeVehicles: 8,
      totalRevenueUsd: 428000,
    },
    {
      id: 'sup-pan-africa-lagos',
      name: 'Atlantic Energy Terminals',
      marketId: 'africa',
      city: 'Lagos',
      address: 'Creek Rd, Apapa Tank Farm, Lagos',
      location: { lat: 6.4488, lng: 3.359 },
      licenseNumber: 'NMDPRA-AP-4410',
      regulatoryAuthority: 'NMDPRA',
      licenseDocumentName: 'NMDPRA_Bulk_Distribution_Cert.pdf',
      fireSafetyCertified: true,
      verified: true,
      verificationStatus: 'approved',
      rating: 4.8,
      reviewCount: 412,
      activeVehicles: 12,
      totalRevenueUsd: 890400,
    },
    {
      id: 'sup-global-jebel-ali',
      name: 'Meridian Global Marine & Fleet Fuels',
      marketId: 'worldwide',
      city: 'Dubai',
      address: 'Jebel Ali Free Zone South, Terminal 4, Dubai',
      location: { lat: 24.9857, lng: 55.0273 },
      licenseNumber: 'ENOC-ISO-9001-88',
      regulatoryAuthority: 'ISO / ADR Global',
      licenseDocumentName: 'Global_Hazmat_ISO9001_Certificate.pdf',
      fireSafetyCertified: true,
      verified: true,
      verificationStatus: 'approved',
      rating: 4.9,
      reviewCount: 604,
      activeVehicles: 18,
      totalRevenueUsd: 1640000,
    },
  ];

  const products: FuelProduct[] = [
    {
      id: 'prod-petrol-95',
      supplierId: 'sup-kigali-energy',
      supplierName: 'Kigali Energy Depot',
      category: 'petrol',
      name: 'Super Unleaded Petrol (PMS)',
      octaneOrGrade: 'RON 95 · UN 1203',
      description:
        'High-purity automotive gasoline delivered directly to passenger vehicles, generators, or private storage tanks.',
      pricePerLitreUsd: 1.18,
      deliveryFeeUsd: 3.5,
      minOrderLitres: 10,
      maxOrderLitres: 5000,
      stockLitres: 48500,
      tankCapacityLitres: 80000,
      isBulk: false,
      imageUrl: '/src/assets/images/product_petrol_nozzle_1796441001608.jpg',
    },
    {
      id: 'prod-diesel-ulsd',
      supplierId: 'sup-kigali-energy',
      supplierName: 'Kigali Energy Depot',
      category: 'diesel',
      name: 'Ultra-Low Sulfur Diesel (AGO)',
      octaneOrGrade: '50 ppm ULSD · UN 1202',
      description:
        'Clean-burning diesel formulated for commercial trucks, SUVs, agricultural machinery, and standby power generators.',
      pricePerLitreUsd: 1.12,
      deliveryFeeUsd: 4.0,
      minOrderLitres: 20,
      maxOrderLitres: 15000,
      stockLitres: 72000,
      tankCapacityLitres: 100000,
      isBulk: false,
      imageUrl: '/src/assets/images/product_diesel_fleet_1796441002003.jpg',
    },
    {
      id: 'prod-bulk-diesel',
      supplierId: 'sup-nyabugogo-fuels',
      supplierName: 'Nyabugogo Horizon Fuels',
      category: 'bulk_diesel',
      name: 'Bulk Commercial Fleet Diesel',
      octaneOrGrade: '50 ppm Commercial · 1,000L+',
      description:
        'Volume-discounted bulk diesel supply with metered pump calibration for transport companies, construction sites, and factories.',
      pricePerLitreUsd: 1.04,
      deliveryFeeUsd: 18.0,
      minOrderLitres: 1000,
      maxOrderLitres: 45000,
      stockLitres: 185000,
      tankCapacityLitres: 250000,
      isBulk: true,
      imageUrl: '/src/assets/images/product_bulk_depot_1796441002350.jpg',
    },
    {
      id: 'prod-kerosene-commercial',
      supplierId: 'sup-nyabugogo-fuels',
      supplierName: 'Nyabugogo Horizon Fuels',
      category: 'kerosene',
      name: 'Dual-Purpose Industrial Kerosene',
      octaneOrGrade: 'DPK Grade · UN 1223',
      description:
        'Certified industrial kerosene for agricultural drying, thermal processing, and licensed commercial facilities.',
      pricePerLitreUsd: 1.06,
      deliveryFeeUsd: 6.0,
      minOrderLitres: 50,
      maxOrderLitres: 20000,
      stockLitres: 14200,
      tankCapacityLitres: 60000,
      isBulk: false,
      imageUrl: '/src/assets/images/hero_fuel_tanker_1796441001113.jpg',
    },
    {
      id: 'prod-eac-diesel',
      supplierId: 'sup-east-africa-corridor',
      supplierName: 'Nairobi-Kigali Corridor Supply',
      category: 'bulk_diesel',
      name: 'East Africa Corridor Fleet Diesel',
      octaneOrGrade: 'EAC 50ppm · Cross-Border',
      description:
        'Contract fleet diesel across Kigali, Nairobi, Kampala, and Dar es Salaam corridors with digital seal verification.',
      pricePerLitreUsd: 1.08,
      deliveryFeeUsd: 14.0,
      minOrderLitres: 200,
      maxOrderLitres: 36000,
      stockLitres: 210000,
      tankCapacityLitres: 300000,
      isBulk: true,
      imageUrl: '/src/assets/images/product_diesel_fleet_1796441002003.jpg',
    },
    {
      id: 'prod-africa-petrol',
      supplierId: 'sup-pan-africa-lagos',
      supplierName: 'Atlantic Energy Terminals',
      category: 'petrol',
      name: 'Pan-African Commercial Petrol 95',
      octaneOrGrade: 'RON 95 · UN 1203',
      description:
        'Rapid metro tanker delivery for ride-hailing hubs, corporate campuses, and municipal fleets across major African cities.',
      pricePerLitreUsd: 0.96,
      deliveryFeeUsd: 8.5,
      minOrderLitres: 100,
      maxOrderLitres: 30000,
      stockLitres: 340000,
      tankCapacityLitres: 500000,
      isBulk: true,
      imageUrl: '/src/assets/images/product_petrol_nozzle_1796441001608.jpg',
    },
    {
      id: 'prod-global-hfo',
      supplierId: 'sup-global-jebel-ali',
      supplierName: 'Meridian Global Marine & Fleet Fuels',
      category: 'hfo',
      name: 'ISO Commercial Diesel & Heavy Fuel Supply',
      octaneOrGrade: 'ISO 8217 / ULSD · Bulk',
      description:
        'Worldwide scheduled tanker supply for industrial plants, construction megaprojects, and maritime/port logistics.',
      pricePerLitreUsd: 0.99,
      deliveryFeeUsd: 25.0,
      minOrderLitres: 1000,
      maxOrderLitres: 100000,
      stockLitres: 920000,
      tankCapacityLitres: 1200000,
      isBulk: true,
      imageUrl: '/src/assets/images/product_bulk_depot_1796441002350.jpg',
    },
  ];

  const vehicles: DeliveryVehicle[] = [
    {
      id: 'veh-1',
      supplierId: 'sup-kigali-energy',
      plateNumber: 'RAF 482 C',
      model: 'Scania P380 Hazmat Bowser',
      capacityLitres: 12000,
      compartmentCount: 3,
      hazmatCertExpiry: '2027-08-30',
      safetyInspectionStatus: 'Passed',
      assignedDriverId: 'usr-driver-1',
      assignedDriverName: 'Emmanuel Mugisha',
      status: 'En Route',
      currentLocation: { lat: -1.9612, lng: 30.0825 },
    },
    {
      id: 'veh-2',
      supplierId: 'sup-kigali-energy',
      plateNumber: 'RAG 119 E',
      model: 'Isuzu FVR Mobile Refueler',
      capacityLitres: 6000,
      compartmentCount: 2,
      hazmatCertExpiry: '2027-04-15',
      safetyInspectionStatus: 'Passed',
      status: 'Available',
      currentLocation: { lat: -1.9765, lng: 30.0728 },
    },
    {
      id: 'veh-3',
      supplierId: 'sup-east-africa-corridor',
      plateNumber: 'KDL 914 T',
      model: 'Mercedes Actros Bulk Tanker',
      capacityLitres: 24000,
      compartmentCount: 4,
      hazmatCertExpiry: '2027-11-20',
      safetyInspectionStatus: 'Passed',
      assignedDriverId: 'usr-driver-2',
      assignedDriverName: 'David Kiprop',
      status: 'Available',
      currentLocation: { lat: -1.3093, lng: 36.8548 },
    },
  ];

  const fleetVehicles: FleetVehicle[] = [
    {
      id: 'flt-1',
      corporateUserId: 'usr-corporate-1',
      plateNumber: 'RAC 701 K',
      vehicleType: 'Yutong 52-Seat Transit Bus',
      fuelCategory: 'diesel',
      monthlyLimitLitres: 4500,
      consumedThisMonthLitres: 3120,
      assignedDriver: 'Patrick Niyonsenga',
    },
    {
      id: 'flt-2',
      corporateUserId: 'usr-corporate-1',
      plateNumber: 'RAD 209 M',
      vehicleType: 'Sinotruk Howo Tipper',
      fuelCategory: 'bulk_diesel',
      monthlyLimitLitres: 6000,
      consumedThisMonthLitres: 4850,
      assignedDriver: 'Samuel Karangwa',
    },
    {
      id: 'flt-3',
      corporateUserId: 'usr-corporate-1',
      plateNumber: 'RAE 514 B',
      vehicleType: 'Toyota Hilux Field Support',
      fuelCategory: 'petrol',
      monthlyLimitLitres: 1200,
      consumedThisMonthLitres: 780,
      assignedDriver: 'Grace Mukamana',
    },
  ];

  const orders: FuelOrder[] = [
    {
      id: 'ord-fx-1042',
      invoiceNumber: 'INV-FX-2026-1042',
      transactionRef: 'MOMO-RW-8841209',
      marketId: 'rwanda',
      customerId: 'usr-customer-1',
      customerName: 'Aline Uwimana',
      customerPhone: '+250 788 340 112',
      isCorporate: false,
      supplierId: 'sup-kigali-energy',
      supplierName: 'Kigali Energy Depot',
      supplierLocation: { lat: -1.9765, lng: 30.0728 },
      productId: 'prod-petrol-95',
      productName: 'Super Unleaded Petrol (PMS)',
      fuelCategory: 'petrol',
      quantityLitres: 65,
      unitPriceUsd: 1.18,
      subtotalUsd: 76.7,
      deliveryFeeUsd: 3.5,
      commissionUsd: 3.07,
      taxUsd: 2.8,
      totalUsd: 83.0,
      paymentMethod: 'mtn_momo',
      paymentStatus: 'Paid',
      deliveryAddress: 'KG 7 Ave, Kigali Heights, Kigali',
      deliveryLocation: { lat: -1.9536, lng: 30.0918 },
      scheduleType: 'immediate',
      status: 'On the Way',
      driverId: 'usr-driver-1',
      driverName: 'Emmanuel Mugisha',
      driverPhone: '+250 783 210 890',
      vehiclePlate: 'RAF 482 C',
      driverLocation: { lat: -1.9612, lng: 30.0825 },
      etaMinutes: 11,
      distanceKm: 4.8,
      fraudRiskScore: 'Low',
      timeline: [
        {
          status: 'Pending',
          timestamp: new Date(Date.now() - 28 * 60000).toISOString(),
          note: 'Order placed with MTN MoMo verification.',
          actor: 'Aline Uwimana',
        },
        {
          status: 'Confirmed',
          timestamp: new Date(Date.now() - 25 * 60000).toISOString(),
          note: 'Depot confirmed tank batch & hazmat seal #RW-882.',
          actor: 'Kigali Energy Depot',
        },
        {
          status: 'Preparing',
          timestamp: new Date(Date.now() - 20 * 60000).toISOString(),
          note: 'Metered compartment loaded and sealed.',
          actor: 'Kigali Energy Depot',
        },
        {
          status: 'Dispatched',
          timestamp: new Date(Date.now() - 14 * 60000).toISOString(),
          note: 'Driver Emmanuel Mugisha departed Gikondo Depot.',
          actor: 'Smart Dispatch',
        },
        {
          status: 'On the Way',
          timestamp: new Date(Date.now() - 7 * 60000).toISOString(),
          note: 'En route via KN 5 Rd toward Kigali Heights.',
          actor: 'Emmanuel Mugisha',
        },
      ],
      createdAt: new Date(Date.now() - 28 * 60000).toISOString(),
    },
    {
      id: 'ord-fx-1039',
      invoiceNumber: 'INV-FX-2026-1039',
      transactionRef: 'CORP-NET30-5591',
      marketId: 'rwanda',
      customerId: 'usr-corporate-1',
      customerName: 'Jean-Paul Habimana',
      customerPhone: '+250 788 900 441',
      isCorporate: true,
      companyName: 'Kigali Metro Transport Ltd',
      supplierId: 'sup-nyabugogo-fuels',
      supplierName: 'Nyabugogo Horizon Fuels',
      supplierLocation: { lat: -1.9388, lng: 30.0442 },
      productId: 'prod-bulk-diesel',
      productName: 'Bulk Commercial Fleet Diesel',
      fuelCategory: 'bulk_diesel',
      quantityLitres: 3500,
      unitPriceUsd: 1.04,
      subtotalUsd: 3640.0,
      deliveryFeeUsd: 18.0,
      commissionUsd: 145.6,
      taxUsd: 120.0,
      totalUsd: 3778.0,
      paymentMethod: 'corporate_account',
      paymentStatus: 'Corporate Net-30',
      deliveryAddress: 'Kigali Special Economic Zone, Plot E4',
      deliveryLocation: { lat: -1.9495, lng: 30.1502 },
      scheduleType: 'scheduled',
      scheduledFor: 'Today 06:00 AM',
      status: 'Delivered',
      driverId: 'usr-driver-1',
      driverName: 'Emmanuel Mugisha',
      driverPhone: '+250 783 210 890',
      vehiclePlate: 'RAF 482 C',
      driverLocation: { lat: -1.9495, lng: 30.1502 },
      etaMinutes: 0,
      distanceKm: 13.4,
      proofOfDelivery: {
        recipientName: 'Jean-Paul Habimana',
        verificationCode: 'FX-9410',
        meteredLitres: 3500,
        groundingWireVerified: true,
        fireExtinguisherChecked: true,
        confirmedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
      },
      rating: 5,
      reviewComment: 'Zero spillage, calibrated meter matched our fleet gauge.',
      fraudRiskScore: 'Low',
      timeline: [
        {
          status: 'Pending',
          timestamp: new Date(Date.now() - 7 * 3600000).toISOString(),
          note: 'Bulk corporate purchase order submitted.',
          actor: 'Kigali Metro Transport Ltd',
        },
        {
          status: 'Confirmed',
          timestamp: new Date(Date.now() - 6.5 * 3600000).toISOString(),
          note: 'Corporate Net-30 credit approved.',
          actor: 'Nyabugogo Horizon Fuels',
        },
        {
          status: 'Delivered',
          timestamp: new Date(Date.now() - 4 * 3600000).toISOString(),
          note: 'e-POD signed & grounding safety checklist passed.',
          actor: 'Emmanuel Mugisha',
        },
      ],
      createdAt: new Date(Date.now() - 7 * 3600000).toISOString(),
    },
  ];

  const tickets: SupportTicket[] = [
    {
      id: 'tkt-201',
      userId: 'usr-corporate-1',
      userName: 'Kigali Metro Transport Ltd',
      orderId: 'ord-fx-1039',
      category: 'Billing & MoMo',
      subject: 'Add 2 additional Scania buses to Net-30 fleet allowance',
      message:
        'Requesting monthly fleet limit increase from 11,700L to 16,500L for newly registered transit buses.',
      status: 'Open',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ];

  const settings: PlatformSettings = {
    commissionRatePercent: 4.0,
    baseDeliveryFeeUsd: 3.5,
    taxRatePercent: 3.5,
    emergencyHotline: '+250 788 112 911 (24/7 Hazmat Response)',
  };

  return {
    adminPasswordHash: null,
    users,
    suppliers,
    products,
    vehicles,
    fleetVehicles,
    orders,
    tickets,
    settings,
  };
}

class Store {
  private state: DatabaseState;

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.products)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh initial state if file is unreadable
    }
    const fresh = buildInitialState();
    this.save(fresh);
    return fresh;
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public save(nextState?: DatabaseState): void {
    if (nextState) {
      this.state = nextState;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  public getMarket(marketId?: string): MarketConfig {
    return MARKETS.find((m) => m.id === (marketId as LaunchMarketId)) || MARKETS[0];
  }
}

export const dbStore = new Store();
