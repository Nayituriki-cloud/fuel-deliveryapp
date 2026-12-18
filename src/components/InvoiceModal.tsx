import React from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { formatLitres, formatMoney, PAYMENT_LABELS } from '../lib/format';
import type { FuelOrder, MarketConfig } from '../types';

interface InvoiceModalProps {
  order: FuelOrder | null;
  market: MarketConfig;
  onClose: () => void;
}

export function InvoiceModal({ order, market, onClose }: InvoiceModalProps) {
  if (!order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#111318] px-6 py-4 text-white">
          <div>
            <p className="text-xs font-medium text-orange-400">Digital Petroleum Tax Invoice</p>
            <h2 className="text-lg font-semibold font-mono-tabular">{order.invoiceNumber}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs text-slate-500">Billed To</p>
              <p className="font-semibold text-slate-900">
                {order.companyName ? `${order.companyName} (${order.customerName})` : order.customerName}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">{order.customerPhone}</p>
              <p className="text-xs text-slate-600">{order.deliveryAddress}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Licensed Fuel Supplier</p>
              <p className="font-semibold text-slate-900">{order.supplierName}</p>
              <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                TXN: {order.transactionRef}
              </p>
              <p className="text-xs text-slate-600">
                {PAYMENT_LABELS[order.paymentMethod].label} · {order.paymentStatus}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 font-medium">Fuel Product</th>
                  <th className="py-2 font-medium text-right">Quantity</th>
                  <th className="py-2 font-medium text-right">Unit Price</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-tabular">
                <tr>
                  <td className="py-3 font-sans">
                    <p className="font-medium text-slate-900">{order.productName}</p>
                    <p className="text-xs text-slate-500">
                      Dispatch: {order.scheduleType === 'scheduled' ? order.scheduledFor : 'Immediate'} · Distance {order.distanceKm} km
                    </p>
                  </td>
                  <td className="py-3 text-right">{formatLitres(order.quantityLitres)}</td>
                  <td className="py-3 text-right">{formatMoney(order.unitPriceUsd, market)}</td>
                  <td className="py-3 text-right font-medium">
                    {formatMoney(order.subtotalUsd, market)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="ml-auto max-w-xs space-y-1.5 border-t border-slate-200 pt-3 font-mono-tabular text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Fuel Subtotal</span>
              <span>{formatMoney(order.subtotalUsd, market)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Hazmat Tanker Delivery</span>
              <span>{formatMoney(order.deliveryFeeUsd, market)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Regulatory & VAT</span>
              <span>{formatMoney(order.taxUsd, market)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <span>Total Settled</span>
              <span className="text-orange-600">{formatMoney(order.totalUsd, market)}</span>
            </div>
          </div>

          {order.proofOfDelivery && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Electronic Proof of Delivery Confirmed
              </div>
              <p>
                Signed by {order.proofOfDelivery.recipientName} · Verification Code{' '}
                <span className="font-mono-tabular font-semibold">
                  {order.proofOfDelivery.verificationCode}
                </span>{' '}
                · Metered {formatLitres(order.proofOfDelivery.meteredLitres)}
              </p>
              <p className="text-emerald-700">
                Static grounding wire & fire extinguisher safety inspection verified on site.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
