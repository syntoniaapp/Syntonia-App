import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSearch,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useSyntonia } from '../context/SyntoniaContext';
import {
  FurnishingStatus,
  PropertyAvailability,
  PropertyCategory,
  PropertyGalleryItem,
  PropertyListing,
  PropertyRequestRecord,
  RentalDuration,
} from '../types/syntonia';
import { formatNaira, NIGERIAN_STATES } from '../utils/format';
import { ImageWithFallback } from '../components/common/ImageWithFallback';
import {
  AnimatedModal,
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { RequestListSkeleton } from '../components/common/Skeletons';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import {
  sanitizeNumericInput,
  validateNumberRule,
  validateTextRule,
} from '../utils/validation';
import { FieldError } from '../components/common/ValidationMessage';
import { PropertyImageManager } from '../components/common/MediaUploaders';
import { isSupabaseAuthConfigured } from '../services/authService';
import {
  fetchPartnerOpenRequestsRpc,
  submitPartnerRequestResponseToSupabase,
} from '../services/propertyService';

const SAMPLE_DEMO_GALLERY: PropertyGalleryItem[] = [
  { id: 'sg-1', url: '/src/assets/images/lagos_apartment_living_1796466980891.jpg', caption: 'Living Area' },
  { id: 'sg-2', url: '/src/assets/images/lekki_kitchen_dining_1796466980958.jpg', caption: 'Kitchen & Dining' },
  { id: 'sg-3', url: '/src/assets/images/abuja_shortlet_bedroom_1796466979838.jpg', caption: 'Primary Bedroom' },
  { id: 'sg-4', url: '/src/assets/images/ikoyi_exterior_facade_1796466980904.jpg', caption: 'Building Exterior' },
  { id: 'sg-5', url: '/src/assets/images/vi_office_space_1796466980900.jpg', caption: 'Interior View' },
];

interface ListingFormState {
  title: string;
  category: PropertyCategory;
  propertyType: string;
  state: string;
  city: string;
  neighbourhood: string;
  addressDescription: string;
  priceNaira: string;
  duration: RentalDuration;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  parkingSpaces: number;
  furnishing: FurnishingStatus;
  electricityInfo: string;
  waterSupply: string;
  securityInfo: string;
  description: string;
  images: PropertyGalleryItem[];
}

const EMPTY_FORM: ListingFormState = {
  title: '',
  category: 'apartments',
  propertyType: '2-Bedroom Flat',
  state: 'Lagos',
  city: 'Lekki',
  neighbourhood: '',
  addressDescription: '',
  priceNaira: '',
  duration: 'per annum',
  bedrooms: 2,
  bathrooms: 2,
  toilets: 3,
  parkingSpaces: 1,
  furnishing: 'Semi-Furnished',
  electricityInfo: 'Band A + Prepaid meter',
  waterSupply: 'Treated borehole',
  securityInfo: 'Gated estate security',
  description: '',
  images: [],
};

interface MatchResponseFormState {
  submissionMode: 'existing-listing' | 'new-property';
  existingListingId: string;
  propertyTitle: string;
  propertyCategory: PropertyCategory;
  state: string;
  city: string;
  neighbourhood: string;
  priceNaira: string;
  duration: RentalDuration;
  description: string;
  notesToAdmin: string;
  images: PropertyGalleryItem[];
}

function formatBudgetRange(req: PropertyRequestRecord): string {
  const sym = req.currency === 'USD' ? '$' : req.currency === 'GBP' ? '£' : '₦';
  const fmt = (n: number) => `${sym}${Number(n || 0).toLocaleString()}`;
  const range =
    req.budgetMin && req.budgetMax
      ? `${fmt(req.budgetMin)} – ${fmt(req.budgetMax)}`
      : req.budgetMax
        ? `Up to ${fmt(req.budgetMax)}`
        : fmt(req.budgetMin);
  return `${range} / ${req.paymentPeriod}`;
}

export const PartnerSpacePage: React.FC = () => {
  const {
    user,
    partnerStatus,
    partnerRole,
    partnerManagedListings,
    partnerListingsLoading,
    partnerListingsError,
    partnerEnquiries,
    refreshPartnerSpaceListings,
    createPartnerSpaceListing,
    updatePartnerSpaceListing,
    deletePartnerSpaceListing,
  } = useSyntonia();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const highlightedRequestId = searchParams.get('requestId') || '';

  const [activeTab, setActiveTab] = useState<'listings' | 'enquiries' | 'requests'>(
    initialTabParam === 'requests'
      ? 'requests'
      : initialTabParam === 'enquiries'
        ? 'enquiries'
        : 'listings'
  );

  const [showModal, setShowModal] = useState(false);
  const [editingListing, setEditingListing] = useState<PropertyListing | null>(null);
  const [form, setForm] = useState<ListingFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<{
    title?: string;
    city?: string;
    neighbourhood?: string;
    priceNaira?: string;
    description?: string;
    images?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Property Requests for Partner
  const [propertyRequests, setPropertyRequests] = useState<PropertyRequestRecord[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);

  // "I Have a Matching Property" modal
  const [respondingRequest, setRespondingRequest] = useState<PropertyRequestRecord | null>(null);
  const [matchForm, setMatchForm] = useState<MatchResponseFormState>({
    submissionMode: 'existing-listing',
    existingListingId: '',
    propertyTitle: '',
    propertyCategory: 'apartments',
    state: 'Lagos',
    city: 'Lekki',
    neighbourhood: '',
    priceNaira: '',
    duration: 'per annum',
    description: '',
    notesToAdmin: '',
    images: [],
  });
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchFieldErrors, setMatchFieldErrors] = useState<{
    propertyTitle?: string;
    city?: string;
    neighbourhood?: string;
    priceNaira?: string;
    description?: string;
    images?: string;
    notesToAdmin?: string;
  }>({});
  const [submittingMatch, setSubmittingMatch] = useState(false);

  const clearFormFieldError = (key: keyof typeof formFieldErrors) => {
    setFormFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const clearMatchFieldError = (key: keyof typeof matchFieldErrors) => {
    setMatchFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (matchError) setMatchError(null);
  };

  const isApprovedPartner = partnerStatus === 'Approved';

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'requests') setActiveTab('requests');
    else if (tabParam === 'enquiries') setActiveTab('enquiries');
  }, [searchParams]);

  const fetchPartnerRequests = useCallback(async () => {
    if (!isApprovedPartner) return;
    setRequestsLoading(true);
    setRequestsError(null);
    try {
      if (isSupabaseAuthConfigured()) {
        const res = await fetchPartnerOpenRequestsRpc(user.id || '');
        if (res.error) {
          setRequestsError(res.error);
          setPropertyRequests([]);
        } else {
          setPropertyRequests(res.requests);
        }
        return;
      }

      const res = await fetch('/api/partner/property-requests', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) {
        setRequestsError(data.error || 'Unable to load property requests.');
        setPropertyRequests([]);
        return;
      }
      setPropertyRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch {
      setRequestsError('Unable to reach server to load property requests.');
    } finally {
      setRequestsLoading(false);
    }
  }, [isApprovedPartner, user.id]);

  useEffect(() => {
    refreshPartnerSpaceListings();
    if (isApprovedPartner) {
      fetchPartnerRequests();
    }
  }, [partnerStatus, isApprovedPartner, refreshPartnerSpaceListings, fetchPartnerRequests]);

  const handleSelectTab = (tab: 'listings' | 'enquiries' | 'requests') => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (tab !== 'requests') next.delete('requestId');
    setSearchParams(next, { replace: true });
  };

  const openCreateModal = () => {
    setEditingListing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormFieldErrors({});
    setShowModal(true);
  };

  const openEditModal = (listing: PropertyListing) => {
    setEditingListing(listing);
    setForm({
      title: listing.title,
      category: listing.category,
      propertyType: listing.propertyType,
      state: listing.state,
      city: listing.city,
      neighbourhood: listing.neighbourhood,
      addressDescription: listing.addressDescription,
      priceNaira: String(listing.priceNaira),
      duration: listing.duration,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      toilets: listing.toilets,
      parkingSpaces: listing.parkingSpaces,
      furnishing: listing.furnishing,
      electricityInfo: listing.electricityInfo,
      waterSupply: listing.waterSupply,
      securityInfo: listing.securityInfo,
      description: listing.description,
      images: listing.images,
    });
    setFormError(null);
    setFormFieldErrors({});
    setShowModal(true);
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: typeof formFieldErrors = {};

    const titleCheck = validateTextRule('propertyTitle', form.title);
    if (!titleCheck.valid) nextErrors.title = titleCheck.error;

    const cityCheck = validateTextRule('locationText', form.city);
    if (!cityCheck.valid) nextErrors.city = 'Enter a valid city or town.';

    const hoodCheck = validateTextRule('locationText', form.neighbourhood);
    if (!hoodCheck.valid) nextErrors.neighbourhood = 'Enter a valid neighbourhood.';

    const priceCheck = validateNumberRule('propertyPrice', form.priceNaira);
    if (!priceCheck.valid) nextErrors.priceNaira = priceCheck.error;

    const descCheck = validateTextRule('propertyDescription', form.description);
    if (!descCheck.valid) nextErrors.description = descCheck.error;

    const minImages = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
    const maxImages = VALIDATION_CONFIG.media.propertyImage.maxCount;
    if (form.images.length < minImages || form.images.length > maxImages) {
      nextErrors.images = `Upload between ${minImages} and ${maxImages} property photographs.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormFieldErrors(nextErrors);
      return;
    }

    setFormFieldErrors({});
    setSaving(true);
    try {
      const payloadData = {
        title: titleCheck.cleanedText || form.title.trim(),
        category: form.category,
        propertyType: form.propertyType,
        state: form.state,
        city: cityCheck.cleanedText || form.city.trim(),
        neighbourhood: hoodCheck.cleanedText || form.neighbourhood.trim(),
        addressDescription: form.addressDescription.trim() || form.neighbourhood.trim(),
        priceNaira: priceCheck.value ?? Number(form.priceNaira),
        duration: form.duration,
        bedrooms: Number(form.bedrooms),
        bathrooms: Number(form.bathrooms),
        toilets: Number(form.toilets),
        parkingSpaces: Number(form.parkingSpaces),
        furnishing: form.furnishing,
        electricityInfo: form.electricityInfo.trim(),
        waterSupply: form.waterSupply.trim(),
        securityInfo: form.securityInfo.trim(),
        description: descCheck.cleanedText || form.description.trim(),
        images: form.images,
      };

      if (editingListing) {
        await updatePartnerSpaceListing(editingListing.id, payloadData);
        setActionFeedback(`Updated listing "${payloadData.title}".`);
      } else {
        const created = await createPartnerSpaceListing(payloadData);
        setActionFeedback(`Listed "${created.title}" (${created.referenceId}) for admin review.`);
      }
      setShowModal(false);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save property listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (listing: PropertyListing, availability: PropertyAvailability) => {
    try {
      await updatePartnerSpaceListing(listing.id, { availability });
      setActionFeedback(`${listing.referenceId} marked as ${availability}.`);
      setTimeout(() => setActionFeedback(null), 3000);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleDeleteListing = async (listing: PropertyListing) => {
    try {
      await deletePartnerSpaceListing(listing.id);
      setConfirmDeleteId(null);
      setActionFeedback(`Removed listing ${listing.referenceId}.`);
      setTimeout(() => setActionFeedback(null), 3000);
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Unable to remove listing.');
    }
  };

  const openRespondModal = (reqRecord: PropertyRequestRecord) => {
    const alreadySubmittedIds = new Set(
      (reqRecord.partnerResponses || [])
        .map((r) => r.existingListingId)
        .filter((id): id is string => Boolean(id))
    );
    const firstAvailableListing = partnerManagedListings.find((l) => !alreadySubmittedIds.has(l.id));

    const defaultCategory: PropertyCategory =
      reqRecord.propertyType === 'Shortlet'
        ? 'shortlets'
        : reqRecord.propertyType === 'Office'
          ? 'offices'
          : reqRecord.propertyType === 'Shop'
            ? 'shops'
            : 'apartments';

    setRespondingRequest(reqRecord);
    setMatchError(null);
    setMatchFieldErrors({});
    setMatchForm({
      submissionMode: firstAvailableListing ? 'existing-listing' : 'new-property',
      existingListingId: firstAvailableListing?.id || '',
      propertyTitle: '',
      propertyCategory: defaultCategory,
      state: reqRecord.preferredState || user.state || 'Lagos',
      city: reqRecord.preferredCity || user.city || 'Lekki',
      neighbourhood: reqRecord.preferredArea || '',
      priceNaira: reqRecord.budgetMax ? String(reqRecord.budgetMax) : '',
      duration:
        reqRecord.paymentPeriod === 'daily'
          ? 'per night'
          : reqRecord.paymentPeriod === 'monthly'
            ? 'per month'
            : 'per annum',
      description: '',
      notesToAdmin: '',
      images: [],
    });
  };

  const handleSubmitMatchResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respondingRequest) return;
    setMatchError(null);

    const nextErrors: typeof matchFieldErrors = {};

    const notesCheck = validateTextRule('partnerNotes', matchForm.notesToAdmin);
    if (!notesCheck.valid) {
      nextErrors.notesToAdmin = notesCheck.error;
    }

    if (matchForm.submissionMode === 'existing-listing') {
      if (!matchForm.existingListingId) {
        setMatchError('Please select one of your existing listings or switch to New Property.');
        return;
      }
      if (Object.keys(nextErrors).length > 0) {
        setMatchFieldErrors(nextErrors);
        return;
      }
    } else {
      const titleCheck = validateTextRule('propertyTitle', matchForm.propertyTitle);
      if (!titleCheck.valid) nextErrors.propertyTitle = titleCheck.error;

      const cityCheck = validateTextRule('locationText', matchForm.city);
      if (!cityCheck.valid) nextErrors.city = 'Enter a valid city or town.';

      const hoodCheck = validateTextRule('locationText', matchForm.neighbourhood);
      if (!hoodCheck.valid) nextErrors.neighbourhood = 'Enter a valid neighbourhood.';

      const priceCheck = validateNumberRule('propertyPrice', matchForm.priceNaira);
      if (!priceCheck.valid) nextErrors.priceNaira = priceCheck.error;

      const descCheck = validateTextRule('propertyDescription', matchForm.description);
      if (!descCheck.valid) nextErrors.description = descCheck.error;

      const minImg = VALIDATION_CONFIG.media.propertyImage.minCount ?? 5;
      const maxImg = VALIDATION_CONFIG.media.propertyImage.maxCount;
      if (matchForm.images.length < minImg || matchForm.images.length > maxImg) {
        nextErrors.images = `Upload between ${minImg} and ${maxImg} property photographs.`;
      }

      if (Object.keys(nextErrors).length > 0) {
        setMatchFieldErrors(nextErrors);
        return;
      }
    }

    setMatchFieldErrors({});
    setSubmittingMatch(true);
    try {
      const payload =
        matchForm.submissionMode === 'existing-listing'
          ? {
              submissionMode: 'existing-listing',
              existingListingId: matchForm.existingListingId,
              notesToAdmin: notesCheck.cleanedText || undefined,
            }
          : {
              submissionMode: 'new-property',
              propertyTitle: matchForm.propertyTitle.trim(),
              propertyCategory: matchForm.propertyCategory,
              state: matchForm.state,
              city: matchForm.city.trim(),
              neighbourhood: matchForm.neighbourhood.trim(),
              priceNaira: Number(matchForm.priceNaira),
              duration: matchForm.duration,
              description: matchForm.description.trim(),
              notesToAdmin: notesCheck.cleanedText || undefined,
              images: matchForm.images,
            };

      if (isSupabaseAuthConfigured()) {
        await submitPartnerRequestResponseToSupabase({
          partnerId: user.id || '',
          partnerRole,
          requestId: respondingRequest.id,
          payload,
          ownedListings: partnerManagedListings,
        });
        setRespondingRequest(null);
        setActionFeedback(
          `Matching property submitted for ${respondingRequest.referenceId}. Syntonía Administration has been notified.`
        );
        await fetchPartnerRequests();
        setTimeout(() => setActionFeedback(null), 5000);
        return;
      }

      const res = await fetch(
        `/api/partner/property-requests/${encodeURIComponent(respondingRequest.id)}/respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setMatchError(data.error || 'Unable to submit matching property.');
        return;
      }

      setRespondingRequest(null);
      setActionFeedback(
        `Matching property submitted for ${respondingRequest.referenceId}. Syntonía Administration has been notified.`
      );
      await fetchPartnerRequests();
      setTimeout(() => setActionFeedback(null), 5000);
    } catch (err) {
      setMatchError(
        err instanceof Error ? err.message : 'Network error while submitting matching property.'
      );
    } finally {
      setSubmittingMatch(false);
    }
  };

  // Strict UI + Backend 403 Access Guard for non-approved users
  if (!isApprovedPartner || (partnerListingsError && partnerListingsError.toLowerCase().includes('forbidden'))) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-semibold text-rose-600 uppercase tracking-wider">
            403 Forbidden · Partner Approval Required
          </p>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0B1238]">
            Partner Space Is Restricted to Approved Partners
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {partnerListingsError ||
              `Your current account (${user.email}) has status "${partnerStatus}". Only verified landlords, direct caretakers, and direct agents approved by Syntonía can list and manage properties here.`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/partner"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] transition-colors"
          >
            Become a Partner
          </Link>
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-2.5 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const availableCount = partnerManagedListings.filter((l) => l.availability === 'Available').length;
  const pendingCount = partnerManagedListings.filter((l) => l.approvalStatus === 'Pending Admin Review').length;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header + Primary List a Property Action */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
              Verified {partnerRole || 'Partner'}
            </span>
            <span className="text-xs text-slate-500">{user.fullName}</span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1238] mt-1.5">
            Partner Space
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            List properties, upload photos, respond to active Property Requests, and review tenant enquiries.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              refreshPartnerSpaceListings();
              fetchPartnerRequests();
            }}
            aria-label="Refresh partner space"
            className="w-10 h-10 rounded-full border border-slate-200 text-slate-600 hover:text-[#0509F9] hover:border-[#0509F9] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${partnerListingsLoading || requestsLoading ? 'animate-spin' : ''}`}
            />
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TACTILE}
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs sm:text-sm font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>List a Property</span>
          </motion.button>
        </div>
      </section>

      <FormFeedbackBanner type="success" message={actionFeedback} />
      <FormFeedbackBanner type="error" message={partnerListingsError} />

      {/* Compact Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Total Listings</p>
          <p className="font-display font-bold text-xl text-[#0B1238] mt-1 tabular-nums">
            {partnerManagedListings.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Available</p>
          <p className="font-display font-bold text-xl text-emerald-700 mt-1 tabular-nums">
            {availableCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500">Pending Review</p>
          <p className="font-display font-bold text-xl text-amber-700 mt-1 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleSelectTab('requests')}
          className="bg-white border border-slate-200 hover:border-[#0509F9] rounded-2xl p-3.5 sm:p-4 text-left transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Open Property Requests</p>
          <p className="font-display font-bold text-xl text-[#0509F9] mt-1 tabular-nums">
            {propertyRequests.length}
          </p>
        </button>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          {
            id: 'listings' as const,
            label: `My Listings (${partnerManagedListings.length})`,
            icon: Building2,
          },
          {
            id: 'requests' as const,
            label: `Property Requests (${propertyRequests.length})`,
            icon: FileSearch,
          },
          {
            id: 'enquiries' as const,
            label: `Enquiries (${partnerEnquiries.length})`,
            icon: ClipboardList,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`relative inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                isSelected
                  ? 'text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="partnerspace-tab"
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
      {activeTab === 'listings' ? (
        <section className="space-y-3.5">
          {partnerListingsLoading && partnerManagedListings.length === 0 ? (
            <RequestListSkeleton count={3} />
          ) : partnerManagedListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-display font-semibold text-base text-slate-900">
                No properties listed yet
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>List a Property</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {partnerManagedListings.map((listing, idx) => (
                <motion.article
                  key={listing.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.18), ease: EASE_SMOOTH }}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="flex gap-3.5 p-4">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-slate-100 shrink-0 relative">
                      <ImageWithFallback
                        src={listing.images[0]?.url}
                        alt={listing.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono">
                        {listing.images.length} pics
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-[#0509F9]">
                          {listing.referenceId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            listing.approvalStatus === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {listing.approvalStatus}
                        </span>
                      </div>

                      <h2 className="font-display font-bold text-sm text-[#0B1238] line-clamp-2">
                        {listing.title}
                      </h2>

                      <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#0509F9] shrink-0" />
                        <span>
                          {listing.neighbourhood}, {listing.state}
                        </span>
                      </p>

                      <p className="font-display font-bold text-sm text-[#0B1238] tabular-nums">
                        {formatNaira(listing.priceNaira)}{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          {listing.duration}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-[#F6F7FB] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs mt-auto">
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-500">Status:</label>
                      <select
                        value={listing.availability}
                        onChange={(e) =>
                          handleStatusChange(listing, e.target.value as PropertyAvailability)
                        }
                        aria-label={`Availability status for ${listing.title}`}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0509F9]"
                      >
                        <option value="Available">Available</option>
                        <option value="Rented">Rented</option>
                        <option value="Unavailable">Unavailable</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(listing)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 font-semibold hover:border-[#0509F9] hover:text-[#0509F9] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {confirmDeleteId === listing.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(listing)}
                            className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(listing.id)}
                          aria-label={`Remove ${listing.title}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-rose-600 font-semibold hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </section>
      ) : activeTab === 'requests' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#0B1238]">
                Active Property Requests from Users
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Submit matching properties directly to Syntonía Administration. Requester email and telephone numbers are kept private.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-[#F6F7FB] px-3 py-1.5 rounded-full border border-slate-200">
              <ShieldAlert className="w-3.5 h-3.5 text-[#0509F9]" />
              <span>Privacy Protected · Admin Mediated</span>
            </span>
          </div>

          <FormFeedbackBanner type="error" message={requestsError} />

          {requestsLoading && propertyRequests.length === 0 ? (
            <RequestListSkeleton count={3} />
          ) : propertyRequests.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <FileSearch className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-display font-semibold text-base text-slate-900">
                No active property requests right now
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When tenants and prospective renters submit custom requests, you will receive an instant notification here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {propertyRequests.map((reqItem, idx) => {
                const isHighlighted = highlightedRequestId === reqItem.id;
                const myResponses = reqItem.partnerResponses || [];
                const specs = reqItem.specifications || {};

                return (
                  <motion.article
                    key={reqItem.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.18), ease: EASE_SMOOTH }}
                    className={`bg-white rounded-2xl p-4 sm:p-5 space-y-3.5 border transition-colors ${
                      isHighlighted
                        ? 'border-[#0509F9] ring-2 ring-[#0509F9]/15'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0509F9]">
                            {reqItem.referenceId}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            {reqItem.propertyType}
                          </span>
                          {reqItem.matchPriority === 'Matched' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF1FF] text-[#0509F9] text-[11px] font-semibold">
                              <Sparkles className="w-3 h-3" />
                              Area / Category Match
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold">
                            {reqItem.status}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-base sm:text-lg text-[#0B1238]">
                          {reqItem.propertyType} in {reqItem.preferredArea}, {reqItem.preferredCity},{' '}
                          {reqItem.preferredState}
                        </h3>
                        {reqItem.preferredStreetsOrLandmarks && (
                          <p className="text-xs text-slate-500">
                            Landmarks / Streets: {reqItem.preferredStreetsOrLandmarks}
                          </p>
                        )}
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-[11px] text-slate-500">Target Budget</p>
                        <p className="font-display font-bold text-sm sm:text-base text-[#0B1238] tabular-nums">
                          {formatBudgetRange(reqItem)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Requested {reqItem.createdAt} · by {reqItem.requesterName}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F6F7FB] border border-slate-100 text-xs text-slate-700 space-y-2">
                      <p className="leading-relaxed">{reqItem.additionalRequirements}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {typeof specs.bedrooms === 'number' && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            {specs.bedrooms} Bed(s)
                          </span>
                        )}
                        {typeof specs.bathrooms === 'number' && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            {specs.bathrooms} Bath(s)
                          </span>
                        )}
                        {specs.furnishing && specs.furnishing !== 'Any' && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            {specs.furnishing}
                          </span>
                        )}
                        {specs.parkingRequirement && specs.parkingRequirement !== 'Any' && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            Parking: {specs.parkingRequirement}
                          </span>
                        )}
                        {specs.preferredSize && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            Size: {specs.preferredSize}
                          </span>
                        )}
                        {specs.checkInDate && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                            Stay: {specs.checkInDate} → {specs.checkOutDate || 'Flexible'}
                          </span>
                        )}
                        {Array.isArray(specs.facilities) &&
                          specs.facilities.map((fac) => (
                            <span
                              key={fac}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]"
                            >
                              {fac}
                            </span>
                          ))}
                      </div>
                    </div>

                    {myResponses.length > 0 && (
                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5 text-xs">
                        <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <span>You submitted {myResponses.length} matching property option(s):</span>
                        </p>
                        {myResponses.map((resp) => (
                          <div key={resp.id} className="text-emerald-900 pl-5">
                            • <strong>{resp.propertyTitle}</strong> ({resp.neighbourhood}, {resp.state}) —{' '}
                            {formatNaira(resp.priceNaira)} {resp.duration}
                            {resp.existingListingRef ? ` · ${resp.existingListingRef}` : ''}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[11px] text-slate-500">
                        Total partner submissions so far: <strong>{reqItem.partnerResponsesCount || 0}</strong>
                      </span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TACTILE}
                        onClick={() => openRespondModal(reqItem)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] transition-colors cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>I Have a Matching Property</span>
                      </motion.button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#0B1238]">
              Tenant Enquiries (Routed via Syntonía Official Desk)
            </h2>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-[#0509F9]" />
              Partner phones stay private
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {partnerEnquiries.map((enq) => (
              <div
                key={enq.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {enq.prospectName} · <span className="font-mono text-[#0509F9]">{enq.propertyRef}</span>
                  </p>
                  <p className="text-slate-600 mt-0.5">{enq.propertyTitle}</p>
                  <p className="text-slate-400 mt-0.5">
                    {enq.channel} · {enq.receivedAt}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#EEF1FF] text-[#0509F9] font-semibold">
                  {enq.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
        </motion.div>
      </AnimatePresence>

      {/* "I Have a Matching Property" Modal */}
      <AnimatedModal
        isOpen={Boolean(respondingRequest)}
        onClose={() => setRespondingRequest(null)}
        ariaLabelledBy="match-property-modal-title"
        maxWidthClass="max-w-2xl"
      >
        {respondingRequest && (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="font-mono text-[11px] font-bold text-[#0509F9]">
                  {respondingRequest.referenceId} · {respondingRequest.propertyType}
                </p>
                <h2
                  id="match-property-modal-title"
                  className="font-display font-bold text-lg text-[#0B1238]"
                >
                  Submit a Matching Property
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Requested for {respondingRequest.preferredArea}, {respondingRequest.preferredCity},{' '}
                  {respondingRequest.preferredState} · Budget {formatBudgetRange(respondingRequest)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRespondingRequest(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormFeedbackBanner type="error" message={matchError} />

            <form onSubmit={handleSubmitMatchResponse} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F6F7FB] border border-slate-200">
                {[
                  { id: 'existing-listing' as const, label: 'Attach Existing Listing' },
                  { id: 'new-property' as const, label: 'Submit New Property' },
                ].map((opt) => {
                  const isSelected = matchForm.submissionMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setMatchForm((prev) => ({ ...prev, submissionMode: opt.id }))
                      }
                      className={`relative py-2 px-3 rounded-lg font-semibold cursor-pointer transition-colors ${
                        isSelected ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="match-mode-pill"
                          transition={SPRING_TACTILE}
                          className="absolute inset-0 rounded-lg bg-[#0509F9]"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {matchForm.submissionMode === 'existing-listing' ? (
                <div className="space-y-2.5">
                  <label className="block font-semibold text-slate-700">
                    Select from Your Syntonía Listings *
                  </label>
                  {partnerManagedListings.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
                      You have no listings in Partner Space yet. Switch to &ldquo;Submit New Property&rdquo; above to enter property details.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {partnerManagedListings.map((listing) => {
                        const alreadyAttached = (respondingRequest.partnerResponses || []).some(
                          (r) => r.existingListingId === listing.id
                        );
                        return (
                          <label
                            key={listing.id}
                            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                              alreadyAttached
                                ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                : matchForm.existingListingId === listing.id
                                  ? 'bg-[#EEF1FF]/70 border-[#0509F9] cursor-pointer'
                                  : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                            }`}
                          >
                            <input
                              type="radio"
                              name="existingListingId"
                              disabled={alreadyAttached}
                              checked={matchForm.existingListingId === listing.id}
                              onChange={() =>
                                setMatchForm((prev) => ({ ...prev, existingListingId: listing.id }))
                              }
                            />
                            <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                              <ImageWithFallback
                                src={listing.images[0]?.url}
                                alt={listing.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900 truncate">
                                {listing.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {listing.referenceId} · {listing.neighbourhood}, {listing.state} ·{' '}
                                {formatNaira(listing.priceNaira)} {listing.duration}
                              </p>
                              {alreadyAttached && (
                                <span className="text-[10px] font-semibold text-emerald-700">
                                  Already submitted for this request
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Property Title *
                    </label>
                    <input
                      type="text"
                      value={matchForm.propertyTitle}
                      onChange={(e) => {
                        setMatchForm((prev) => ({ ...prev, propertyTitle: e.target.value }));
                        clearMatchFieldError('propertyTitle');
                      }}
                      placeholder="e.g. Newly Finished 2-Bedroom Flat near Admiralty Way"
                      className={`w-full h-10 px-3 rounded-xl border text-sm ${
                        matchFieldErrors.propertyTitle ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    <FieldError message={matchFieldErrors.propertyTitle} />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                    <select
                      value={matchForm.propertyCategory}
                      onChange={(e) =>
                        setMatchForm((prev) => ({
                          ...prev,
                          propertyCategory: e.target.value as PropertyCategory,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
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
                      value={matchForm.state}
                      onChange={(e) => setMatchForm((prev) => ({ ...prev, state: e.target.value }))}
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
                    <label className="block font-semibold text-slate-700 mb-1">City / Town *</label>
                    <input
                      type="text"
                      value={matchForm.city}
                      onChange={(e) => {
                        setMatchForm((prev) => ({ ...prev, city: e.target.value }));
                        clearMatchFieldError('city');
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-sm ${
                        matchFieldErrors.city ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    <FieldError message={matchFieldErrors.city} />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Neighbourhood *
                    </label>
                    <input
                      type="text"
                      value={matchForm.neighbourhood}
                      onChange={(e) => {
                        setMatchForm((prev) => ({ ...prev, neighbourhood: e.target.value }));
                        clearMatchFieldError('neighbourhood');
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-sm ${
                        matchFieldErrors.neighbourhood ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    <FieldError message={matchFieldErrors.neighbourhood} />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Rental Price (₦) *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={matchForm.priceNaira}
                      onChange={(e) => {
                        setMatchForm((prev) => ({
                          ...prev,
                          priceNaira: sanitizeNumericInput(e.target.value),
                        }));
                        clearMatchFieldError('priceNaira');
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${
                        matchFieldErrors.priceNaira ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    <FieldError message={matchFieldErrors.priceNaira} />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Duration</label>
                    <select
                      value={matchForm.duration}
                      onChange={(e) =>
                        setMatchForm((prev) => ({
                          ...prev,
                          duration: e.target.value as RentalDuration,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    >
                      <option value="per annum">per annum</option>
                      <option value="per month">per month</option>
                      <option value="per night">per night</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Property Details & Features *
                    </label>
                    <textarea
                      rows={3}
                      value={matchForm.description}
                      onChange={(e) => {
                        setMatchForm((prev) => ({ ...prev, description: e.target.value }));
                        clearMatchFieldError('description');
                      }}
                      placeholder="Describe rooms, power supply, estate security, and inspection readiness..."
                      className={`w-full p-3 rounded-xl border text-sm ${
                        matchFieldErrors.description ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    <FieldError message={matchFieldErrors.description} />
                  </div>
                  <div className="sm:col-span-2 p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2.5">
                    <span className="block font-semibold text-slate-800">
                      Property Photographs *
                    </span>
                    <PropertyImageManager
                      images={matchForm.images}
                      onChange={(nextImages) => {
                        setMatchForm((prev) => ({ ...prev, images: nextImages }));
                        clearMatchFieldError('images');
                      }}
                      error={matchFieldErrors.images}
                      onClearError={() => clearMatchFieldError('images')}
                      onLoadSamplePhotos={() => {
                        setMatchForm((prev) => ({ ...prev, images: SAMPLE_DEMO_GALLERY }));
                        clearMatchFieldError('images');
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes for Syntonía Administration (Optional)
                </label>
                <textarea
                  rows={2}
                  value={matchForm.notesToAdmin}
                  onChange={(e) => {
                    setMatchForm((prev) => ({ ...prev, notesToAdmin: e.target.value }));
                    clearMatchFieldError('notesToAdmin');
                  }}
                  placeholder="Inspection window, agency terms, or move-in readiness..."
                  className={`w-full p-3 rounded-xl border text-sm ${
                    matchFieldErrors.notesToAdmin ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={matchFieldErrors.notesToAdmin} />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRespondingRequest(null)}
                  className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={submittingMatch}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TACTILE}
                  className="px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-60 cursor-pointer"
                >
                  {submittingMatch ? 'Submitting...' : 'Submit Match to Admin'}
                </motion.button>
              </div>
            </form>
          </>
        )}
      </AnimatedModal>

      {/* List / Edit Property Modal */}
      <AnimatedModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        ariaLabelledBy="partner-listing-modal-title"
        maxWidthClass="max-w-2xl"
      >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2
                  id="partner-listing-modal-title"
                  className="font-display font-bold text-lg text-[#0B1238]"
                >
                  {editingListing ? 'Edit Property Listing' : 'List a Property'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Private partner telephone numbers are never exposed publicly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FormFeedbackBanner type="error" message={formError} />

            <form onSubmit={handleSaveListing} noValidate className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Property Title *</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => {
                      setForm({ ...form, title: e.target.value });
                      clearFormFieldError('title');
                    }}
                    placeholder="e.g. Renovated 2-Bedroom Flat in Yaba"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      formFieldErrors.title ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={formFieldErrors.title} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as PropertyCategory })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="apartments">Apartment</option>
                    <option value="shortlets">Shortlet</option>
                    <option value="offices">Office Space</option>
                    <option value="shops">Shop / Retail</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Property Type</label>
                  <input
                    type="text"
                    value={form.propertyType}
                    onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                    placeholder="e.g. Serviced Flat, Duplex, Office Suite"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State *</label>
                  <select
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City / Town *</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => {
                      setForm({ ...form, city: e.target.value });
                      clearFormFieldError('city');
                    }}
                    placeholder="e.g. Lekki, Yaba, Wuse II"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      formFieldErrors.city ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={formFieldErrors.city} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Neighbourhood *</label>
                  <input
                    type="text"
                    value={form.neighbourhood}
                    onChange={(e) => {
                      setForm({ ...form, neighbourhood: e.target.value });
                      clearFormFieldError('neighbourhood');
                    }}
                    placeholder="e.g. Lekki Phase 1"
                    className={`w-full h-10 px-3 rounded-xl border text-sm ${
                      formFieldErrors.neighbourhood ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={formFieldErrors.neighbourhood} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rental Price (₦) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.priceNaira}
                    onChange={(e) => {
                      setForm({ ...form, priceNaira: sanitizeNumericInput(e.target.value) });
                      clearFormFieldError('priceNaira');
                    }}
                    placeholder="e.g. 2800000"
                    className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums ${
                      formFieldErrors.priceNaira ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={formFieldErrors.priceNaira} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Rental Duration</label>
                  <select
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value as RentalDuration })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="per annum">per annum</option>
                    <option value="per month">per month</option>
                    <option value="per night">per night</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Furnishing</label>
                  <select
                    value={form.furnishing}
                    onChange={(e) => setForm({ ...form, furnishing: e.target.value as FurnishingStatus })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    <option value="Furnished">Furnished</option>
                    <option value="Semi-Furnished">Semi-Furnished</option>
                    <option value="Unfurnished">Unfurnished</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bedrooms</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.bedrooms}
                      onChange={(e) => {
                        const clean = sanitizeNumericInput(e.target.value);
                        setForm({ ...form, bedrooms: clean === '' ? 0 : Number(clean) });
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bathrooms</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.bathrooms}
                      onChange={(e) => {
                        const clean = sanitizeNumericInput(e.target.value);
                        setForm({ ...form, bathrooms: clean === '' ? 0 : Number(clean) });
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Parking</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.parkingSpaces}
                      onChange={(e) => {
                        const clean = sanitizeNumericInput(e.target.value);
                        setForm({ ...form, parkingSpaces: clean === '' ? 0 : Number(clean) });
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Description *</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => {
                      setForm({ ...form, description: e.target.value });
                      clearFormFieldError('description');
                    }}
                    placeholder="Describe utilities, estate rules, and nearby landmarks..."
                    className={`w-full p-3 rounded-xl border text-sm ${
                      formFieldErrors.description ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={formFieldErrors.description} />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F6F7FB] border border-slate-200 space-y-2.5">
                <p className="font-semibold text-slate-800">Property Pictures *</p>
                <PropertyImageManager
                  images={form.images}
                  onChange={(nextImages) => {
                    setForm((prev) => ({ ...prev, images: nextImages }));
                    clearFormFieldError('images');
                  }}
                  error={formFieldErrors.images}
                  onClearError={() => clearFormFieldError('images')}
                  onLoadSamplePhotos={() => {
                    setForm((prev) => ({ ...prev, images: SAMPLE_DEMO_GALLERY }));
                    clearFormFieldError('images');
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={saving}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TACTILE}
                  className="px-5 py-2.5 rounded-full bg-[#0509F9] text-white text-xs font-semibold hover:bg-[#0407d4] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? 'Saving...'
                    : editingListing
                      ? 'Save Changes'
                      : 'Publish Property'}
                </motion.button>
              </div>
            </form>
      </AnimatedModal>
    </div>
  );
};
