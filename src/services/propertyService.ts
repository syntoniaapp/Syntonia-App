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
