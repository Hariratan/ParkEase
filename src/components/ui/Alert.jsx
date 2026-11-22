import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react';
import { classNames } from '../../lib/format';

const TONES = {
  info: {
    wrapper: 'border-navy-100 bg-navy-50/70 text-navy-800',
    icon: Info,
    iconColor: 'text-navy-600',
  },
  success: {
    wrapper: 'border-success-100 bg-success-50 text-success-700',
    icon: CheckCircle2,
    iconColor: 'text-success-600',
  },
  warning: {
    wrapper: 'border-warning-100 bg-warning-50 text-warning-700',
    icon: TriangleAlert,
    iconColor: 'text-warning-600',
  },
  danger: {
    wrapper: 'border-danger-100 bg-danger-50 text-danger-700',
    icon: XCircle,
    iconColor: 'text-danger-600',
  },
};

export default function Alert({ tone = 'info', title, children, className, icon }) {
  const config = TONES[tone] || TONES.info;
  const Icon = icon || config.icon;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={classNames('flex gap-3 rounded-xl border p-4', config.wrapper, className)}
    >
      <Icon className={classNames('mt-0.5 h-5 w-5 shrink-0', config.iconColor)} aria-hidden="true" />
      <div className="min-w-0 space-y-1 text-sm leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-[13px] leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}
