import React from 'react';
import {
  CheckCircle2,
  Info,
  Lock,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { DEMO_PULSE_HISTORY } from '../data/communityData';
import { EASE_SMOOTH } from '../components/common/MotionPrimitives';

const WEEKLY_CHART_POINTS = [
  { day: 'Mon', x: 20, y: 78 },
  { day: 'Tue', x: 70, y: 66 },
  { day: 'Wed', x: 120, y: 72 },
  { day: 'Thu', x: 170, y: 50 },
  { day: 'Fri', x: 220, y: 44 },
  { day: 'Sat', x: 270, y: 34 },
  { day: 'Sun', x: 320, y: 20 },
];

export const PulsePage: React.FC = () => {
  const { user } = useSyntonia();

  const polylinePoints = WEEKLY_CHART_POINTS.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-6">
      {/* Dark Navy & Electric Blue Hero Panel matching UI Reference */}
      <section className="bg-gradient-to-b from-[#070B34] via-[#0B1462] to-[#0509F9] text-white rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between text-xs text-blue-200">
          <span className="font-semibold">Your Pulse</span>
          <span className="font-mono">@{user.username} · Illustrative Demo</span>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Hexagonal Pulse Crest */}
          <div className="lg:col-span-5 flex flex-col items-center text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="relative w-40 h-44 flex items-center justify-center"
            >
              <svg viewBox="0 0 160 176" className="w-full h-full" aria-hidden="true">
                <defs>
                  <linearGradient id="pulseHexBorder" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FDE047" />
                    <stop offset="50%" stopColor="#38BDF8" />
                    <stop offset="100%" stopColor="#6366F1" />
                  </linearGradient>
                </defs>
                <polygon
                  points="80,6 150,46 150,130 80,170 10,130 10,46"
                  fill="#0A124D"
                  stroke="url(#pulseHexBorder)"
                  strokeWidth="4.5"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Zap className="w-6 h-6 text-amber-300 fill-amber-300 mb-1" />
                <span className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums">
                  {user.pulseScore.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-blue-200 mt-0.5">Pulse</span>
              </div>
            </motion.div>

            <p className="mt-2 text-sm font-medium text-blue-100">
              Active positive contributor in the community
            </p>
          </div>

          {/* Mon–Sun Illustrative Activity Line Graph matching UI Reference */}
          <div className="lg:col-span-7 bg-white/8 border border-white/15 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-blue-100">
                7-Day Illustrative Activity Trend
              </p>
              <span className="text-[11px] text-blue-200">Backend-controlled scoring</span>
            </div>

            <svg viewBox="0 0 340 108" className="w-full h-32" aria-label="Illustrative weekly Pulse activity trend">
              <line x1="15" y1="88" x2="325" y2="88" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
              <motion.polyline
                fill="none"
                stroke="#93C5FD"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylinePoints}
                initial={{ pathLength: 0, opacity: 0.35 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, ease: EASE_SMOOTH }}
              />
              {WEEKLY_CHART_POINTS.map((pt, idx) => (
                <g key={pt.day}>
                  <motion.circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#FFFFFF"
                    stroke="#0509F9"
                    strokeWidth="2"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.12 + idx * 0.05, duration: 0.2, ease: EASE_SMOOTH }}
                  />
                  <text
                    x={pt.x}
                    y="103"
                    textAnchor="middle"
                    fill="#CBD5E1"
                    fontSize="10"
                    fontFamily="sans-serif"
                  >
                    {pt.day}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </section>

      {/* Non-Monetary Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
        <Info className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Non-Monetary Status Notice:</strong> Pulse is a reputation indicator—not a wallet, currency, or withdrawable balance. Values displayed are illustrative demonstration data; final scoring formulas and anti-manipulation controls are enforced on Syntonía’s backend.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* How to Increase Your Pulse (matching UI reference) */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-[#0B1238]">
            How to Increase Your Pulse
          </h2>

          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Post valuable & educational content</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Get genuine engagement from unique peers</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Help other users in housing & career threads</span>
            </li>
          </ul>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0509F9]" />
              <span>Protected From Manipulation</span>
            </p>
            <p className="leading-relaxed">
              Spam posting, rapid self-liking, follow/unfollow loops, and coordinated engagement exchanges do not earn Pulse.
            </p>
            <p className="flex items-center gap-1.5 text-slate-500">
              <Lock className="w-3.5 h-3.5" />
              <span>Server-calculated scoring with daily limits & audit logs.</span>
            </p>
          </div>
        </section>

        {/* Pulse Activity History */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#0B1238]">
              Pulse Activity History (Illustrative)
            </h2>
            <span className="text-xs text-slate-500">Read-only ledger</span>
          </div>

          <div className="divide-y divide-slate-100">
            {DEMO_PULSE_HISTORY.map((entry, idx) => (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.2), ease: EASE_SMOOTH }}
                className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {entry.category} · {entry.date}
                  </p>
                  <p className="font-semibold text-sm text-slate-900 mt-0.5">{entry.action}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{entry.note}</p>
                </div>
                <span
                  className={`font-mono text-xs font-semibold whitespace-nowrap tabular-nums ${
                    entry.direction === 'increase' ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {entry.deltaLabel}
                </span>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
