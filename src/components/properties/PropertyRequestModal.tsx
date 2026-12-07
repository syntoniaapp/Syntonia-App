import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ClipboardList,
  X,
} from 'lucide-react';
import { useSyntonia } from '../../context/SyntoniaContext';
import {
  FurnishingStatus,
  PreferredContactMethod,
  PropertyRequestCurrency,
  PropertyRequestPeriod,
  PropertyRequestRecord,
  PropertyRequestType,
} from '../../types/syntonia';
import { NIGERIAN_STATES } from '../../utils/format';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
} from '../common/MotionPrimitives';
import {
  sanitizeNumericInput,
  validateNumberRule,
  validatePhoneNumber,
  validateTextRule,
} from '../../utils/validation';
import { FieldError } from '../common/ValidationMessage';

interface PropertyRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RESIDENTIAL_FACILITIES = [
  '24/7 Security',
  'Prepaid Meter',
  'Treated Water',
  'Backup Power / Solar',
  'Fitted Kitchen',
  'Gated Estate',
  'Air Conditioning',
  'Balcony',
];

const COMMERCIAL_FACILITIES = [
  'Backup Power',
  'Customer Parking',
  '24/7 Security',
  'Glass Storefront / Partition',
  'Elevator Access',
  'Fibre Internet Ready',
  'Reception Area',
  'Private Restroom',
];

export const PropertyRequestModal: React.FC<PropertyRequestModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, submitPropertyRequest } = useSyntonia();

  const [propertyType, setPropertyType] = useState<PropertyRequestType>('Apartment');
  const [preferredState, setPreferredState] = useState(user.state || 'Lagos');
  const [preferredCity, setPreferredCity] = useState(user.city || '');
  const [preferredArea, setPreferredArea] = useState('');
  const [preferredStreetsOrLandmarks, setPreferredStreetsOrLandmarks] = useState('');

  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [currency, setCurrency] = useState<PropertyRequestCurrency>('NGN');
  const [paymentPeriod, setPaymentPeriod] = useState<PropertyRequestPeriod>('yearly');

  // Dynamic specifications
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [furnishing, setFurnishing] = useState<'Any' | FurnishingStatus>('Any');
  const [parkingRequirement, setParkingRequirement] = useState<'Any' | 'Required' | 'Optional'>('Any');

  const [preferredSize, setPreferredSize] = useState('');
  const [locationRequirements, setLocationRequirements] = useState('');
  const [otherSpecs, setOtherSpecs] = useState('');

  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [guestsCount, setGuestsCount] = useState('2');
  const [stayPreferences, setStayPreferences] = useState('');

  const [facilities, setFacilities] = useState<string[]>([]);
  const [additionalRequirements, setAdditionalRequirements] = useState('');

  const [requesterPhone, setRequesterPhone] = useState(user.phone || '');
  const [preferredContactMethod, setPreferredContactMethod] = useState<PreferredContactMethod>(
    'Through my Syntonía account'
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    preferredCity?: string;
    preferredArea?: string;
    budget?: string;
    bedrooms?: string;
    bathrooms?: string;
    guestsCount?: string;
    dates?: string;
    additionalRequirements?: string;
    requesterPhone?: string;
  }>({});
  const [submittedRecord, setSubmittedRecord] = useState<PropertyRequestRecord | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const isResidential = propertyType === 'Apartment' || propertyType === 'Other';
  const isCommercial = propertyType === 'Office' || propertyType === 'Shop';
  const isShortlet = propertyType === 'Shortlet';

  const clearFieldError = (key: keyof typeof fieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (error) setError(null);
  };

  const toggleFacility = (label: string) => {
    setFacilities((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handlePropertyTypeChange = (nextType: PropertyRequestType) => {
    setPropertyType(nextType);
    setFacilities([]);
    setFieldErrors({});
    if (nextType === 'Shortlet') {
      setPaymentPeriod('daily');
    } else if (paymentPeriod === 'daily') {
      setPaymentPeriod('yearly');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: typeof fieldErrors = {};

    const cityCheck = validateTextRule('locationText', preferredCity);
    if (!cityCheck.valid) {
      nextErrors.preferredCity = 'Enter your preferred city or town.';
    }

    const areaCheck = validateTextRule('locationText', preferredArea);
    if (!areaCheck.valid) {
      nextErrors.preferredArea = 'Enter your preferred area or neighbourhood.';
    }

    const hasMin = Boolean(budgetMin.trim());
    const hasMax = Boolean(budgetMax.trim());
    let minVal = 0;
    let maxVal = 0;

    if (!hasMin && !hasMax) {
      nextErrors.budget = 'Enter your minimum or maximum budget.';
    } else {
      if (hasMin) {
        const minCheck = validateNumberRule('budget', budgetMin, { customLabel: 'Minimum budget' });
        if (!minCheck.valid) {
          nextErrors.budget = minCheck.error;
        } else {
          minVal = minCheck.value ?? 0;
        }
      }
      if (hasMax) {
        const maxCheck = validateNumberRule('budget', budgetMax, { customLabel: 'Maximum budget' });
        if (!maxCheck.valid && !nextErrors.budget) {
          nextErrors.budget = maxCheck.error;
        } else {
          maxVal = maxCheck.value ?? 0;
        }
      }
      if (!nextErrors.budget && minVal > 0 && maxVal > 0 && minVal > maxVal) {
        nextErrors.budget = 'Minimum budget cannot exceed maximum budget.';
      }
    }

    if (isResidential) {
      const bedCheck = validateNumberRule('bedrooms', bedrooms || '0');
      if (!bedCheck.valid) nextErrors.bedrooms = bedCheck.error;
      const bathCheck = validateNumberRule('bathrooms', bathrooms || '0');
      if (!bathCheck.valid) nextErrors.bathrooms = bathCheck.error;
    }

    if (isShortlet) {
      const guestCheck = validateNumberRule('guestsCount', guestsCount || '1');
      if (!guestCheck.valid) nextErrors.guestsCount = guestCheck.error;
      if (checkInDate && checkOutDate && checkOutDate <= checkInDate) {
        nextErrors.dates = 'Check-out date must be after the check-in date.';
      }
    }

    const reqCheck = validateTextRule('propertyRequestRequirements', additionalRequirements, {
      overrideRequired: true,
    });
    if (!reqCheck.valid) {
      nextErrors.additionalRequirements = reqCheck.error;
    }

    const phoneRequired =
      preferredContactMethod === 'Phone call' || preferredContactMethod === 'WhatsApp';
    const phoneCheck = validatePhoneNumber(requesterPhone, phoneRequired);
    if (!phoneCheck.valid) {
      nextErrors.requesterPhone = phoneCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    const specifications = isShortlet
      ? {
          checkInDate: checkInDate || undefined,
          checkOutDate: checkOutDate || undefined,
          guestsCount: Number(guestsCount || 1),
          stayPreferences: stayPreferences.trim() || undefined,
        }
      : isCommercial
        ? {
            preferredSize: preferredSize.trim() || undefined,
            locationRequirements: locationRequirements.trim() || undefined,
            otherSpecs: otherSpecs.trim() || undefined,
            facilities,
          }
        : {
            bedrooms: Number(bedrooms || 0),
            bathrooms: Number(bathrooms || 0),
            furnishing,
            parkingRequirement,
            facilities,
          };

    setSubmitting(true);
    try {
      const result = await submitPropertyRequest({
        propertyType,
        preferredState,
        preferredCity: cityCheck.cleanedText || preferredCity.trim(),
        preferredArea: areaCheck.cleanedText || preferredArea.trim(),
        preferredStreetsOrLandmarks: preferredStreetsOrLandmarks.trim() || undefined,
        budgetMin: minVal,
        budgetMax: maxVal,
        currency,
        paymentPeriod,
        specifications,
        additionalRequirements: reqCheck.cleanedText || additionalRequirements.trim(),
        requesterPhone: phoneCheck.cleanedText || requesterPhone.trim(),
        preferredContactMethod,
      });
      setSubmittedRecord(result.request);
      setConfirmationMessage(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit property request.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmittedRecord(null);
    setConfirmationMessage(null);
    setError(null);
    onClose();
  };

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={resetAndClose}
      ariaLabelledBy="request-property-modal-title"
      maxWidthClass="max-w-2xl"
      panelClassName="max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <h2
            id="request-property-modal-title"
            className="font-display font-bold text-lg sm:text-xl text-[#0B1238]"
          >
            Request a Property
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tell Syntonía and verified partners what you need, and we will source matching spaces for you.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close request modal"
          className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200 active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <AnimatePresence mode="wait">
        {submittedRecord && confirmationMessage ? (
          <motion.div
            key="request-success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="space-y-4 py-2"
          >
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-900 font-display font-bold text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>Request Received · {submittedRecord.referenceId}</span>
              </div>
              <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                {confirmationMessage}
              </p>
            </div>

            <div className="bg-[#F6F7FB] border border-slate-200 rounded-xl p-4 text-xs space-y-1.5 text-slate-700">
              <p>
                <strong>Property Type:</strong> {submittedRecord.propertyType}
              </p>
              <p>
                <strong>Preferred Location:</strong> {submittedRecord.preferredArea},{' '}
                {submittedRecord.preferredCity}, {submittedRecord.preferredState}
              </p>
              <p>
                <strong>Status:</strong>{' '}
                <span className="font-semibold text-[#0509F9]">{submittedRecord.status}</span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 active:scale-95 transition-transform cursor-pointer"
              >
                Continue Browsing
              </button>
              <Link
                to="/my-requests"
                onClick={resetAndClose}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] active:scale-95 transition-all"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Track My Property Requests</span>
              </Link>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="request-form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5 text-xs"
          >
            <FormFeedbackBanner type="error" message={error} />

            {/* 1. Property Type */}
            <div className="space-y-2">
              <label className="block font-semibold text-slate-800">1. Property Type *</label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {(['Apartment', 'Shortlet', 'Office', 'Shop', 'Other'] as PropertyRequestType[]).map(
                  (type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handlePropertyTypeChange(type)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        propertyType === type
                          ? 'bg-[#0509F9] border-[#0509F9] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-[#0509F9]'
                      }`}
                    >
                      {type}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* 2. Preferred Location */}
            <div className="space-y-2.5">
              <label className="block font-semibold text-slate-800">2. Preferred Location *</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">State *</label>
                  <select
                    value={preferredState}
                    onChange={(e) => setPreferredState(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">City / Town *</label>
                  <input
                    type="text"
                    value={preferredCity}
                    onChange={(e) => {
                      setPreferredCity(e.target.value);
                      clearFieldError('preferredCity');
                    }}
                    placeholder="e.g. Lagos, Lekki, Abuja, Abeokuta"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      fieldErrors.preferredCity ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={fieldErrors.preferredCity} />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Area / Neighbourhood *</label>
                  <input
                    type="text"
                    value={preferredArea}
                    onChange={(e) => {
                      setPreferredArea(e.target.value);
                      clearFieldError('preferredArea');
                    }}
                    placeholder="e.g. Yaba, Lekki Phase 1, Wuse II"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      fieldErrors.preferredArea ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={fieldErrors.preferredArea} />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Preferred Streets or Landmarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={preferredStreetsOrLandmarks}
                    onChange={(e) => setPreferredStreetsOrLandmarks(e.target.value)}
                    placeholder="e.g. Near UNILAG gate, off Admiralty Way"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* 3. Budget */}
            <div className="space-y-2.5">
              <label className="block font-semibold text-slate-800">3. Budget *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">Minimum Budget</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetMin}
                    onChange={(e) => {
                      setBudgetMin(sanitizeNumericInput(e.target.value));
                      clearFieldError('budget');
                    }}
                    placeholder="e.g. 1500000"
                    className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${
                      fieldErrors.budget ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Maximum Budget</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetMax}
                    onChange={(e) => {
                      setBudgetMax(sanitizeNumericInput(e.target.value));
                      clearFieldError('budget');
                    }}
                    placeholder="e.g. 3000000"
                    className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${
                      fieldErrors.budget ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as PropertyRequestCurrency)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="NGN">NGN (₦)</option>
                    <option value="USD">USD ($)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Payment Period</label>
                  <select
                    value={paymentPeriod}
                    onChange={(e) => setPaymentPeriod(e.target.value as PropertyRequestPeriod)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="yearly">Yearly</option>
                    <option value="monthly">Monthly</option>
                    <option value="daily">Daily</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <FieldError message={fieldErrors.budget} />
            </div>

            {/* 4. Dynamic Property Specifications (Shown ONLY when relevant to selected type) */}
            <div className="p-4 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-3 overflow-hidden">
              <p className="font-semibold text-slate-800">
                4. {propertyType} Specifications
              </p>

              <AnimatePresence mode="wait">
                {isResidential && (
                  <motion.div
                    key="spec-residential"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="space-y-3"
                  >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">Bedrooms</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={bedrooms}
                        onChange={(e) => {
                          setBedrooms(sanitizeNumericInput(e.target.value));
                          clearFieldError('bedrooms');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                      />
                      <FieldError message={fieldErrors.bedrooms} />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Bathrooms</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={bathrooms}
                        onChange={(e) => {
                          setBathrooms(sanitizeNumericInput(e.target.value));
                          clearFieldError('bathrooms');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                      />
                      <FieldError message={fieldErrors.bathrooms} />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Furnishing</label>
                      <select
                        value={furnishing}
                        onChange={(e) =>
                          setFurnishing(e.target.value as 'Any' | FurnishingStatus)
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="Any">Any</option>
                        <option value="Furnished">Furnished</option>
                        <option value="Semi-Furnished">Semi-Furnished</option>
                        <option value="Unfurnished">Unfurnished</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Parking</label>
                      <select
                        value={parkingRequirement}
                        onChange={(e) =>
                          setParkingRequirement(e.target.value as 'Any' | 'Required' | 'Optional')
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="Any">Any</option>
                        <option value="Required">Required</option>
                        <option value="Optional">Optional</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <p className="text-slate-600 mb-1.5">Desired Facilities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {RESIDENTIAL_FACILITIES.map((fac) => {
                        const selected = facilities.includes(fac);
                        return (
                          <button
                            key={fac}
                            type="button"
                            onClick={() => toggleFacility(fac)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#0509F9] border-[#0509F9] text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {fac}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  </motion.div>
                )}

                {isCommercial && (
                  <motion.div
                    key="spec-commercial"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="space-y-3"
                  >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">Preferred Size</label>
                      <input
                        type="text"
                        value={preferredSize}
                        onChange={(e) => setPreferredSize(e.target.value)}
                        placeholder="e.g. 80–150 sqm, 3-desk suite"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">
                        Location / Accessibility Requirements
                      </label>
                      <input
                        type="text"
                        value={locationRequirements}
                        onChange={(e) => setLocationRequirements(e.target.value)}
                        placeholder="e.g. Ground floor, high footfall, main road"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">
                      Other Business Specifications
                    </label>
                    <input
                      type="text"
                      value={otherSpecs}
                      onChange={(e) => setOtherSpecs(e.target.value)}
                      placeholder="e.g. Suitable for skincare studio, tech agency, or clinic"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div>
                    <p className="text-slate-600 mb-1.5">Required Facilities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMERCIAL_FACILITIES.map((fac) => {
                        const selected = facilities.includes(fac);
                        return (
                          <button
                            key={fac}
                            type="button"
                            onClick={() => toggleFacility(fac)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#0509F9] border-[#0509F9] text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {fac}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  </motion.div>
                )}

                {isShortlet && (
                  <motion.div
                    key="spec-shortlet"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                    className="space-y-3"
                  >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">Check-in Date</label>
                      <input
                        type="date"
                        value={checkInDate}
                        onChange={(e) => {
                          setCheckInDate(e.target.value);
                          clearFieldError('dates');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Check-out Date</label>
                      <input
                        type="date"
                        value={checkOutDate}
                        onChange={(e) => {
                          setCheckOutDate(e.target.value);
                          clearFieldError('dates');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Number of Guests</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={guestsCount}
                        onChange={(e) => {
                          setGuestsCount(sanitizeNumericInput(e.target.value));
                          clearFieldError('guestsCount');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                      />
                      <FieldError message={fieldErrors.guestsCount} />
                    </div>
                  </div>
                  <FieldError message={fieldErrors.dates} />

                  <div>
                    <label className="block text-slate-600 mb-1">Other Stay Preferences</label>
                    <input
                      type="text"
                      value={stayPreferences}
                      onChange={(e) => setStayPreferences(e.target.value)}
                      placeholder="e.g. 24/7 power, fast fibre Wi-Fi, workspace desk, quiet compound"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                    />
                  </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 5. Additional Requirements */}
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-800">
                5. Additional Requirements *
              </label>
              <textarea
                rows={4}
                value={additionalRequirements}
                onChange={(e) => {
                  setAdditionalRequirements(e.target.value);
                  clearFieldError('additionalRequirements');
                }}
                placeholder="Describe the property you're looking for. Include any additional requirements that will help us find the right property for you."
                className={`w-full p-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                  fieldErrors.additionalRequirements ? 'border-rose-400' : 'border-slate-200'
                }`}
              />
              <FieldError message={fieldErrors.additionalRequirements} />
            </div>

            {/* 6. Contact Information */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-800">6. Contact Information</p>
                <span className="text-[11px] text-slate-500">
                  Private contact details stay strictly with Syntonía Admin
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">Syntonía Account</label>
                  <input
                    type="text"
                    disabled
                    value={`${user.fullName} (@${user.username})`}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Contact Phone Number</label>
                  <input
                    type="tel"
                    value={requesterPhone}
                    onChange={(e) => {
                      setRequesterPhone(e.target.value.replace(/[^\d+\s()-]/g, ''));
                      clearFieldError('requesterPhone');
                    }}
                    placeholder="e.g. 0803 555 0142"
                    className={`w-full h-10 px-3 rounded-xl border bg-white text-sm ${
                      fieldErrors.requesterPhone ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={fieldErrors.requesterPhone} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1">Preferred Contact Method</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        'Through my Syntonía account',
                        'Phone call',
                        'WhatsApp',
                      ] as PreferredContactMethod[]
                    ).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => {
                          setPreferredContactMethod(method);
                          clearFieldError('requesterPhone');
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          preferredContactMethod === method
                            ? 'bg-[#0B1238] border-[#0B1238] text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-60 active:scale-[0.97] transition-all cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Property Request'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </AnimatedModal>
  );
};
