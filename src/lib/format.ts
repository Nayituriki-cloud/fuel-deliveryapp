import type { MarketConfig, OrderStatus, PaymentMethod } from '../types';

export function formatMoney(usdAmount: number, market: MarketConfig): string {
  const converted = usdAmount * market.exchangeRateFromUsd;
  if (market.currency === 'RWF') {
    return `${Math.round(converted).toLocaleString()} RWF`;
  }
  return `$${converted.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatLitres(litres: number): string {
  return `${Math.round(litres).toLocaleString()} L`;
}

export const PAYMENT_LABELS: Record<PaymentMethod, { label: string; detail: string }> = {
  mtn_momo: { label: 'MTN MoMo', detail: 'Instant mobile money prompt' },
  airtel_money: { label: 'Airtel Money', detail: 'Mobile wallet checkout' },
  card: { label: 'Bank Card', detail: 'Visa / Mastercard 3DS' },
  bank_transfer: { label: 'Bank Transfer', detail: 'Direct RTGS / EFT settlement' },
  corporate_account: { label: 'Corporate Net-30', detail: 'Consolidated fleet billing' },
  cash: { label: 'Cash on Delivery', detail: 'Pay verified driver upon metering' },
};

export function getStatusStyle(status: OrderStatus): {
  text: string;
  dot: string;
} {
  switch (status) {
    case 'Delivered':
      return { text: 'text-emerald-700', dot: 'bg-emerald-600' };
    case 'On the Way':
    case 'Dispatched':
      return { text: 'text-orange-700', dot: 'bg-orange-600' };
    case 'Confirmed':
    case 'Preparing':
      return { text: 'text-amber-700', dot: 'bg-amber-500' };
    case 'Cancelled':
      return { text: 'text-rose-700', dot: 'bg-rose-600' };
    default:
      return { text: 'text-slate-700', dot: 'bg-slate-400' };
  }
}
