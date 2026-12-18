import React from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, Flame, PhoneCall, ShieldCheck } from 'lucide-react';
import type { MarketConfig, PlatformSettings } from '../types';

interface SafetyComplianceViewProps {
  market: MarketConfig;
  settings: PlatformSettings;
}

export function SafetyComplianceView({ market, settings }: SafetyComplianceViewProps) {
  const protocols = [
    {
      title: '01. Regulatory Supplier Licensing',
      detail: `Only petroleum depots holding active permits from ${market.regulatoryBody} and valid municipal fire-marshal clearance can list fuel or dispatch tankers.`,
      icon: FileCheck2,
    },
    {
      title: '02. Hazmat Tanker & Driver Certification',
      detail:
        'Drivers must pass ADR / UN-1202 (Diesel) and UN-1203 (Petrol) hazardous-materials training, carry calibrated digital flow meters, and maintain multi-compartment sealed tanks.',
      icon: ShieldCheck,
    },
    {
      title: '03. Electrostatic Grounding & Fire Prevention',
      detail:
        'Every delivery requires static earthing clamp attachment, engine shut-off within 15 meters, wheel chocks, and Class-B dry powder fire extinguisher readiness before nozzle flow opens.',
      icon: Flame,
    },
    {
      title: '04. Emergency Spill & Consumer Protection',
      detail:
        'Live GPS geofencing tracks every active tanker. Sealed meter receipts guarantee exact litre volume, and spill containment kits are mandatory aboard every vehicle.',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-[#111318] p-6 sm:p-8 text-white">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-orange-400">
              Hazardous Petroleum Compliance · {market.name}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Safety, Environmental & Legal Standards
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Fuel Express enforces strict chain-of-custody verification, environmental containment, and local petroleum transport regulations across every delivery.
            </p>
          </div>
          <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 px-4 py-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
              <PhoneCall className="h-4 w-4" />
              24/7 Emergency Hazmat Dispatch
            </div>
            <p className="mt-1 font-mono-tabular text-sm font-semibold text-white">
              {settings.emergencyHotline}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {protocols.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5"
            >
              <div className="flex items-center gap-2.5">
                <Icon className="h-5 w-5 text-orange-600 shrink-0" />
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">
          Mandatory On-Site Delivery Checklist (Verified in Driver e-POD)
        </h3>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs text-slate-700">
          {[
            'Static grounding cable connected to receiving tank/chassis',
            '9 kg ABC / CO2 fire extinguisher positioned within 3 m',
            'No open flames or active ignition within 15 m perimeter',
            'Digital flow meter zeroed and sealed prior to discharge',
          ].map((check) => (
            <div
              key={check}
              className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{check}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
