import React, { useEffect, useState } from 'react';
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
import { PartnerRole, PropertyCategory, PropertyGalleryItem } from '../types/syntonia';
import { formatNaira, NIGERIAN_STATES } from '../utils/format';
import { EASE_SMOOTH, FormFeedbackBanner, SPRING_TACTILE } from '../components/common/MotionPrimitives';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import {
  sanitizeNumericInput,
  validateEmail,
  validateFullName,
  validateNumberRule,
  validatePhoneNumber,
  validateTextRule,
} from '../utils/validation';
import { FieldError } from '../components/common/ValidationMessage';
import { PropertyImageManager } from '../components/common/MediaUploaders';
import { isSupabaseAuthConfigured } from '../services/authService';
import { fetchMyPartnerApplication } from '../services/partnerService';

type PartnerTab = 'submit' | 'listings' | 'enquiries' | 'payments' | 'tenants' | 'reports';

const PARTNER_SAMPLE_GALLERY: PropertyGalleryItem[] = [
  { id: 'sg-1', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Living Area' },
  { id: 'sg-2', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Kitchen & Dining' },
  { id: 'sg-3', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Building Exterior' },
  { id: 'sg-4', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Primary Bedroom' },
  { id: 'sg-5', url: '/src/assets/images/vi_office_space_1796466980900.jpg', caption: 'Interior View' },
];

export const PartnerPage: React.FC = () => {
  const {
    user,
    partnerStatus,
    partnerRole,
    partnerRejectionReason,
    partnerManagedListings,
    partnerRentals,
    partnerEnquiries,
    partnerMaintenance,
    submitPartnerApplication,
    refreshPartnerApplicationStatus,
    refreshPartnerSpaceListings,
    createPartnerSpaceListing,
    setDemoPartnerStatus,
  } = useSyntonia();

  const supabaseActive = isSupabaseAuthConfigured();
  const [activeTab, setActiveTab] = useState<PartnerTab>('listings');
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [loadingExistingApp, setLoadingExistingApp] = useState(false);

  useEffect(() => {
    if (supabaseActive) {
      void refreshPartnerApplicationStatus();
    }
  }, [supabaseActive, refreshPartnerApplicationStatus]);

  useEffect(() => {
    if (partnerStatus !== 'Rejected' && isResubmitting) {
      setIsResubmitting(false);
    }
  }, [partnerStatus, isResubmitting]);

  useEffect(() => {
    if (partnerStatus === 'Approved') {
      void refreshPartnerSpaceListings();
    }
  }, [partnerStatus, refreshPartnerSpaceListings]);

  const [appForm, setAppForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    residentialAddress: '',
    state: 'Lagos',
    role: 'Landlord' as PartnerRole,
    businessName: '',
    yearsExperience: '3',
    areasOfOperation: '',
    propertiesManaged: '',
    idType: 'National Identity Number (NIN)',
    idNumberLast4: '',
    directRelationshipExplanation: '',
    directAuthAgreed: false,
  });

  useEffect(() => {
    if (!supabaseActive) return;
    setAppForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.fullName || '',
      email: prev.email || user.email || '',
      phone: prev.phone || user.phone || '',
      state: prev.state || user.state || 'Lagos',
    }));
  }, [supabaseActive, user.fullName, user.email, user.phone, user.state]);

  const [appError, setAppError] = useState<string | null>(null);
  const [appSubmitting, setAppSubmitting] = useState(false);
  const [appFieldErrors, setAppFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    phone?: string;
    idNumberLast4?: string;
    residentialAddress?: string;
    directRelationshipExplanation?: string;
    directAuthAgreed?: string;
  }>({});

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
    images: [] as PropertyGalleryItem[],
  });
  const [propError, setPropError] = useState<string | null>(null);
  const [propSubmitting, setPropSubmitting] = useState(false);
  const [propSuccessRef, setPropSuccessRef] = useState<string | null>(null);
  const [propFieldErrors, setPropFieldErrors] = useState<{
    title?: string;
    neighbourhood?: string;
    priceNaira?: string;
    description?: string;
    images?: string;
  }>({});

  const clearAppFieldError = (key: keyof typeof appFieldErrors) => {
    setAppFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (appError) setAppError(null);
  };

  const clearPropFieldError = (key: keyof typeof propFieldErrors) => {
    setPropFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (propError) setPropError(null);
  };

  const handleStartResubmit = async () => {
    if (!supabaseActive) {
      await setDemoPartnerStatus('Not Applied', partnerRole || 'Landlord');
      return;
    }

    setAppError(null);
    setLoadingExistingApp(true);
    try {
      const existing = await fetchMyPartnerApplication();
      if (existing) {
        setAppForm({
          fullName: existing.fullLegalName,
          email: existing.contactEmail,
          phone: existing.contactPhone,
          residentialAddress: existing.residentialAddress,
          state: existing.state || 'Lagos',
          role: existing.partnerRole,
          businessName: existing.businessOrAgencyName,
          yearsExperience: existing.yearsExperience || '3',
          areasOfOperation: existing.areasOfOperation,
          propertiesManaged: existing.propertiesManagedEstimate,
          idType: existing.idType || 'National Identity Number (NIN)',
          idNumberLast4: existing.idNumberLast4,
          directRelationshipExplanation: existing.directRelationshipExplanation,
          directAuthAgreed: false,
        });
      }
      setIsResubmitting(true);
    } catch (err) {
      setAppError(
        err instanceof Error
          ? err.message
          : 'Unable to load your previous application details.'
      );
      setIsResubmitting(true);
    } finally {
      setLoadingExistingApp(false);
    }
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppError(null);

    const nextErrors: typeof appFieldErrors = {};
    const nameCheck = validateFullName(appForm.fullName);
    if (!nameCheck.valid) nextErrors.fullName = nameCheck.error;

    const emailCheck = validateEmail(appForm.email);
    if (!emailCheck.valid) nextErrors.email = emailCheck.error;

    const phoneCheck = validatePhoneNumber(appForm.phone, true);
    if (!phoneCheck.valid) nextErrors.phone = phoneCheck.error;

    const cleanLast4 = appForm.idNumberLast4.trim().replace(/\s+/g, '');
    if (
      cleanLast4.length < 2 ||
      cleanLast4.length > 8 ||
      !/^[a-zA-Z0-9-]+$/.test(cleanLast4)
    ) {
      nextErrors.idNumberLast4 =
        'Enter only the last 4 digits (2–8 characters) of your government ID number.';
    }

    const addrCheck = validateTextRule('addressDescription', appForm.residentialAddress);
    if (!addrCheck.valid) nextErrors.residentialAddress = addrCheck.error;

    const relCheck = validateTextRule(
      'partnerRelationshipExplanation',
      appForm.directRelationshipExplanation
    );
    if (!relCheck.valid) nextErrors.directRelationshipExplanation = relCheck.error;

    if (!appForm.directAuthAgreed) {
      nextErrors.directAuthAgreed =
        'Confirm Syntonía’s Direct Representation Policy to continue.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setAppFieldErrors(nextErrors);
      return;
    }

    setAppFieldErrors({});
    setAppSubmitting(true);
    try {
      await submitPartnerApplication({
        fullName: nameCheck.cleanedText || appForm.fullName.trim(),
        email: emailCheck.cleanedText || appForm.email.trim(),
        phone: phoneCheck.cleanedText || appForm.phone.trim(),
        residentialAddress: addrCheck.cleanedText || appForm.residentialAddress.trim(),
        state: appForm.state,
        role: appForm.role,
        businessName: appForm.businessName.trim(),
        yearsExperience: appForm.yearsExperience,
        areasOfOperation: appForm.areasOfOperation.trim(),
        propertiesManaged: appForm.propertiesManaged.trim(),
        idType: appForm.idType,
        idNumberLast4: cleanLast4,
        directRelationshipExplanation:
          relCheck.cleanedText || appForm.directRelationshipExplanation.trim(),
        directAuthAgreed: appForm.directAuthAgreed,
      });
      setIsResubmitting(false);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to submit partner application.');
    } finally {
      setAppSubmitting(false);
    }
  };

  const handlePropertySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPropError(null);
    setPropSuccessRef(null);

    const nextErrors: typeof propFieldErrors = {};

    const titleCheck = validateTextRule('propertyTitle', propForm.title);
    if (!titleCheck.valid) nextErrors.title = titleCheck.error;

    const hoodCheck = validateTextRule('locationText', propForm.neighbourhood);
    if (!hoodCheck.valid) nextErrors.neighbourhood = 'Enter the property neighbourhood or area.';

    const priceCheck = validateNumberRule('propertyPrice', propForm.priceNaira);
    if (!priceCheck.valid) nextErrors.priceNaira = priceCheck.error;

    const descCheck = validateTextRule('propertyDescription', propForm.description);
    if (!descCheck.valid) nextErrors.description = descCheck.error;

    const minImg = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
    const maxImg = VALIDATION_CONFIG.media.propertyImage.maxCount;
    if (propForm.images.length < minImg || propForm.images.length > maxImg) {
      nextErrors.images = `Upload between ${minImg} and ${maxImg} property photographs.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setPropFieldErrors(nextErrors);
      return;
    }

    const duplicateMatch = partnerManagedListings.some(
      (p) =>
        p.neighbourhood.toLowerCase() === (hoodCheck.cleanedText || propForm.neighbourhood.trim()).toLowerCase() &&
        p.title.toLowerCase() === (titleCheck.cleanedText || propForm.title.trim()).toLowerCase()
    );
    if (duplicateMatch) {
      setPropError(
        'Potential duplicate detected: An existing listing in your portfolio matches this title and neighbourhood.'
      );
      return;
    }

    setPropFieldErrors({});
    setPropSubmitting(true);
    try {
      const created = await createPartnerSpaceListing({
        title: titleCheck.cleanedText || propForm.title.trim(),
        category: propForm.category,
        propertyType: propForm.propertyType,
        description: descCheck.cleanedText || propForm.description.trim(),
        state: propForm.state,
        city: propForm.city,
        neighbourhood: hoodCheck.cleanedText || propForm.neighbourhood.trim(),
        addressDescription: propForm.addressDescription.trim() || propForm.neighbourhood.trim(),
        priceNaira: priceCheck.value ?? Number(propForm.priceNaira),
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
        images: propForm.images,
      });

      setPropSuccessRef(created.referenceId);
      setPropForm((prev) => ({
        ...prev,
        title: '',
        neighbourhood: '',
        addressDescription: '',
        priceNaira: '',
        description: '',
        images: [],
      }));
    } catch (err) {
      setPropError(
        err instanceof Error ? err.message : 'Unable to submit listing for administrative review.'
      );
    } finally {
      setPropSubmitting(false);
    }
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

        {!supabaseActive ? (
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
        ) : (
          partnerStatus === 'Approved' && (
            <Link
              to="/partner-space"
              className="px-4 py-2 rounded-full bg-[#0B1238] text-white text-xs font-semibold hover:bg-slate-800 shrink-0 self-start lg:self-center"
            >
              Open Partner Space →
            </Link>
          )
        )}
      </section>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${partnerStatus}-${isResubmitting ? 'resubmit' : 'view'}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        >
      {/* State 1: Partner Onboarding Form matching UI Reference */}
      {(partnerStatus === 'Not Applied' || (partnerStatus === 'Rejected' && isResubmitting)) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleApplicationSubmit}
            noValidate
            className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
          >
            {partnerStatus === 'Rejected' && isResubmitting && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                <p className="text-xs text-amber-900">
                  Updating your previous partner application for resubmission.
                </p>
                <button
                  type="button"
                  onClick={() => setIsResubmitting(false)}
                  className="text-xs font-semibold text-amber-900 underline cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}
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
              <div>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={appForm.fullName}
                    onChange={(e) => {
                      setAppForm({ ...appForm, fullName: e.target.value });
                      clearAppFieldError('fullName');
                    }}
                    placeholder="Full Legal Name *"
                    className={`w-full h-11 pl-10 pr-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                      appFieldErrors.fullName ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                <FieldError message={appFieldErrors.fullName} />
              </div>

              <div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={appForm.email}
                    onChange={(e) => {
                      setAppForm({ ...appForm, email: e.target.value });
                      clearAppFieldError('email');
                    }}
                    placeholder="Email Address *"
                    className={`w-full h-11 pl-10 pr-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                      appFieldErrors.email ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                <FieldError message={appFieldErrors.email} />
              </div>

              <div>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={appForm.phone}
                    onChange={(e) => {
                      setAppForm({
                        ...appForm,
                        phone: e.target.value.replace(/[^\d+\s()-]/g, ''),
                      });
                      clearAppFieldError('phone');
                    }}
                    placeholder="Private Phone Number *"
                    className={`w-full h-11 pl-10 pr-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                      appFieldErrors.phone ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                <FieldError message={appFieldErrors.phone} />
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
                  maxLength={4}
                  value={appForm.idNumberLast4}
                  onChange={(e) => {
                    setAppForm({
                      ...appForm,
                      idNumberLast4: e.target.value.replace(/[^a-zA-Z0-9-]/g, ''),
                    });
                    clearAppFieldError('idNumberLast4');
                  }}
                  placeholder="Last 4 Digits of ID Number *"
                  className={`w-full h-11 px-3 rounded-xl border text-sm ${
                    appFieldErrors.idNumberLast4 ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Enter only the last 4 digits of your ID (never your full ID number).
                </p>
                <FieldError message={appFieldErrors.idNumberLast4} />
              </div>

              <div>
                <input
                  type="text"
                  value={appForm.areasOfOperation}
                  onChange={(e) => setAppForm({ ...appForm, areasOfOperation: e.target.value })}
                  placeholder="Areas of Operation (e.g. Lekki, Ikoyi, Yaba)"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div>
                <input
                  type="text"
                  value={appForm.propertiesManaged}
                  onChange={(e) =>
                    setAppForm({
                      ...appForm,
                      propertiesManaged: sanitizeNumericInput(e.target.value),
                    })
                  }
                  placeholder="Estimated Properties Managed (e.g. 2)"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0509F9]"
                />
              </div>

              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={appForm.residentialAddress}
                  onChange={(e) => {
                    setAppForm({ ...appForm, residentialAddress: e.target.value });
                    clearAppFieldError('residentialAddress');
                  }}
                  placeholder="Residential Address *"
                  className={`w-full h-11 px-3 rounded-xl border text-sm ${
                    appFieldErrors.residentialAddress ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={appFieldErrors.residentialAddress} />
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                value={appForm.directRelationshipExplanation}
                onChange={(e) => {
                  setAppForm({ ...appForm, directRelationshipExplanation: e.target.value });
                  clearAppFieldError('directRelationshipExplanation');
                }}
                placeholder="Explain your direct relationship with the property (ownership, direct caretaking mandate, or direct connection to landlord/caretaker)..."
                className={`w-full p-3 rounded-xl border text-sm ${
                  appFieldErrors.directRelationshipExplanation
                    ? 'border-rose-400'
                    : 'border-slate-200'
                }`}
              />
              <FieldError message={appFieldErrors.directRelationshipExplanation} />
            </div>

            <div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={appForm.directAuthAgreed}
                  onChange={(e) => {
                    setAppForm({ ...appForm, directAuthAgreed: e.target.checked });
                    clearAppFieldError('directAuthAgreed');
                  }}
                  className="mt-0.5"
                />
                <span>
                  I agree to the partner terms and confirm I am directly authorised to represent these properties (no intermediary-agent submissions).
                </span>
              </label>
              <FieldError message={appFieldErrors.directAuthAgreed} />
            </div>

            <motion.button
              type="submit"
              disabled={appSubmitting}
              whileTap={{ scale: 0.98 }}
              transition={SPRING_TACTILE}
              className="w-full h-11 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {appSubmitting
                ? 'Submitting...'
                : partnerStatus === 'Rejected' && isResubmitting
                ? 'Resubmit Application'
                : 'Continue'}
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

      {/* State 2: Pending Administrative Review or Under Verification */}
      {(partnerStatus === 'Pending Review' || partnerStatus === 'Under Verification') && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-2xl space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            {partnerStatus === 'Under Verification'
              ? 'Partner Verification In Progress'
              : 'Partner Application Pending Administrative Review'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your application as a <strong>{partnerRole || 'Property Partner'}</strong> has entered our verification queue. Property submission privileges remain locked until an authorised Syntonía administrator verifies your details and telephone number.
          </p>
          {!supabaseActive ? (
            <p className="text-xs text-slate-500">
              Switch to <strong>Approved</strong> in the Demo Verification State Preview above to explore the full Partner Workspace.
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              Once an authorised administrator approves your application, your Partner Space access will activate automatically.
            </p>
          )}
        </section>
      )}

      {/* State 2B: Rejected Application */}
      {partnerStatus === 'Rejected' && !isResubmitting && (
        <section className="bg-white border border-rose-200 rounded-2xl p-6 sm:p-8 max-w-2xl space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            Partner Application Needs Corrections
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your previous partner verification submission was declined. Review your direct relationship details and identification summary before resubmitting.
          </p>
          {partnerRejectionReason && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <p className="font-semibold">Reviewer Note</p>
              <p className="mt-1">{partnerRejectionReason}</p>
            </div>
          )}
          <button
            type="button"
            disabled={loadingExistingApp}
            onClick={() => void handleStartResubmit()}
            className="px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-60 cursor-pointer"
          >
            {loadingExistingApp ? 'Loading Application...' : 'Update & Resubmit Application'}
          </button>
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
              noValidate
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
            >
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  Submit a New Property Listing
                </h2>
                <p className="text-slate-500 mt-0.5">
                  New submissions enter <strong>Pending Admin Review</strong> before public listing.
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
                    value={propForm.title}
                    onChange={(e) => {
                      setPropForm({ ...propForm, title: e.target.value });
                      clearPropFieldError('title');
                    }}
                    placeholder="e.g. Spacious 3-Bed Terrace Duplex in Ikate"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      propFieldErrors.title ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={propFieldErrors.title} />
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
                    value={propForm.neighbourhood}
                    onChange={(e) => {
                      setPropForm({ ...propForm, neighbourhood: e.target.value });
                      clearPropFieldError('neighbourhood');
                    }}
                    placeholder="e.g. Ikate, Lekki"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      propFieldErrors.neighbourhood ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={propFieldErrors.neighbourhood} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rental Price (₦) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={propForm.priceNaira}
                    onChange={(e) => {
                      setPropForm({
                        ...propForm,
                        priceNaira: sanitizeNumericInput(e.target.value),
                      });
                      clearPropFieldError('priceNaira');
                    }}
                    placeholder="e.g. 3500000"
                    className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${
                      propFieldErrors.priceNaira ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={propFieldErrors.priceNaira} />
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
                <label className="block font-semibold text-slate-700 mb-1">Property Description *</label>
                <textarea
                  rows={3}
                  value={propForm.description}
                  onChange={(e) => {
                    setPropForm({ ...propForm, description: e.target.value });
                    clearPropFieldError('description');
                  }}
                  placeholder="Describe the property layout, utilities, estate security, and nearby landmarks..."
                  className={`w-full p-3 rounded-xl border text-sm ${
                    propFieldErrors.description ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={propFieldErrors.description} />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2.5">
                <p className="font-semibold text-slate-800">Property Photographs *</p>
                <PropertyImageManager
                  images={propForm.images}
                  onChange={(nextImages) => {
                    setPropForm((prev) => ({ ...prev, images: nextImages }));
                    clearPropFieldError('images');
                  }}
                  error={propFieldErrors.images}
                  onClearError={() => clearPropFieldError('images')}
                  onLoadSamplePhotos={() => {
                    setPropForm((prev) => ({ ...prev, images: PARTNER_SAMPLE_GALLERY }));
                    clearPropFieldError('images');
                  }}
                />
              </div>

              <motion.button
                type="submit"
                disabled={propSubmitting}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TACTILE}
                className="px-6 h-10 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {propSubmitting ? 'Submitting...' : 'Submit Listing for Admin Review'}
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
                    {partnerManagedListings.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                          No properties submitted under your partner account yet.
                        </td>
                      </tr>
                    ) : (
                      partnerManagedListings.map((item) => (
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
                      ))
                    )}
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
