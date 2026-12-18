/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, RefreshCw } from 'lucide-react';
import type { FuelOrder, LatLng, MarketConfig, SupplierProfile } from '../types';

function serializeLatLng(pt: LatLng | null | undefined): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  );
}

interface MapsPolylineInstance {
  setMap: (map: google.maps.Map | null) => void;
  getMap: () => google.maps.Map | null;
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number; strokeOpacity?: number }) => void;
}

interface ComputedRouteResult {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral;
  createPolylines: () => MapsPolylineInstance[];
}

interface RoutesLibraryTyped {
  Route: {
    computeRoutes: (req: {
      origin: LatLng;
      destination: LatLng;
      travelMode: string;
      fields: string[];
    }) => Promise<{ routes?: ComputedRouteResult[] }>;
  };
}

interface RouteOverlayProps {
  origin: LatLng;
  destination: LatLng;
  onRouteComputed?: (summary: { distanceMeters: number; durationMillis: number }) => void;
}

function RoutePolylineOverlay({ origin, destination, onRouteComputed }: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryTyped | null;
  const polylinesRef = useRef<MapsPolylineInstance[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<{ routes?: ComputedRouteResult[] }>;
  } | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onRouteComputedRef.current = onRouteComputed;
  });

  const originKey = serializeLatLng(origin);
  const destinationKey = serializeLatLng(destination);

  useEffect(() => {
    if (!originKey || !destinationKey || !routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: Promise<{ routes?: ComputedRouteResult[] }>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originRef.current.lat, lng: originRef.current.lng },
        destination: { lat: destinationRef.current.lat, lng: destinationRef.current.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) return;

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#F97316',
            strokeWeight: 5,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        onRouteComputedRef.current?.({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

interface LiveFuelMapProps {
  market: MarketConfig;
  suppliers: SupplierProfile[];
  activeOrder: FuelOrder | null;
  selectedDeliveryPin?: LatLng | null;
  onMapPickLocation?: (coords: LatLng) => void;
  heightClassName?: string;
}

export function LiveFuelMap({
  market,
  suppliers,
  activeOrder,
  selectedDeliveryPin,
  onMapPickLocation,
  heightClassName = 'h-[440px]',
}: LiveFuelMapProps) {
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<{
    distanceMeters: number;
    durationMillis: number;
  } | null>(null);

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId) || null;
  const center = activeOrder
    ? activeOrder.driverLocation
    : selectedDeliveryPin || market.center;

  const zoom = activeOrder ? 13 : market.zoom;

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 ${heightClassName}`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={center}
        center={center}
        defaultZoom={zoom}
        zoom={zoom}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={(ev) => {
          if (onMapPickLocation && ev.detail.latLng) {
            onMapPickLocation({
              lat: Number(ev.detail.latLng.lat.toFixed(6)),
              lng: Number(ev.detail.latLng.lng.toFixed(6)),
            });
          }
        }}
        style={{ width: '100%', height: '100%' }}
      >
        {suppliers.map((sup) => (
          <AdvancedMarker
            key={sup.id}
            position={sup.location}
            title={sup.name}
            onClick={() => setSelectedSupplierId(sup.id)}
          >
            <Pin background="#111318" borderColor="#F97316" glyphColor="#F97316" scale={0.95} />
          </AdvancedMarker>
        ))}

        {selectedSupplier && (
          <InfoWindow
            position={selectedSupplier.location}
            onCloseClick={() => setSelectedSupplierId(null)}
          >
            <div className="p-1 text-slate-900 max-w-[220px]">
              <p className="font-semibold text-sm">{selectedSupplier.name}</p>
              <p className="text-xs text-slate-600 mt-0.5">{selectedSupplier.address}</p>
              <p className="text-xs text-orange-600 font-medium mt-1">
                {selectedSupplier.licenseNumber} · ★ {selectedSupplier.rating}
              </p>
            </div>
          </InfoWindow>
        )}

        {selectedDeliveryPin && !activeOrder && (
          <AdvancedMarker position={selectedDeliveryPin} title="Selected Drop-off Pin">
            <Pin background="#EA580C" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.1} />
          </AdvancedMarker>
        )}

        {activeOrder && (
          <>
            <AdvancedMarker
              position={activeOrder.supplierLocation}
              title={`Origin: ${activeOrder.supplierName}`}
            >
              <Pin background="#1E293B" borderColor="#94A3B8" glyphColor="#FFFFFF" scale={0.95} />
            </AdvancedMarker>

            <AdvancedMarker
              position={activeOrder.deliveryLocation}
              title={`Drop-off: ${activeOrder.deliveryAddress}`}
            >
              <Pin background="#16A34A" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.1} />
            </AdvancedMarker>

            <AdvancedMarker
              position={activeOrder.driverLocation}
              title={`Tanker: ${activeOrder.driverName || 'Assigned Driver'}`}
            >
              <div className="flex items-center gap-1.5 rounded-lg bg-[#111318] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg border border-orange-500">
                <Navigation className="h-3.5 w-3.5 text-orange-400" />
                <span>{activeOrder.vehiclePlate || 'Tanker'}</span>
              </div>
            </AdvancedMarker>

            <RoutePolylineOverlay
              origin={activeOrder.driverLocation}
              destination={activeOrder.deliveryLocation}
              onRouteComputed={setRouteMetrics}
            />
          </>
        )}
      </GoogleMap>

      {activeOrder && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#111318]/92 px-4 py-2.5 text-white backdrop-blur-sm border border-white/10">
          <div className="flex items-center gap-3">
            <Navigation className="h-4 w-4 text-orange-400 shrink-0" />
            <div>
              <p className="text-xs font-semibold tracking-wide text-orange-400">
                {activeOrder.invoiceNumber} · {activeOrder.status}
              </p>
              <p className="text-xs text-slate-200 truncate max-w-[320px]">
                {activeOrder.driverName || 'Pending driver'} ({activeOrder.vehiclePlate || 'Unassigned'}) → {activeOrder.deliveryAddress}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-right font-mono-tabular">
            <div>
              <p className="text-[11px] text-slate-400">Remaining</p>
              <p className="text-sm font-semibold">
                {routeMetrics
                  ? `${(routeMetrics.distanceMeters / 1000).toFixed(1)} km`
                  : `${activeOrder.distanceKm} km`}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Est. Arrival</p>
              <p className="text-sm font-semibold text-orange-400">
                {activeOrder.status === 'Delivered'
                  ? 'Arrived'
                  : routeMetrics
                    ? `${Math.max(1, Math.round(routeMetrics.durationMillis / 60000))} min`
                    : `${activeOrder.etaMinutes} min`}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AddressAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  onPlacePicked: (address: string, location: LatLng) => void;
  regionCode: string;
  placeholder?: string;
}

export function AddressAutocompleteInput({
  value,
  onChange,
  onPlacePicked,
  regionCode,
  placeholder = 'Search delivery street, industrial zone, or landmark...',
}: AddressAutocompleteProps) {
  const placesLib = useMapsLibrary('places');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const trimmed = value.trim();

  useEffect(() => {
    if (!placesLib || !isOpen) return;
    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setErrorMsg(null);
      return;
    }

    const requestKey = `${trimmed}::${regionCode}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        region: regionCode,
      })
        .then((res) => {
          if (cancelled) return;
          setErrorMsg(null);
          setSuggestions(res.suggestions || []);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setErrorMsg('Address lookup unavailable right now.');
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, trimmed, regionCode, isOpen, retryCount]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['formattedAddress', 'displayName', 'location'],
        });
        const label = place.formattedAddress || place.displayName || pred.text.text;
        const loc = place.location;
        if (loc) {
          onPlacePicked(label, { lat: loc.lat(), lng: loc.lng() });
        } else {
          onChange(label);
        }
        setIsOpen(false);
        setSuggestions([]);
        sessionTokenRef.current = null;
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onChange(pred.text.text);
        setIsOpen(false);
      }
    },
    [onChange, onPlacePicked]
  );

  return (
    <div className="relative">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
        />
      </div>

      {isOpen && suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-orange-50 hover:text-slate-900"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                  <span>{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {errorMsg && (
        <div className="mt-1 flex items-center gap-2 text-xs text-amber-700">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setRetryCount((c) => c + 1);
            }}
            className="inline-flex items-center gap-1 font-medium text-orange-600 hover:underline"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}
    </div>
  );
}
