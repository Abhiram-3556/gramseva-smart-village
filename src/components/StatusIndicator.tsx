import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Construction,
  Droplets,
  HelpCircle,
  ImageOff,
  Lightbulb,
  Trash2,
  Waves,
  Wrench,
} from 'lucide-react';
import {
  ComplaintCategory,
  ComplaintStatus,
  Language,
  VehicleStatus,
} from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: ComplaintCategory;
  className?: string;
}) {
  switch (category) {
    case 'damaged_roads':
      return <Construction className={className} />;
    case 'water':
      return <Droplets className={className} />;
    case 'drainage':
      return <Waves className={className} />;
    case 'streetlight':
      return <Lightbulb className={className} />;
    case 'garbage':
      return <Trash2 className={className} />;
    default:
      return <HelpCircle className={className} />;
  }
}

export function ComplaintStatusLabel({
  status,
  lang,
}: {
  status: ComplaintStatus;
  lang: Language;
}) {
  const t = getTranslations(lang);
  if (status === 'resolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{t.complaintStatuses.resolved}</span>
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369A1] whitespace-nowrap">
        <Wrench className="w-4 h-4 shrink-0" />
        <span>{t.complaintStatuses.in_progress}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] whitespace-nowrap">
      <Clock className="w-4 h-4 shrink-0" />
      <span>{t.complaintStatuses.pending}</span>
    </span>
  );
}

export function VehicleStatusLabel({
  status,
  lang,
}: {
  status: VehicleStatus;
  lang: Language;
}) {
  const t = getTranslations(lang);
  const colorClass =
    status === 'arrived' || status === 'completed'
      ? 'text-[#15803D]'
      : status === 'nearby'
      ? 'text-[#0284C7]'
      : 'text-[#B45309]';

  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${colorClass} whitespace-nowrap`}>
      <span>{t.vehicleStatuses[status]}</span>
    </span>
  );
}

export function ResilientPhoto({
  src,
  alt,
  className = 'w-full h-44 object-cover',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-[#EBF5FA] flex flex-col items-center justify-center text-[#5B756D] p-4`}
      >
        <ImageOff className="w-6 h-6 mb-1.5 opacity-70" />
        <span className="text-xs text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
