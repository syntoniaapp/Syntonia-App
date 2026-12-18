import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  FurnishingStatus,
  PropertyApprovalStatus,
  PropertyAvailability,
  PropertyCategory,
  PropertyCategoryOption,
  PropertyGalleryItem,
  PropertyListing,
  RentalDuration,
} from '../types/syntonia';

export interface PropertyCategoryDbRow {
  slug: string;
  label: string;
  default_duration: string;
}

export interface PropertyListingDbRow {
  id: string;
  reference_id: string;
  title: string;
  category: string;
  property_type: string;
  description: string;
  state: string;
  city: string;
  neighbourhood: string;
  address_description: string;
  price_naira: number | string;
  duration: string;
  availability: string;
  verified_by_syntonia: boolean;
  bedrooms: number | string;
  bathrooms: number | string;
  toilets: number | string;
  parking_spaces: number | string;
  furnishing: string;
  electricity_info: string;
  water_supply: string;
  security_info: string;
  facilities: string[] | null;
  additional_info: string | null;
  images: unknown;
  featured: boolean;
  partner_role_label: string;
  approval_status: string;
  created_at: string;
}

export interface MarketplacePropertyFilters {
  category?: 'all' | PropertyCategory;
  search?: string;
  state?: string;
  furnishing?: 'All' | FurnishingStatus;
  minBedrooms?: number;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'latest' | 'price-asc' | 'price-desc' | 'relevance';
  limit?: number;
}

export const PROPERTY_LISTING_PUBLIC_COLUMNS = [
  'id',
  'reference_id',
  'title',
  'category',
  'property_type',
  'description',
  'state',
  'city',
  'neighbourhood',
  'address_description',
  'price_naira',
  'duration',
  'availability',
  'verified_by_syntonia',
  'bedrooms',
  'bathrooms',
  'toilets',
  'parking_spaces',
  'furnishing',
  'electricity_info',
  'water_supply',
  'security_info',
  'facilities',
  'additional_info',
  'images',
  'featured',
  'partner_role_label',
  'approval_status',
  'created_at',
].join(', ');

const CATEGORY_ORDER: Record<PropertyCategory, number> = {
  apartments: 0,
  shortlets: 1,
  offices: 2,
  shops: 3,
};

const VALID_CATEGORIES = new Set<PropertyCategory>(['apartments', 'shortlets', 'offices', 'shops']);
const VALID_DURATIONS = new Set<RentalDuration>(['per annum', 'per night', 'per month']);
const VALID_AVAILABILITY = new Set<PropertyAvailability>(['Available', 'Rented', 'Unavailable']);
const VALID_FURNISHING = new Set<FurnishingStatus>(['Furnished', 'Semi-Furnished', 'Unfurnished']);
const VALID_APPROVAL_STATUS = new Set<PropertyApprovalStatus>([
  'Approved',
  'Pending Admin Review',
  'Rejected',
  'Suspended',
]);
const VALID_PARTNER_ROLES = new Set<PropertyListing['partnerRoleLabel']>([
  'Landlord',
  'Direct Caretaker',
  'Direct Agent',
]);
const VALID_SVG_VARIANTS = new Set<'floorplan' | 'neighborhood' | 'utilities'>([
  'floorplan',
  'neighborhood',
  'utilities',
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPropertyUuid(value: string | undefined | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function formatSupabasePropertyError(err: {
  code?: string | null;
  message?: string | null;
} | null | undefined): string {
  const code = (err?.code || '').toUpperCase();
  const message = (err?.message || '').trim();
  const lower = message.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return 'Unable to connect to Syntonía property listings. Please check your internet connection and try again.';
  }

  if (code === '42501' || lower.includes('permission denied')) {
    return 'Property listings could not be loaded due to database permissions.';
  }

  return message || 'Unable to load property listings right now. Please try again.';
}

function normalizeCategory(raw: string): PropertyCategory {
  return VALID_CATEGORIES.has(raw as PropertyCategory) ? (raw as PropertyCategory) : 'apartments';
}

function normalizeDuration(raw: string): RentalDuration {
  return VALID_DURATIONS.has(raw as RentalDuration) ? (raw as RentalDuration) : 'per annum';
}

function normalizeAvailability(raw: string): PropertyAvailability {
  return VALID_AVAILABILITY.has(raw as PropertyAvailability)
    ? (raw as PropertyAvailability)
    : 'Unavailable';
}

function normalizeFurnishing(raw: string): FurnishingStatus {
  return VALID_FURNISHING.has(raw as FurnishingStatus)
    ? (raw as FurnishingStatus)
    : 'Unfurnished';
}

function normalizeApprovalStatus(raw: string): PropertyApprovalStatus {
  return VALID_APPROVAL_STATUS.has(raw as PropertyApprovalStatus)
    ? (raw as PropertyApprovalStatus)
    : 'Pending Admin Review';
}

function normalizePartnerRoleLabel(raw: string): PropertyListing['partnerRoleLabel'] {
  return VALID_PARTNER_ROLES.has(raw as PropertyListing['partnerRoleLabel'])
    ? (raw as PropertyListing['partnerRoleLabel'])
    : 'Landlord';
}

function mapPropertyImages(rawImages: unknown, fallbackTitle: string): PropertyGalleryItem[] {
  if (!Array.isArray(rawImages)) {
    return [];
  }

  const mapped: PropertyGalleryItem[] = [];
  rawImages.forEach((entry, idx) => {
    if (typeof entry === 'string') {
      const trimmed = entry.trim();
      if (trimmed) {
        mapped.push({
          id: `img-${idx + 1}`,
          url: trimmed,
          caption: fallbackTitle,
        });
      }
      return;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
      const rawVariant =
        typeof obj.svgVariant === 'string' &&
        VALID_SVG_VARIANTS.has(obj.svgVariant as 'floorplan' | 'neighborhood' | 'utilities')
          ? (obj.svgVariant as 'floorplan' | 'neighborhood' | 'utilities')
          : undefined;

      if (!rawUrl && !rawVariant) {
        return;
      }

      const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `img-${idx + 1}`;
      const rawCaption =
        typeof obj.caption === 'string' && obj.caption.trim()
          ? obj.caption.trim()
          : fallbackTitle;

      mapped.push({
        id: rawId,
        ...(rawUrl ? { url: rawUrl } : {}),
        ...(rawVariant ? { svgVariant: rawVariant } : {}),
        caption: rawCaption,
      });
    }
  });

  return mapped;
}

export function mapPropertyCategoryRow(row: PropertyCategoryDbRow): PropertyCategoryOption | null {
  if (!VALID_CATEGORIES.has(row.slug as PropertyCategory)) {
    return null;
  }
  return {
    slug: row.slug as PropertyCategory,
    label: (row.label || '').trim() || row.slug,
    defaultDuration: normalizeDuration(row.default_duration),
  };
}

export function mapPropertyListingRow(row: PropertyListingDbRow): PropertyListing {
  const title = (row.title || '').trim();
  return {
    id: row.id,
    referenceId: (row.reference_id || '').trim(),
    title,
    category: normalizeCategory(row.category),
    propertyType: (row.property_type || '').trim(),
    description: (row.description || '').trim(),
    state: (row.state || '').trim(),
    city: (row.city || '').trim(),
    neighbourhood: (row.neighbourhood || '').trim(),
    addressDescription: (row.address_description || '').trim(),
    priceNaira: Number(row.price_naira ?? 0),
    duration: normalizeDuration(row.duration),
    availability: normalizeAvailability(row.availability),
    verifiedBySyntonia: Boolean(row.verified_by_syntonia),
    bedrooms: Number(row.bedrooms ?? 0),
    bathrooms: Number(row.bathrooms ?? 0),
    toilets: Number(row.toilets ?? 0),
    parkingSpaces: Number(row.parking_spaces ?? 0),
    furnishing: normalizeFurnishing(row.furnishing),
    electricityInfo: (row.electricity_info || '').trim(),
    waterSupply: (row.water_supply || '').trim(),
    securityInfo: (row.security_info || '').trim(),
    facilities: Array.isArray(row.facilities)
      ? row.facilities.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [],
    additionalInfo:
      typeof row.additional_info === 'string' && row.additional_info.trim()
        ? row.additional_info.trim()
        : undefined,
    images: mapPropertyImages(row.images, title),
    featured: Boolean(row.featured),
    createdAt: row.created_at,
    partnerRoleLabel: normalizePartnerRoleLabel(row.partner_role_label),
    approvalStatus: normalizeApprovalStatus(row.approval_status),
  };
}

export async function fetchPropertyCategories(): Promise<{
  categories: PropertyCategoryOption[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { categories: [] };
  }

  try {
    const { data, error } = await supabase
      .from('property_categories')
      .select('slug, label, default_duration');

    if (error) {
      console.warn('[Syntonía Properties] Failed to load property_categories:', {
        code: error.code ?? null,
        message: error.message,
      });
      return {
        categories: [],
        error: formatSupabasePropertyError(error),
      };
    }

    const categories = ((data || []) as PropertyCategoryDbRow[])
      .map(mapPropertyCategoryRow)
      .filter((item): item is PropertyCategoryOption => item !== null)
      .sort((a, b) => (CATEGORY_ORDER[a.slug] ?? 99) - (CATEGORY_ORDER[b.slug] ?? 99));

    return { categories };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Syntonía Properties] Unexpected error loading property_categories:', msg);
    return {
      categories: [],
      error: formatSupabasePropertyError({ message: msg }),
    };
  }
}

export async function fetchApprovedAvailableProperties(
  filters: MarketplacePropertyFilters = {}
): Promise<{
  properties: PropertyListing[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { properties: [] };
  }

  try {
    let query = supabase
      .from('property_listings')
      .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
      .eq('approval_status', 'Approved')
      .eq('availability', 'Available');

    if (filters.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }

    if (filters.state && filters.state !== 'All') {
      query = query.eq('state', filters.state);
    }

    if (filters.furnishing && filters.furnishing !== 'All') {
      query = query.eq('furnishing', filters.furnishing);
    }

    if (typeof filters.minBedrooms === 'number' && filters.minBedrooms > 0) {
      query = query.gte('bedrooms', filters.minBedrooms);
    }

    if (typeof filters.minPrice === 'number') {
      query = query.gte('price_naira', filters.minPrice);
    }

    if (typeof filters.maxPrice === 'number') {
      query = query.lte('price_naira', filters.maxPrice);
    }

    const rawSearch = (filters.search || '').trim();
    if (rawSearch) {
      const sanitized = rawSearch.replace(/[,()]/g, ' ').replace(/\s+/g, ' ').trim();
      if (sanitized) {
        const pattern = `%${sanitized}%`;
        query = query.or(
          `title.ilike.${pattern},state.ilike.${pattern},city.ilike.${pattern},neighbourhood.ilike.${pattern},property_type.ilike.${pattern},reference_id.ilike.${pattern}`
        );
      }
    }

    if (filters.sortBy === 'price-asc') {
      query = query.order('price_naira', { ascending: true }).order('created_at', { ascending: false });
    } else if (filters.sortBy === 'price-desc') {
      query = query.order('price_naira', { ascending: false }).order('created_at', { ascending: false });
    } else if (filters.sortBy === 'relevance') {
      query = query
        .order('featured', { ascending: false })
        .order('verified_by_syntonia', { ascending: false })
        .order('created_at', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    if (typeof filters.limit === 'number' && filters.limit > 0) {
      query = query.limit(filters.limit);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('[Syntonía Properties] Failed to load property_listings:', {
        code: error.code ?? null,
        message: error.message,
      });
      return {
        properties: [],
        error: formatSupabasePropertyError(error),
      };
    }

    const properties = ((data || []) as unknown as PropertyListingDbRow[])
      .map(mapPropertyListingRow)
      .filter((item) => item.approvalStatus === 'Approved' && item.availability === 'Available');

    return { properties };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Syntonía Properties] Unexpected error loading property_listings:', msg);
    return {
      properties: [],
      error: formatSupabasePropertyError({ message: msg }),
    };
  }
}

export async function fetchApprovedAvailablePropertyById(id: string): Promise<{
  property: PropertyListing | null;
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { property: null };
  }

  if (!isPropertyUuid(id)) {
    return { property: null };
  }

  try {
    const { data, error } = await supabase
      .from('property_listings')
      .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
      .eq('id', id.trim())
      .eq('approval_status', 'Approved')
      .eq('availability', 'Available')
      .maybeSingle();

    if (error) {
      console.warn('[Syntonía Properties] Failed to load property detail:', {
        id,
        code: error.code ?? null,
        message: error.message,
      });
      return {
        property: null,
        error: formatSupabasePropertyError(error),
      };
    }

    if (!data) {
      return { property: null };
    }

    const mapped = mapPropertyListingRow(data as unknown as PropertyListingDbRow);
    if (mapped.approvalStatus !== 'Approved' || mapped.availability !== 'Available') {
      return { property: null };
    }

    return { property: mapped };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Syntonía Properties] Unexpected error loading property detail:', msg);
    return {
      property: null,
      error: formatSupabasePropertyError({ message: msg }),
    };
  }
}

export async function fetchSavedPropertyIds(userId: string): Promise<string[]> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(userId)) return [];
  const { data, error } = await supabase
    .from('saved_properties')
    .select('property_id')
    .eq('user_id', userId);
  if (error || !Array.isArray(data)) return [];
  return data.map((r: { property_id: string }) => r.property_id).filter(Boolean);
}

export async function toggleSavedPropertyInSupabase(
  userId: string,
  propertyId: string,
  currentlySaved: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(userId) || !isPropertyUuid(propertyId)) {
    return { ok: false, error: 'Sign in with a valid account to save properties.' };
  }
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_properties')
      .delete()
      .eq('user_id', userId)
      .eq('property_id', propertyId);
    return error ? { ok: false, error: formatSupabasePropertyError(error) } : { ok: true };
  }
  const { error } = await supabase
    .from('saved_properties')
    .insert({ user_id: userId, property_id: propertyId });
  if (error && error.code !== '23505') {
    return { ok: false, error: formatSupabasePropertyError(error) };
  }
  return { ok: true };
}

function mapPropertyRequestRow(
  row: Record<string, unknown>,
  updatesMap?: Map<string, import('../types/syntonia').PropertyRequestUpdateEntry[]>,
  responsesMap?: Map<string, import('../types/syntonia').PartnerRequestResponse[]>,
  requesterMeta?: { fullName: string; username: string }
): import('../types/syntonia').PropertyRequestRecord {
  return {
    id: String(row.id),
    referenceId: String(row.reference_id || ''),
    requesterId: String(row.requester_id || ''),
    requesterName: requesterMeta?.fullName || 'Syntonía Member',
    requesterUsername: requesterMeta?.username || 'member',
    requesterEmail: typeof row.requester_email === 'string' ? row.requester_email : undefined,
    requesterPhone: typeof row.requester_phone === 'string' ? row.requester_phone : undefined,
    preferredContactMethod:
      typeof row.preferred_contact_method === 'string'
        ? (row.preferred_contact_method as import('../types/syntonia').PreferredContactMethod)
        : undefined,
    propertyType: String(row.property_type || 'Apartment') as import('../types/syntonia').PropertyRequestType,
    preferredState: String(row.preferred_state || ''),
    preferredCity: String(row.preferred_city || ''),
    preferredArea: String(row.preferred_area || ''),
    preferredStreetsOrLandmarks:
      typeof row.preferred_streets_or_landmarks === 'string' && row.preferred_streets_or_landmarks
        ? row.preferred_streets_or_landmarks
        : undefined,
    budgetMin: Number(row.budget_min ?? 0),
    budgetMax: Number(row.budget_max ?? 0),
    currency: String(row.currency || 'NGN') as import('../types/syntonia').PropertyRequestCurrency,
    paymentPeriod: String(row.payment_period || 'yearly') as import('../types/syntonia').PropertyRequestPeriod,
    specifications:
      row.specifications && typeof row.specifications === 'object'
        ? (row.specifications as import('../types/syntonia').PropertyRequestSpecifications)
        : {},
    additionalRequirements: String(row.additional_requirements || ''),
    status: String(row.status || 'New Request') as import('../types/syntonia').PropertyRequestStatus,
    createdAt: typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : '',
    updatedAt: typeof row.updated_at === 'string'
      ? row.updated_at.slice(0, 10)
      : typeof row.created_at === 'string'
        ? row.created_at.slice(0, 10)
        : '',
    matchPriority:
      row.match_priority === 'Matched' || row.match_priority === 'General'
        ? row.match_priority
        : undefined,
    partnerResponses: responsesMap?.get(String(row.id)),
    partnerResponsesCount: responsesMap?.get(String(row.id))?.length,
    updates: updatesMap?.get(String(row.id)),
    notifiedPartnerCount: Array.isArray(row.notified_partner_ids)
      ? row.notified_partner_ids.length
      : undefined,
    failedPartnerCount: Array.isArray(row.failed_partner_ids)
      ? row.failed_partner_ids.length
      : undefined,
  };
}

export async function fetchMySupabasePropertyRequests(
  userId: string
): Promise<import('../types/syntonia').PropertyRequestRecord[]> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(userId)) return [];

  const { data: reqRows, error } = await supabase
    .from('property_requests')
    .select('*')
    .eq('requester_id', userId)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(reqRows) || reqRows.length === 0) return [];

  const reqIds = reqRows.map((r) => String(r.id));
  const [updRes, fwdRes] = await Promise.all([
    supabase
      .from('property_request_updates')
      .select('id, request_id, author_label, message, status_snapshot, forwarded_response_id, created_at')
      .in('request_id', reqIds)
      .order('created_at', { ascending: true }),
    supabase
      .from('property_request_responses')
      .select('id, request_id, property_title, neighbourhood, city, state, price_naira, existing_listing_id')
      .in('request_id', reqIds)
      .eq('forwarded_to_requester', true),
  ]);

  const fwdById = new Map<string, Record<string, unknown>>();
  for (const resp of fwdRes.data || []) {
    fwdById.set(String(resp.id), resp as Record<string, unknown>);
  }

  const updatesMap = new Map<string, import('../types/syntonia').PropertyRequestUpdateEntry[]>();
  for (const upd of updRes.data || []) {
    const reqId = String(upd.request_id);
    const list = updatesMap.get(reqId) || [];
    const fwd = upd.forwarded_response_id ? fwdById.get(String(upd.forwarded_response_id)) : undefined;
    list.push({
      id: String(upd.id),
      date: typeof upd.created_at === 'string' ? upd.created_at.slice(0, 10) : '',
      authorLabel: String(upd.author_label || 'Syntonía Administration'),
      message: String(upd.message || ''),
      statusSnapshot: upd.status_snapshot as import('../types/syntonia').PropertyRequestStatus | undefined,
      forwardedListingTitle: fwd ? String(fwd.property_title || '') : undefined,
      forwardedListingLocation: fwd
        ? `${String(fwd.neighbourhood || '')}, ${String(fwd.city || '')}, ${String(fwd.state || '')}`
        : undefined,
      forwardedListingPriceNaira: fwd ? Number(fwd.price_naira ?? 0) : undefined,
    });
    updatesMap.set(reqId, list);
  }

  return reqRows.map((row) => mapPropertyRequestRow(row as Record<string, unknown>, updatesMap));
}

export async function submitSupabasePropertyRequest(params: {
  userId: string;
  requesterEmail: string;
  requesterName: string;
  requesterUsername: string;
  input: {
    propertyType: import('../types/syntonia').PropertyRequestType;
    preferredState: string;
    preferredCity: string;
    preferredArea: string;
    preferredStreetsOrLandmarks?: string;
    budgetMin: number;
    budgetMax: number;
    currency: import('../types/syntonia').PropertyRequestCurrency;
    paymentPeriod: import('../types/syntonia').PropertyRequestPeriod;
    specifications: import('../types/syntonia').PropertyRequestSpecifications;
    additionalRequirements: string;
    requesterPhone: string;
    preferredContactMethod: import('../types/syntonia').PreferredContactMethod;
  };
}): Promise<{ request: import('../types/syntonia').PropertyRequestRecord; message: string }> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(params.userId)) {
    throw new Error('Sign in with a verified account to submit a property request.');
  }

  const refId = `SYN-REQ-${Math.floor(100000 + Math.random() * 900000)}`;
  const normalizedMin = Math.max(0, Math.round(params.input.budgetMin || 0));
  const normalizedMax = Math.max(normalizedMin, Math.round(params.input.budgetMax || normalizedMin || 1));

  const { data, error } = await supabase
    .from('property_requests')
    .insert({
      reference_id: refId,
      requester_id: params.userId,
      requester_email: params.requesterEmail || 'member@syntonia.ng',
      requester_phone: params.input.requesterPhone || 'Not provided',
      preferred_contact_method: params.input.preferredContactMethod,
      property_type: params.input.propertyType,
      preferred_state: params.input.preferredState,
      preferred_city: params.input.preferredCity,
      preferred_area: params.input.preferredArea,
      preferred_streets_or_landmarks: params.input.preferredStreetsOrLandmarks || null,
      budget_min: normalizedMin,
      budget_max: normalizedMax,
      currency: params.input.currency,
      payment_period: params.input.paymentPeriod,
      specifications: params.input.specifications || {},
      additional_requirements: params.input.additionalRequirements,
      status: 'New Request',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabasePropertyError(error));
  }

  return {
    request: mapPropertyRequestRow(data as Record<string, unknown>, undefined, undefined, {
      fullName: params.requesterName,
      username: params.requesterUsername,
    }),
    message:
      'Your property request has been submitted successfully. Syntonía Administration and eligible verified partners have been notified.',
  };
}

export async function cancelSupabasePropertyRequest(
  userId: string,
  requestId: string
): Promise<import('../types/syntonia').PropertyRequestRecord> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(userId) || !isPropertyUuid(requestId)) {
    throw new Error('Unable to cancel this property request.');
  }

  const { data, error } = await supabase
    .from('property_requests')
    .update({ status: 'Cancelled' })
    .eq('id', requestId)
    .eq('requester_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabasePropertyError(error));
  }

  return mapPropertyRequestRow(data as Record<string, unknown>);
}

export async function fetchPartnerSupabaseListings(partnerId: string): Promise<{
  listings: PropertyListing[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId)) {
    return { listings: [] };
  }

  const { data, error } = await supabase
    .from('property_listings')
    .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
    .eq('partner_id', partnerId)
    .order('created_at', { ascending: false });

  if (error) {
    return { listings: [], error: formatSupabasePropertyError(error) };
  }

  return {
    listings: ((data || []) as unknown as PropertyListingDbRow[]).map(mapPropertyListingRow),
  };
}

export async function createPartnerSupabaseListing(
  partnerId: string,
  partnerRole: import('../types/syntonia').PartnerRole | null,
  payload: Record<string, unknown>
): Promise<PropertyListing> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId)) {
    throw new Error('Approved partner session required to create listings.');
  }

  const refId = `SYN-${Math.floor(100000 + Math.random() * 900000)}`;
  const rawImages = Array.isArray(payload.images) ? payload.images : [];
  const { data, error } = await supabase
    .from('property_listings')
    .insert({
      partner_id: partnerId,
      reference_id: refId,
      title: String(payload.title || '').trim(),
      category: normalizeCategory(String(payload.category || 'apartments')),
      property_type: String(payload.propertyType || 'Apartment').trim(),
      description: String(payload.description || '').trim(),
      state: String(payload.state || 'Lagos').trim(),
      city: String(payload.city || '').trim(),
      neighbourhood: String(payload.neighbourhood || '').trim(),
      address_description: String(
        payload.addressDescription || payload.neighbourhood || payload.city || 'Nigeria'
      ).trim(),
      price_naira: Math.max(1000, Math.round(Number(payload.priceNaira ?? 0))),
      duration: normalizeDuration(String(payload.duration || 'per annum')),
      availability: 'Available',
      bedrooms: Math.max(0, Math.round(Number(payload.bedrooms ?? 1))),
      bathrooms: Math.max(0, Math.round(Number(payload.bathrooms ?? 1))),
      toilets: Math.max(0, Math.round(Number(payload.toilets ?? 1))),
      parking_spaces: Math.max(0, Math.round(Number(payload.parkingSpaces ?? 0))),
      furnishing: normalizeFurnishing(String(payload.furnishing || 'Unfurnished')),
      electricity_info: String(payload.electricityInfo || 'Prepaid meter').trim(),
      water_supply: String(payload.waterSupply || 'Treated borehole').trim(),
      security_info: String(payload.securityInfo || 'Gated estate security').trim(),
      facilities: Array.isArray(payload.facilities) ? payload.facilities : [],
      additional_info:
        typeof payload.additionalInfo === 'string' && payload.additionalInfo.trim()
          ? payload.additionalInfo.trim()
          : null,
      images: rawImages,
      partner_role_label: normalizePartnerRoleLabel(partnerRole || 'Landlord'),
    })
    .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(formatSupabasePropertyError(error));
  }

  return mapPropertyListingRow(data as unknown as PropertyListingDbRow);
}

export async function updatePartnerSupabaseListing(
  partnerId: string,
  listingId: string,
  patch: Partial<PropertyListing>
): Promise<PropertyListing> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId) || !isPropertyUuid(listingId)) {
    throw new Error('Approved partner session required to update listings.');
  }

  const dbPatch: Record<string, unknown> = {};
  if (typeof patch.title === 'string') dbPatch.title = patch.title.trim();
  if (typeof patch.category === 'string') dbPatch.category = normalizeCategory(patch.category);
  if (typeof patch.propertyType === 'string') dbPatch.property_type = patch.propertyType.trim();
  if (typeof patch.description === 'string') dbPatch.description = patch.description.trim();
  if (typeof patch.state === 'string') dbPatch.state = patch.state.trim();
  if (typeof patch.city === 'string') dbPatch.city = patch.city.trim();
  if (typeof patch.neighbourhood === 'string') dbPatch.neighbourhood = patch.neighbourhood.trim();
  if (typeof patch.addressDescription === 'string') {
    dbPatch.address_description = patch.addressDescription.trim();
  }
  if (typeof patch.priceNaira === 'number') {
    dbPatch.price_naira = Math.max(1000, Math.round(patch.priceNaira));
  }
  if (typeof patch.duration === 'string') dbPatch.duration = normalizeDuration(patch.duration);
  if (typeof patch.availability === 'string') {
    dbPatch.availability = normalizeAvailability(patch.availability);
  }
  if (typeof patch.bedrooms === 'number') dbPatch.bedrooms = Math.max(0, Math.round(patch.bedrooms));
  if (typeof patch.bathrooms === 'number') dbPatch.bathrooms = Math.max(0, Math.round(patch.bathrooms));
  if (typeof patch.toilets === 'number') dbPatch.toilets = Math.max(0, Math.round(patch.toilets));
  if (typeof patch.parkingSpaces === 'number') {
    dbPatch.parking_spaces = Math.max(0, Math.round(patch.parkingSpaces));
  }
  if (typeof patch.furnishing === 'string') dbPatch.furnishing = normalizeFurnishing(patch.furnishing);
  if (typeof patch.electricityInfo === 'string') dbPatch.electricity_info = patch.electricityInfo.trim();
  if (typeof patch.waterSupply === 'string') dbPatch.water_supply = patch.waterSupply.trim();
  if (typeof patch.securityInfo === 'string') dbPatch.security_info = patch.securityInfo.trim();
  if (Array.isArray(patch.images)) dbPatch.images = patch.images;

  const { data, error } = await supabase
    .from('property_listings')
    .update(dbPatch)
    .eq('id', listingId)
    .eq('partner_id', partnerId)
    .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(formatSupabasePropertyError(error));
  }

  return mapPropertyListingRow(data as unknown as PropertyListingDbRow);
}

export async function deletePartnerSupabaseListing(partnerId: string, listingId: string): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId) || !isPropertyUuid(listingId)) {
    throw new Error('Approved partner session required to remove listings.');
  }

  const { error } = await supabase
    .from('property_listings')
    .delete()
    .eq('id', listingId)
    .eq('partner_id', partnerId);

  if (error) {
    throw new Error(formatSupabasePropertyError(error));
  }
}

export async function fetchPartnerSupabaseEnquiries(
  partnerId: string
): Promise<import('../types/syntonia').PartnerEnquiry[]> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId)) return [];

  const { data, error } = await supabase
    .from('partner_enquiries')
    .select('id, property_id, prospect_name, channel, status, created_at')
    .eq('partner_id', partnerId)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(data) || data.length === 0) return [];

  const propertyIds = Array.from(new Set(data.map((r) => String(r.property_id))));
  const { data: listingsData } = await supabase
    .from('property_listings')
    .select('id, reference_id, title')
    .in('id', propertyIds);

  const listingMap = new Map<string, { ref: string; title: string }>();
  for (const l of listingsData || []) {
    listingMap.set(String(l.id), { ref: String(l.reference_id || ''), title: String(l.title || '') });
  }

  return data.map((row) => {
    const lInfo = listingMap.get(String(row.property_id));
    const status =
      row.status === 'Inspection Scheduled' || row.status === 'Availability Confirmed'
        ? row.status
        : 'Awaiting Response';
    return {
      id: String(row.id),
      propertyRef: lInfo?.ref || 'Listing',
      propertyTitle: lInfo?.title || 'Syntonía Property',
      prospectName: String(row.prospect_name || 'Syntonía Member'),
      channel: 'Syntonía WhatsApp Desk',
      status,
      receivedAt: typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : '',
    };
  });
}

export async function fetchPartnerOpenRequestsRpc(partnerId: string): Promise<{
  requests: import('../types/syntonia').PropertyRequestRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(partnerId)) {
    return { requests: [] };
  }

  const [{ data, error }, { data: myResponses }] = await Promise.all([
    supabase.rpc('get_partner_open_property_requests'),
    supabase
      .from('property_request_responses')
      .select('*')
      .eq('partner_id', partnerId)
      .order('created_at', { ascending: false }),
  ]);

  if (error) {
    return { requests: [], error: formatSupabasePropertyError(error) };
  }

  const responsesMap = new Map<string, import('../types/syntonia').PartnerRequestResponse[]>();
  for (const resp of myResponses || []) {
    const reqId = String(resp.request_id);
    const list = responsesMap.get(reqId) || [];
    list.push({
      id: String(resp.id),
      requestId: reqId,
      partnerId: String(resp.partner_id),
      partnerName: 'You',
      partnerRole: normalizePartnerRoleLabel(String(resp.partner_role || 'Landlord')),
      submissionMode: resp.submission_mode === 'existing-listing' ? 'existing-listing' : 'new-property',
      existingListingId: resp.existing_listing_id ? String(resp.existing_listing_id) : undefined,
      propertyTitle: String(resp.property_title || ''),
      propertyCategory: normalizeCategory(String(resp.property_category || 'apartments')),
      state: String(resp.state || ''),
      city: String(resp.city || ''),
      neighbourhood: String(resp.neighbourhood || ''),
      priceNaira: Number(resp.price_naira ?? 0),
      duration: normalizeDuration(String(resp.duration || 'per annum')),
      description: String(resp.description || ''),
      notesToAdmin: resp.notes_to_admin ? String(resp.notes_to_admin) : undefined,
      images: mapPropertyImages(resp.images, String(resp.property_title || 'Property')),
      forwardedToRequester: Boolean(resp.forwarded_to_requester),
      createdAt: typeof resp.created_at === 'string' ? resp.created_at.slice(0, 10) : '',
    });
    responsesMap.set(reqId, list);
  }

  const rows = Array.isArray(data) ? data : [];
  return {
    requests: rows.map((r) => mapPropertyRequestRow(r as Record<string, unknown>, undefined, responsesMap)),
  };
}

export async function submitPartnerRequestResponseToSupabase(params: {
  partnerId: string;
  partnerRole: import('../types/syntonia').PartnerRole | null;
  requestId: string;
  payload: Record<string, unknown>;
  ownedListings: PropertyListing[];
}): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !isPropertyUuid(params.partnerId)) {
    throw new Error('Approved partner session required to respond to requests.');
  }

  const mode = params.payload.submissionMode === 'existing-listing' ? 'existing-listing' : 'new-property';
  const roleLabel = normalizePartnerRoleLabel(params.partnerRole || 'Landlord');

  let insertRow: Record<string, unknown>;
  if (mode === 'existing-listing') {
    const existingId = String(params.payload.existingListingId || '');
    const matchListing = params.ownedListings.find((l) => l.id === existingId);
    if (!matchListing) {
      throw new Error('Selected listing could not be verified.');
    }
    insertRow = {
      request_id: params.requestId,
      partner_id: params.partnerId,
      partner_role: roleLabel,
      submission_mode: 'existing-listing',
      existing_listing_id: matchListing.id,
      property_title: matchListing.title,
      property_category: matchListing.category,
      state: matchListing.state,
      city: matchListing.city,
      neighbourhood: matchListing.neighbourhood,
      price_naira: Math.max(1000, Math.round(matchListing.priceNaira)),
      duration: matchListing.duration,
      description: matchListing.description,
      notes_to_admin:
        typeof params.payload.notesToAdmin === 'string' && params.payload.notesToAdmin.trim()
          ? params.payload.notesToAdmin.trim()
          : null,
      images: matchListing.images.slice(0, 10),
    };
  } else {
    insertRow = {
      request_id: params.requestId,
      partner_id: params.partnerId,
      partner_role: roleLabel,
      submission_mode: 'new-property',
      existing_listing_id: null,
      property_title: String(params.payload.propertyTitle || '').trim(),
      property_category: normalizeCategory(String(params.payload.propertyCategory || 'apartments')),
      state: String(params.payload.state || 'Lagos').trim(),
      city: String(params.payload.city || '').trim(),
      neighbourhood: String(params.payload.neighbourhood || '').trim(),
      price_naira: Math.max(1000, Math.round(Number(params.payload.priceNaira ?? 0))),
      duration: normalizeDuration(String(params.payload.duration || 'per annum')),
      description: String(params.payload.description || '').trim(),
      notes_to_admin:
        typeof params.payload.notesToAdmin === 'string' && params.payload.notesToAdmin.trim()
          ? params.payload.notesToAdmin.trim()
          : null,
      images: Array.isArray(params.payload.images) ? params.payload.images.slice(0, 10) : [],
    };
  }

  const { error } = await supabase.from('property_request_responses').insert(insertRow);
  if (error) {
    throw new Error(formatSupabasePropertyError(error));
  }
}

export async function fetchAdminSupabaseListings(): Promise<{
  listings: PropertyListing[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) return { listings: [] };
  const { data, error } = await supabase
    .from('property_listings')
    .select(PROPERTY_LISTING_PUBLIC_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return { listings: [], error: formatSupabasePropertyError(error) };
  return {
    listings: ((data || []) as unknown as PropertyListingDbRow[]).map(mapPropertyListingRow),
  };
}

export async function adminReviewPropertyListingRpc(
  listingId: string,
  approvalStatus: PropertyApprovalStatus
): Promise<void> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase client is not configured.');
  }
  const { error } = await supabase.rpc('admin_review_property_listing', {
    p_listing_id: listingId,
    p_approval_status: approvalStatus,
    p_verified_by_syntonia: approvalStatus === 'Approved',
    p_featured: null,
    p_reason: `Set listing approval status to ${approvalStatus}`,
  });
  if (error) {
    throw new Error(formatSupabasePropertyError(error));
  }
}

export async function fetchAdminSupabasePropertyRequests(): Promise<{
  requests: import('../types/syntonia').PropertyRequestRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) return { requests: [] };
  const { data: reqRows, error } = await supabase
    .from('property_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return { requests: [], error: formatSupabasePropertyError(error) };
  if (!Array.isArray(reqRows) || reqRows.length === 0) return { requests: [] };

  const reqIds = reqRows.map((r) => String(r.id));
  const requesterIds = Array.from(new Set(reqRows.map((r) => String(r.requester_id))));

  const [{ data: respData }, { data: profData }] = await Promise.all([
    supabase
      .from('property_request_responses')
      .select('*')
      .in('request_id', reqIds)
      .order('created_at', { ascending: false }),
    supabase
      .from('public_profiles')
      .select('id, full_name, username')
      .in('id', requesterIds),
  ]);

  const profMap = new Map<string, { fullName: string; username: string }>();
  for (const p of profData || []) {
    profMap.set(String(p.id), {
      fullName: String(p.full_name || 'Member'),
      username: String(p.username || 'member'),
    });
  }

  const responsesMap = new Map<string, import('../types/syntonia').PartnerRequestResponse[]>();
  for (const resp of respData || []) {
    const reqId = String(resp.request_id);
    const list = responsesMap.get(reqId) || [];
    list.push({
      id: String(resp.id),
      requestId: reqId,
      partnerId: String(resp.partner_id),
      partnerName: 'Syntonía Partner',
      partnerRole: normalizePartnerRoleLabel(String(resp.partner_role || 'Landlord')),
      submissionMode: resp.submission_mode === 'existing-listing' ? 'existing-listing' : 'new-property',
      existingListingId: resp.existing_listing_id ? String(resp.existing_listing_id) : undefined,
      propertyTitle: String(resp.property_title || ''),
      propertyCategory: normalizeCategory(String(resp.property_category || 'apartments')),
      state: String(resp.state || ''),
      city: String(resp.city || ''),
      neighbourhood: String(resp.neighbourhood || ''),
      priceNaira: Number(resp.price_naira ?? 0),
      duration: normalizeDuration(String(resp.duration || 'per annum')),
      description: String(resp.description || ''),
      notesToAdmin: resp.notes_to_admin ? String(resp.notes_to_admin) : undefined,
      images: mapPropertyImages(resp.images, String(resp.property_title || 'Property')),
      forwardedToRequester: Boolean(resp.forwarded_to_requester),
      createdAt: typeof resp.created_at === 'string' ? resp.created_at.slice(0, 10) : '',
    });
    responsesMap.set(reqId, list);
  }

  return {
    requests: reqRows.map((row) =>
      mapPropertyRequestRow(
        row as Record<string, unknown>,
        undefined,
        responsesMap,
        profMap.get(String(row.requester_id))
      )
    ),
  };
}

export async function adminUpdatePropertyRequestRpc(params: {
  requestId: string;
  status: import('../types/syntonia').PropertyRequestStatus;
  message?: string;
  forwardResponseId?: string;
}): Promise<void> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase client is not configured.');
  }
  const { error } = await supabase.rpc('admin_update_property_request', {
    p_request_id: params.requestId,
    p_status: params.status,
    p_message: params.message || null,
    p_forward_response_id: params.forwardResponseId || null,
  });
  if (error) {
    throw new Error(formatSupabasePropertyError(error));
  }
}
