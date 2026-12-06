import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Calendar,
  ClipboardList,
  Clock,
  FileText,
  Lock,
  Mail,
  Phone,
  Plus,
  Receipt,
  ShieldCheck,
  User,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import { PartnerRole, PropertyCategory } from '../types/syntonia';
import { formatNaira, NIGERIAN_STATES } from '../utils/format';
import { EASE_SMOOTH, FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';

type PartnerTab = 'submit' | 'listings' | 'enquiries' | 'payments' | 'tenants' | 'reports';

export const PartnerPage: React.FC = () => {
  const {
    properties,
    partnerStatus,
    partnerRole,
    partnerSubmittedProperties,
    partnerRentals,
    partnerEnquiries,
    partnerMaintenance,
    submitPartnerApplication,
    submitPartnerProperty,
    setDemoPartnerStatus,
  } = useSyntonia();

  const [activeTab, setActiveTab] = useState<PartnerTab>('listings');

  const [appForm, setAppForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    residentialAddress: '',
    state: 'Lagos',
    role: 'Landlord' as PartnerRole,
    businessName: '',
    yearsExperience: '3',
    areasOfOperation: 'Lekki, Ikoyi, Yaba',
    propertiesManaged: '2',
    idType: 'National Identity Number (NIN)',
    idNumber: '',
    directRelationshipExplanation: '',
    directAuthAgreed: false,
  });
  const [appError, setAppError] = useState<string | null>(null);

  const [propForm, setPropForm] = useState({
    title: '',
    category: 'apartments' as PropertyCategory,
    propertyType: '2-Bedroom Flat',
    state: 'Lagos',
    city: 'Lekki',
    neighbourhood: '',
    addressDescription: '',
    priceNaira: '',
    duration: 'per annum' as 'per annum' | 'per night' | 'per month',
    bedrooms: 2,
    bathrooms: 2,
    toilets: 3,
    parkingSpaces: 1,
    furnishing: 'Unfurnished' as 'Furnished' | 'Semi-Furnished' | 'Unfurnished',
    electricityInfo: '',
    waterSupply: '',
    securityInfo: '',
    description: '',
    selectedImagesCount: 5,
  });
  const [propError, setPropError] = useState<string | null>(null);
  const [propSuccessRef, setPropSuccessRef] = useState<string | null>(null);

  const handleApplicationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppError(null);
    if (
      !appForm.fullName.trim() ||
      !appForm.email.trim() ||
      !appForm.phone.trim() ||
      !appForm.idNumber.trim() ||
      !appForm.directRelationshipExplanation.trim()
    ) {
      setAppError('Complete all required personal, verification, and direct relationship fields.');
      return;
    }
    if (!appForm.directAuthAgreed) {
      setAppError('You must confirm Syntonía’s Direct Representation Policy before applying.');
      return;
    }
    submitPartnerApplication({
      fullName: appForm.fullName,
      email: appForm.email,
      phone: appForm.phone,
      residentialAddress: appForm.residentialAddress,
      state: appForm.state,
      role: appForm.role,
      businessName: appForm.businessName,
      yearsExperience: appForm.yearsExperience,
      areasOfOperation: appForm.areasOfOperation,
      propertiesManaged: appForm.propertiesManaged,
      idType: appForm.idType,
      idNumber: appForm.idNumber,
    });
  };

  const handlePropertySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPropError(null);
    setPropSuccessRef(null);

    if (propForm.selectedImagesCount < 5 || propForm.selectedImagesCount > 10) {
      setPropError(
        'Submission rejected: Syntonía requires a minimum of 5 and a maximum of 10 property photographs.'
      );
      return;
    }

    if (!propForm.title.trim() || !propForm.neighbourhood.trim() || !propForm.priceNaira) {
      setPropError('Complete the property title, neighbourhood, and rental price.');
      return;
    }

    const duplicateMatch = properties.some(
      (p) =>
        p.neighbourhood.toLowerCase() === propForm.neighbourhood.trim().toLowerCase() &&
        p.title.toLowerCase() === propForm.title.trim().toLowerCase()
    );
    if (duplicateMatch) {
      setPropError(
        'Potential duplicate detected: An existing approved listing matches this title and neighbourhood. Flagged for administrative review.'
      );
      return;
    }

    const demoGallery = Array.from({ length: propForm.selectedImagesCount }, (_, idx) => ({
      id: `sub-img-${idx}`,
      url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg',
      caption: `Submitted property photograph ${idx + 1}`,
    }));

    const created = submitPartnerProperty({
      title: propForm.title.trim(),
      category: propForm.category,
      propertyType: propForm.propertyType,
      description:
        propForm.description.trim() ||
        'Submitted via Partner Portal awaiting Syntonía physical & document verification.',
      state: propForm.state,
      city: propForm.city,
      neighbourhood: propForm.neighbourhood.trim(),
      addressDescription: propForm.addressDescription.trim() || propForm.neighbourhood.trim(),
      priceNaira: Number(propForm.priceNaira),
      duration: propForm.duration,
      availability: 'Available',
      bedrooms: Number(propForm.bedrooms),
      bathrooms: Number(propForm.bathrooms),
      toilets: Number(propForm.toilets),
      parkingSpaces: Number(propForm.parkingSpaces),
      furnishing: propForm.furnishing,
      electricityInfo: propForm.electricityInfo.trim() || 'Prepaid meter',
      waterSupply: propForm.waterSupply.trim() || 'Borehole supply',
      securityInfo: propForm.securityInfo.trim() || 'Gated estate security',
      facilities: ['Gated Access', 'Prepaid Meter'],
      images: demoGallery,
      partnerRoleLabel: partnerRole || 'Landlord',
    });

    setPropSuccessRef(created.referenceId);
    setPropForm((prev) => ({
      ...prev,
      title: '',
      neighbourhood: '',
      addressDescription: '',
      priceNaira: '',
      description: '',
    }));
  };

  const totalCollected = partnerRentals
    .filter((r) => r.status === 'Settled via Syntonía')
    .reduce((sum, r) => sum + r.amountNaira, 0);

  return (
    <div className="space-y-6">
      {/* Header + Demo Verification Switcher */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0509F9] uppercase tracking-wider">
            Become a Partner · Role-Based Access
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238] mt-1">
            List Properties. Grow Your Business.
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Join as a verified landlord, direct caretaker, or direct agent connected to the landlord/caretaker. No intermediary-agent accounts are allowed.
          </p>
        </div>

        <div className="bg-[#F6F7FB] border border-slate-200 rounded-xl p-3 space-y-1.5 shrink-0">
          <p className="text-[11px] font-semibold text-slate-600">
            Demo Verification State Preview:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(['Not Applied', 'Pending Review', 'Approved'] as const).map((status) => {
              const isSelected = partnerStatus === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setDemoPartnerStatus(status, partnerRole || 'Landlord')}
                  className={`relative px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="partner-status-pill"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-full bg-[#0509F9]"
                    />
                  )}
                  <span className="relative z-10">{status}</span>
                </button>
              );
            })}
            {partnerStatus === 'Approved' && (
              <Link
                to="/partner-space"
                className="px-3 py-1 rounded-full bg-[#0B1238] text-white text-[11px] font-semibold hover:bg-slate-800"
              >
                Open Partner Space →
              </Link>
            )}
          </div>
        </div>
      </section>

      <AnimatePresence mode="wait">
        <motion.div
          key={partnerStatus}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        >
      {/* State 1: Partner Onboarding Form matching UI Reference */}
      {partnerStatus === 'Not Applied' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleApplicationSubmit}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <FormFeedbackBanner type="error" message={appError} />

            {/* 3-Button Segmented Role Selector matching UI Reference */}
            <div className="grid grid-cols-3 gap-2 p-1 rounded-full bg-[#F2F4F8]">
              {[
                { role: 'Landlord' as PartnerRole, label: 'Landlord' },
                { role: 'Direct Caretaker' as PartnerRole, label: 'Caretaker' },
                { role: 'Direct Agent' as PartnerRole, label: 'Direct Agent' },
              ].map((opt) => {
                const isSelected = appForm.role === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    onClick={() => setAppForm({ ...appForm, role: opt.role })}
                    className={`relative py-2 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="partner-role-pill"
                        transition={SPRING_TACTILE}
                        className="absolute inset-0 rounded-full bg-[#0509F9] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={appForm.fullName}
                  onChange={(e) => setAppForm({ ...appForm, fullName: e.target.value })}
                  placeholder="Full Legal Name *"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={appForm.email}
                  onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                  placeholder="Email Address *"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={appForm.phone}
                  onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })}
                  placeholder="Private Phone Number *"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appForm.businessName}
                  onChange={(e) => setAppForm({ ...appForm, businessName: e.target.value })}
                  placeholder="Business / Agency Name (Optional)"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <select
                  value={appForm.yearsExperience}
                  onChange={(e) => setAppForm({ ...appForm, yearsExperience: e.target.value })}
                  aria-label="Years of Experience"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0509F9]"
                >
                  <option value="1">1–2 Years of Experience</option>
                  <option value="3">3–5 Years of Experience</option>
                  <option value="6">6+ Years of Experience</option>
                </select>
              </div>

              <div>
                <select
                  value={appForm.state}
                  onChange={(e) => setAppForm({ ...appForm, state: e.target.value })}
                  aria-label="State"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0509F9]"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={appForm.idType}
                  onChange={(e) => setAppForm({ ...appForm, idType: e.target.value })}
                  aria-label="Government ID Type"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  <option>National Identity Number (NIN)</option>
                  <option>International Passport</option>
                  <option>Driver’s Licence</option>
                  <option>Voter’s Card</option>
                </select>
              </div>

              <div>
                <input
                  type="text"
                  required
                  value={appForm.idNumber}
                  onChange={(e) => setAppForm({ ...appForm, idNumber: e.target.value })}
                  placeholder="Government ID Number *"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <input
                  type="text"
                  required
                  value={appForm.residentialAddress}
                  onChange={(e) => setAppForm({ ...appForm, residentialAddress: e.target.value })}
                  placeholder="Residential Address & Areas of Operation *"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                required
                value={appForm.directRelationshipExplanation}
                onChange={(e) =>
                  setAppForm({ ...appForm, directRelationshipExplanation: e.target.value })
                }
                placeholder="Explain your direct relationship with the property (ownership, direct caretaking mandate, or direct connection to landlord/caretaker)..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={appForm.directAuthAgreed}
                onChange={(e) => setAppForm({ ...appForm, directAuthAgreed: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                I agree to the partner terms and confirm I am directly authorised to represent these properties (no intermediary-agent submissions).
              </span>
            </label>

            <motion.button
              type="submit"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_TACTILE}
              className="w-full h-11 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
            >
              Continue
            </motion.button>
          </form>

          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
            <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0509F9]" />
              <span>Verification & Privacy Rules</span>
            </h3>
            <ul className="space-y-2.5 text-slate-600 leading-relaxed">
              <li className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
                <span>Partner telephone numbers & IDs never appear publicly. Only Syntonía’s official number (09029056168) is shown on listings.</span>
              </li>
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#0509F9] shrink-0 mt-0.5" />
                <span>Applications enter Pending Review before listing access is activated.</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>Duplicate addresses and unverified listings are withheld from public browse.</span>
              </li>
            </ul>
          </aside>
        </div>
      )}

      {/* State 2: Pending Administrative Review */}
      {partnerStatus === 'Pending Review' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-2xl space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            Partner Application Pending Administrative Review
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your application as a <strong>{partnerRole || 'Property Partner'}</strong> has entered our verification queue. Property submission privileges remain locked until an authorised Syntonía administrator verifies your documents and telephone number.
          </p>
          <p className="text-xs text-slate-500">
            Switch to <strong>Approved</strong> in the Demo Verification State Preview above to explore the full Partner Workspace.
          </p>
        </section>
      )}

      {/* State 3: Approved Partner Dashboard */}
      {partnerStatus === 'Approved' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Verified Role</p>
              <p className="font-display font-bold text-lg text-[#0B1238] mt-1">
                {partnerRole || 'Landlord'}
              </p>
              <p className="text-[11px] text-emerald-700 mt-0.5">Approved Partner</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Settled Rent (Demo)</p>
              <p className="font-display font-bold text-lg text-[#0509F9] mt-1 tabular-nums">
                {formatNaira(totalCollected)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Remitted via Syntonía</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Active Enquiries</p>
              <p className="font-display font-bold text-lg text-[#0B1238] mt-1 tabular-nums">
                {partnerEnquiries.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Via Official WhatsApp Desk</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Open Maintenance</p>
              <p className="font-display font-bold text-lg text-[#0B1238] mt-1 tabular-nums">
                {partnerMaintenance.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Tracked requests</p>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: 'listings', label: 'Property Management', icon: Building2 },
              { id: 'submit', label: 'Submit Property', icon: Plus },
              { id: 'enquiries', label: 'Rental Enquiries', icon: ClipboardList },
              { id: 'payments', label: 'Rent & Payment Tracking', icon: Wallet },
              { id: 'tenants', label: 'Tenants & Maintenance', icon: Wrench },
              { id: 'reports', label: 'Income & Expense Report', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as PartnerTab)}
                  className={`relative inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isSelected
                      ? 'text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="partner-dash-tab"
                      transition={SPRING_TACTILE}
                      className="absolute inset-0 rounded-full bg-[#0509F9]"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
            >
          {activeTab === 'submit' && (
            <form
              onSubmit={handlePropertySubmit}
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
            >
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  Submit a New Property Listing
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Requires 5–10 photographs and enters <strong>Pending Admin Review</strong>.
                </p>
              </div>

              <FormFeedbackBanner type="error" message={propError} />
              <FormFeedbackBanner
                type="success"
                message={
                  propSuccessRef
                    ? `Property queued for administrative review (${propSuccessRef}). It remains withheld from public marketplace until approved.`
                    : null
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Property Title *</label>
                  <input
                    type="text"
                    required
                    value={propForm.title}
                    onChange={(e) => setPropForm({ ...propForm, title: e.target.value })}
                    placeholder="e.g. Spacious 3-Bed Terrace Duplex in Ikate"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    value={propForm.category}
                    onChange={(e) =>
                      setPropForm({ ...propForm, category: e.target.value as PropertyCategory })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="apartments">Apartment</option>
                    <option value="shortlets">Shortlet</option>
                    <option value="offices">Office Space</option>
                    <option value="shops">Shop / Retail</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State *</label>
                  <select
                    value={propForm.state}
                    onChange={(e) => setPropForm({ ...propForm, state: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Neighbourhood / Area *</label>
                  <input
                    type="text"
                    required
                    value={propForm.neighbourhood}
                    onChange={(e) => setPropForm({ ...propForm, neighbourhood: e.target.value })}
                    placeholder="e.g. Ikate, Lekki"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rental Price (₦) *</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={propForm.priceNaira}
                    onChange={(e) => setPropForm({ ...propForm, priceNaira: e.target.value })}
                    placeholder="e.g. 3500000"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Property Photographs Count * (Must be 5–10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={propForm.selectedImagesCount}
                    onChange={(e) =>
                      setPropForm({ ...propForm, selectedImagesCount: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Electricity Info</label>
                  <input
                    type="text"
                    value={propForm.electricityInfo}
                    onChange={(e) => setPropForm({ ...propForm, electricityInfo: e.target.value })}
                    placeholder="e.g. Band A + Prepaid meter"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Water Supply</label>
                  <input
                    type="text"
                    value={propForm.waterSupply}
                    onChange={(e) => setPropForm({ ...propForm, waterSupply: e.target.value })}
                    placeholder="e.g. Treated borehole"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Property Description</label>
                <textarea
                  rows={3}
                  value={propForm.description}
                  onChange={(e) => setPropForm({ ...propForm, description: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TACTILE}
                className="px-6 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
              >
                Submit Listing for Admin Review
              </motion.button>
            </form>
          )}

          {activeTab === 'listings' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-slate-900">
                  Managed & Submitted Listings
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('submit')}
                  className="text-xs font-semibold text-[#0509F9] hover:underline cursor-pointer"
                >
                  + New Submission
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Ref ID</th>
                      <th className="py-3 px-4 font-semibold">Property</th>
                      <th className="py-3 px-4 font-semibold">Location</th>
                      <th className="py-3 px-4 font-semibold text-right">Rent (₦)</th>
                      <th className="py-3 px-4 font-semibold">Approval Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...partnerSubmittedProperties, ...properties.slice(0, 3)].map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-slate-600">{item.referenceId}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{item.title}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {item.neighbourhood}, {item.state}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatNaira(item.priceNaira)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              item.approvalStatus === 'Approved'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.approvalStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'enquiries' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-base text-slate-900">
                Rental Enquiries (Routed via Syntonía Official Desk)
              </h2>
              <div className="divide-y divide-slate-100">
                {partnerEnquiries.map((enq) => (
                  <div key={enq.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {enq.prospectName} · {enq.propertyRef}
                      </p>
                      <p className="text-slate-600 mt-0.5">{enq.propertyTitle}</p>
                      <p className="text-slate-400 mt-0.5">
                        {enq.channel} · {enq.receivedAt}
                      </p>
                    </div>
                    <span className="font-semibold text-[#0509F9]">{enq.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="font-display font-bold text-base text-slate-900">
                  Rent Collection Records, Settlements & Receipts
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Receipt / Ref</th>
                      <th className="py-3 px-4 font-semibold">Tenant</th>
                      <th className="py-3 px-4 font-semibold">Property</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold">Settlement Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {partnerRentals.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-slate-600 inline-flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-[#0509F9]" />
                          {rec.receiptNo}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{rec.tenantName}</td>
                        <td className="py-3 px-4 text-slate-600">{rec.propertyTitle}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatNaira(rec.amountNaira)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700">{rec.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'tenants' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0509F9]" />
                  <span>Active Tenant Records</span>
                </h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {partnerRentals.map((r) => (
                    <div key={r.id} className="py-3">
                      <p className="font-semibold text-slate-900">{r.tenantName}</p>
                      <p className="text-slate-600">
                        {r.propertyRef} · {r.propertyTitle}
                      </p>
                      <p className="text-slate-400 mt-0.5">Next cycle / ref date: {r.dueDate}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#0509F9]" />
                  <span>Maintenance Requests</span>
                </h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {partnerMaintenance.map((m) => (
                    <div key={m.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{m.propertyRef}</span>
                        <span className="font-semibold text-[#0509F9]">{m.status}</span>
                      </div>
                      <p className="text-slate-700">{m.issue}</p>
                      <p className="text-slate-400">
                        {m.reportedBy} · Priority: {m.priority}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                Illustrative Income & Expense Summary (Demonstration Data)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
                  <p className="text-slate-500">Gross Settled Rent</p>
                  <p className="font-display font-bold text-xl text-slate-900 mt-1 tabular-nums">
                    {formatNaira(5260000)}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
                  <p className="text-slate-500">Logged Maintenance Expenses</p>
                  <p className="font-display font-bold text-xl text-slate-900 mt-1 tabular-nums">
                    {formatNaira(185000)}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200">
                  <p className="text-slate-500">Net Partner Settlement</p>
                  <p className="font-display font-bold text-xl text-emerald-700 mt-1 tabular-nums">
                    {formatNaira(5075000)}
                  </p>
                </div>
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
