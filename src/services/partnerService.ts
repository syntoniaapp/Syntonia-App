import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { PartnerRole, PartnerVerificationStatus } from '../types/syntonia';
import {
  normalizeWhitespace,
  validateEmail,
  validateFullName,
  validatePhoneNumber,
  validateTextRule,
} from '../utils/validation';
import { isUserAccountStandingActive } from './authService';

export type PartnerApplicationReviewDecision = 'Under Verification' | 'Approved' | 'Rejected';

export type PartnerKycVerificationDecision =
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'resubmission_required';

export type PartnerKycVerificationStatus =
  | 'pending'
  | 'not_started'
  | PartnerKycVerificationDecision
  | (string & {});

export interface PartnerApplicationRecord {
  id: string;
  userId: string;
  partnerRole: PartnerRole;
  status: PartnerVerificationStatus;
  fullLegalName: string;
  contactEmail: string;
  contactPhone: string;
  businessOrAgencyName: string;
  yearsExperience: string;
  residentialAddress: string;
  state: string;
  areasOfOperation: string;
  propertiesManagedEstimate: string;
  idType: string;
  idNumberLast4: string;
  kycVerificationStatus: PartnerKycVerificationStatus;
  kycVerifiedAt: string | null;
  kycRejectedAt: string | null;
  kycRejectionReason: string | null;
  kycAdminNotes: string | null;
  directRelationshipExplanation: string;
  directAuthConfirmed: boolean;
  reviewedBy: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmitPartnerApplicationInput {
  fullName: string;
  email: string;
  phone: string;
  role: PartnerRole;
  businessName: string;
  yearsExperience: string;
  residentialAddress: string;
  state: string;
  areasOfOperation: string;
  propertiesManaged: string;
  idType: string;
  idNumberLast4: string;
  directRelationshipExplanation: string;
  directAuthAgreed: boolean;
}

export interface PartnerApplicationStatusResult {
  status: PartnerVerificationStatus;
  role: PartnerRole | null;
  rejectionReason: string | null;
  error?: string;
}

interface PartnerApplicationDbRow {
  id: string;
  user_id: string;
  partner_role: string;
  status: string;
  full_legal_name: string;
  contact_email: string;
  contact_phone: string;
  business_or_agency_name: string | null;
  years_experience: string | null;
  residential_address: string;
  state: string;
  areas_of_operation: string | null;
  properties_managed_estimate: string | null;
  id_type: string;
  id_number_last4: string;
  kyc_verification_status: string | null;
  kyc_verified_at: string | null;
  kyc_rejected_at: string | null;
  kyc_rejection_reason: string | null;
  kyc_admin_notes: string | null;
  direct_relationship_explanation: string;
  direct_auth_confirmed: boolean;
  reviewed_by: string | null;
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_PARTNER_ROLES: PartnerRole[] = ['Landlord', 'Direct Caretaker', 'Direct Agent'];
const VALID_PARTNER_STATUSES: PartnerVerificationStatus[] = [
  'Not Applied',
  'Pending Review',
  'Under Verification',
  'Approved',
  'Rejected',
];
const VALID_ADMIN_REVIEW_DECISIONS: PartnerApplicationReviewDecision[] = [
  'Under Verification',
  'Approved',
  'Rejected',
];
const VALID_PARTNER_KYC_DECISIONS: PartnerKycVerificationDecision[] = [
  'under_review',
  'verified',
  'rejected',
  'resubmission_required',
];

const PARTNER_APPLICATION_COLUMNS = [
  'id',
  'user_id',
  'partner_role',
  'status',
  'full_legal_name',
  'contact_email',
  'contact_phone',
  'business_or_agency_name',
  'years_experience',
  'residential_address',
  'state',
  'areas_of_operation',
  'properties_managed_estimate',
  'id_type',
  'id_number_last4',
  'kyc_verification_status',
  'kyc_verified_at',
  'kyc_rejected_at',
  'kyc_rejection_reason',
  'kyc_admin_notes',
  'direct_relationship_explanation',
  'direct_auth_confirmed',
  'reviewed_by',
  'rejection_reason',
  'reviewed_at',
  'created_at',
  'updated_at',
].join(', ');

function mapPartnerRole(raw: string): PartnerRole {
  return VALID_PARTNER_ROLES.includes(raw as PartnerRole)
    ? (raw as PartnerRole)
    : 'Landlord';
}

function mapPartnerStatus(raw: string | null | undefined): PartnerVerificationStatus {
  if (raw && VALID_PARTNER_STATUSES.includes(raw as PartnerVerificationStatus)) {
    return raw as PartnerVerificationStatus;
  }
  return 'Not Applied';
}

function mapPartnerKycStatus(raw: string | null | undefined): PartnerKycVerificationStatus {
  const cleaned = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return cleaned || 'pending';
}

function mapPartnerApplicationRow(row: PartnerApplicationDbRow): PartnerApplicationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    partnerRole: mapPartnerRole(row.partner_role),
    status: mapPartnerStatus(row.status),
    fullLegalName: row.full_legal_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    businessOrAgencyName: row.business_or_agency_name || '',
    yearsExperience: row.years_experience || '',
    residentialAddress: row.residential_address,
    state: row.state,
    areasOfOperation: row.areas_of_operation || '',
    propertiesManagedEstimate: row.properties_managed_estimate || '',
    idType: row.id_type,
    idNumberLast4: row.id_number_last4,
    kycVerificationStatus: mapPartnerKycStatus(row.kyc_verification_status),
    kycVerifiedAt: row.kyc_verified_at || null,
    kycRejectedAt: row.kyc_rejected_at || null,
    kycRejectionReason: row.kyc_rejection_reason || null,
    kycAdminNotes: row.kyc_admin_notes || null,
    directRelationshipExplanation: row.direct_relationship_explanation,
    directAuthConfirmed: Boolean(row.direct_auth_confirmed),
    reviewedBy: row.reviewed_by || null,
    rejectionReason: row.rejection_reason || null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveAuthenticatedUserId(): Promise<string> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new Error('Unable to verify your active session. Please log in again.');
  }

  const sessionUid = sessionData.session?.user?.id;
  if (sessionUid) {
    return sessionUid;
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user?.id) {
    throw new Error('Please log in to your Syntonía account before submitting a partner application.');
  }

  return userData.user.id;
}

function formatPartnerDbError(error: { code?: string; message?: string; details?: string; hint?: string }): string {
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();

  if (code === '42501' || msg.includes('row-level security') || msg.includes('permission denied')) {
    if (msg.includes('partner_applications')) {
      return 'Your account cannot submit a partner application right now. Ensure you are signed in, at least 18 years old (age verified), and in active standing.';
    }
    return 'Permission denied while saving your partner application. Please verify your account session and age verification status.';
  }

  if (code === '23505') {
    return 'A partner application already exists for your account.';
  }

  if (code === '23514') {
    if (msg.includes('partner_app_legal_name_words')) {
      return 'Enter your full legal name with at least first and last name.';
    }
    if (msg.includes('partner_app_address_length')) {
      return 'Residential address must be between 5 and 300 characters.';
    }
    if (msg.includes('partner_app_relationship_length')) {
      return 'Direct relationship explanation must be between 15 and 2,000 characters.';
    }
    if (msg.includes('id_number_last4')) {
      return 'Enter only the last 2 to 8 characters (typically the last 4 digits) of your ID number.';
    }
    if (msg.includes('direct_auth_confirmed')) {
      return 'You must confirm Syntonía’s Direct Representation Policy before submitting.';
    }
  }

  if (msg.includes('resubmitted from a rejected')) {
    return 'Only rejected applications can be updated and resubmitted.';
  }

  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Unable to reach Syntonía database. Check your connection and try again.';
  }

  return error.message || 'Unable to save your partner application. Please try again.';
}

function validateAndSanitizePartnerInput(input: SubmitPartnerApplicationInput): {
  full_legal_name: string;
  contact_email: string;
  contact_phone: string;
  partner_role: PartnerRole;
  business_or_agency_name: string;
  years_experience: string;
  residential_address: string;
  state: string;
  areas_of_operation: string;
  properties_managed_estimate: string;
  id_type: string;
  id_number_last4: string;
  direct_relationship_explanation: string;
  direct_auth_confirmed: true;
} {
  const fullNameCheck = validateFullName(input.fullName);
  if (!fullNameCheck.valid || !fullNameCheck.cleanedText) {
    throw new Error(fullNameCheck.error || 'Enter your full legal name (first and last name).');
  }

  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid || !emailCheck.cleanedText) {
    throw new Error(emailCheck.error || 'Enter a valid email address.');
  }

  const phoneCheck = validatePhoneNumber(input.phone, true);
  if (!phoneCheck.valid || !phoneCheck.cleanedText) {
    throw new Error(phoneCheck.error || 'Enter a valid phone number.');
  }

  if (!VALID_PARTNER_ROLES.includes(input.role)) {
    throw new Error('Select a valid partner role (Landlord, Direct Caretaker, or Direct Agent).');
  }

  const addressCheck = validateTextRule('addressDescription', input.residentialAddress);
  if (!addressCheck.valid || !addressCheck.cleanedText) {
    throw new Error(addressCheck.error || 'Enter a valid residential address.');
  }
  if (addressCheck.cleanedText.length < 5 || addressCheck.cleanedText.length > 300) {
    throw new Error('Residential address must be between 5 and 300 characters.');
  }

  const cleanState = normalizeWhitespace(input.state);
  if (!cleanState) {
    throw new Error('Select your state of operation.');
  }

  const cleanIdType = normalizeWhitespace(input.idType);
  if (!cleanIdType) {
    throw new Error('Select a government ID type.');
  }

  const cleanLast4 = input.idNumberLast4.trim().replace(/\s+/g, '');
  if (!cleanLast4 || cleanLast4.length < 2 || cleanLast4.length > 8) {
    throw new Error('Enter only the last 4 digits (2–8 characters) of your government ID number.');
  }
  if (!/^[a-zA-Z0-9-]+$/.test(cleanLast4)) {
    throw new Error('ID last 4 characters may contain only letters, digits, or hyphens.');
  }

  const relationshipCheck = validateTextRule(
    'partnerRelationshipExplanation',
    input.directRelationshipExplanation
  );
  if (!relationshipCheck.valid || !relationshipCheck.cleanedText) {
    throw new Error(
      relationshipCheck.error || 'Explain your direct relationship with the properties.'
    );
  }
  if (
    relationshipCheck.cleanedText.length < 15 ||
    relationshipCheck.cleanedText.length > 2000
  ) {
    throw new Error('Direct relationship explanation must be between 15 and 2,000 characters.');
  }

  if (input.directAuthAgreed !== true) {
    throw new Error('You must confirm Syntonía’s Direct Representation Policy to continue.');
  }

  return {
    full_legal_name: fullNameCheck.cleanedText,
    contact_email: emailCheck.cleanedText,
    contact_phone: phoneCheck.cleanedText,
    partner_role: input.role,
    business_or_agency_name: normalizeWhitespace(input.businessName || ''),
    years_experience: normalizeWhitespace(input.yearsExperience || ''),
    residential_address: addressCheck.cleanedText,
    state: cleanState,
    areas_of_operation: normalizeWhitespace(input.areasOfOperation || ''),
    properties_managed_estimate: normalizeWhitespace(input.propertiesManaged || ''),
    id_type: cleanIdType,
    id_number_last4: cleanLast4,
    direct_relationship_explanation: relationshipCheck.cleanedText,
    direct_auth_confirmed: true,
  };
}

export async function fetchMyPartnerApplication(): Promise<PartnerApplicationRecord | null> {
  if (!isSupabaseConfigured() || !supabase) {
    return null;
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) {
    return null;
  }

  const { data, error } = await supabase
    .from('partner_applications')
    .select(PARTNER_APPLICATION_COLUMNS)
    .eq('user_id', uid)
    .maybeSingle();

  if (error) {
    throw new Error(formatPartnerDbError(error));
  }

  if (!data) {
    return null;
  }

  return mapPartnerApplicationRow(data as unknown as PartnerApplicationDbRow);
}

export async function fetchMyPartnerApplicationStatus(): Promise<PartnerApplicationStatusResult> {
  if (!isSupabaseConfigured() || !supabase) {
    return {
      status: 'Not Applied',
      role: null,
      rejectionReason: null,
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) {
    return {
      status: 'Not Applied',
      role: null,
      rejectionReason: null,
    };
  }

  const { data, error } = await supabase
    .from('partner_applications')
    .select('status, partner_role, rejection_reason')
    .eq('user_id', uid)
    .maybeSingle();

  if (error) {
    return {
      status: 'Not Applied',
      role: null,
      rejectionReason: null,
      error: formatPartnerDbError(error),
    };
  }

  if (!data) {
    return {
      status: 'Not Applied',
      role: null,
      rejectionReason: null,
    };
  }

  return {
    status: mapPartnerStatus(data.status),
    role: data.partner_role ? mapPartnerRole(data.partner_role) : null,
    rejectionReason: data.rejection_reason || null,
  };
}

export async function submitPartnerApplication(
  input: SubmitPartnerApplicationInput
): Promise<PartnerApplicationRecord> {
  const uid = await resolveAuthenticatedUserId();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  const payload = validateAndSanitizePartnerInput(input);

  const { data: existing, error: existingErr } = await supabase
    .from('partner_applications')
    .select('id, status')
    .eq('user_id', uid)
    .maybeSingle();

  if (existingErr) {
    throw new Error(formatPartnerDbError(existingErr));
  }

  if (existing) {
    const currentStatus = mapPartnerStatus(existing.status);
    if (
      currentStatus === 'Pending Review' ||
      currentStatus === 'Under Verification' ||
      currentStatus === 'Approved'
    ) {
      throw new Error(
        currentStatus === 'Approved'
          ? 'Your partner account is already approved.'
          : 'You already have a partner application under review.'
      );
    }

    const { data: updated, error: updateErr } = await supabase
      .from('partner_applications')
      .update({
        ...payload,
        status: 'Pending Review',
      })
      .eq('user_id', uid)
      .select(PARTNER_APPLICATION_COLUMNS)
      .single();

    if (updateErr || !updated) {
      throw new Error(
        updateErr
          ? formatPartnerDbError(updateErr)
          : 'Unable to resubmit your partner application.'
      );
    }

    return mapPartnerApplicationRow(updated as unknown as PartnerApplicationDbRow);
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('partner_applications')
    .insert({
      user_id: uid,
      ...payload,
      status: 'Pending Review',
    })
    .select(PARTNER_APPLICATION_COLUMNS)
    .single();

  if (insertErr || !inserted) {
    if (insertErr) {
      console.error('[Syntonía Partner Diagnostic] partner_applications INSERT failed:', {
        code: insertErr.code ?? null,
        message: insertErr.message ?? null,
        details: insertErr.details ?? null,
        hint: insertErr.hint ?? null,
      });
    }
    throw new Error(
      insertErr
        ? formatPartnerDbError(insertErr)
        : 'Unable to submit your partner application.'
    );
  }

  return mapPartnerApplicationRow(inserted as unknown as PartnerApplicationDbRow);
}

async function verifyActiveAdminSession(): Promise<string> {
  const uid = await resolveAuthenticatedUserId();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('account_type, age_verified, account_status, suspended_until')
    .eq('id', uid)
    .maybeSingle();

  if (error) {
    throw new Error(formatPartnerDbError(error));
  }

  if (
    !profile ||
    profile.account_type !== 'admin' ||
    profile.age_verified !== true ||
    !isUserAccountStandingActive(
      profile.account_status as 'active' | 'suspended' | 'banned',
      profile.suspended_until
    )
  ) {
    throw new Error(
      'Forbidden: Active, age-verified Syntonía administrator privileges are required.'
    );
  }

  return uid;
}

export async function fetchAdminPartnerApplications(
  statusFilter?: 'All' | PartnerVerificationStatus
): Promise<PartnerApplicationRecord[]> {
  await verifyActiveAdminSession();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  let query = supabase
    .from('partner_applications')
    .select(PARTNER_APPLICATION_COLUMNS)
    .order('created_at', { ascending: false });

  if (statusFilter && statusFilter !== 'All') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(formatPartnerDbError(error));
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return (data as unknown as PartnerApplicationDbRow[]).map(mapPartnerApplicationRow);
}

export async function fetchAdminPartnerApplicationById(
  applicationId: string
): Promise<PartnerApplicationRecord | null> {
  await verifyActiveAdminSession();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  const cleanId = applicationId.trim();
  if (!cleanId) {
    throw new Error('Application ID is required.');
  }

  const { data, error } = await supabase
    .from('partner_applications')
    .select(PARTNER_APPLICATION_COLUMNS)
    .eq('id', cleanId)
    .maybeSingle();

  if (error) {
    throw new Error(formatPartnerDbError(error));
  }

  if (!data) {
    return null;
  }

  return mapPartnerApplicationRow(data as unknown as PartnerApplicationDbRow);
}

export async function adminReviewPartnerApplication(params: {
  applicationId: string;
  status: PartnerApplicationReviewDecision;
  rejectionReason?: string;
}): Promise<string> {
  await verifyActiveAdminSession();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  const cleanApplicationId = params.applicationId.trim();
  if (!cleanApplicationId) {
    throw new Error('Select a valid partner application to review.');
  }

  if (!VALID_ADMIN_REVIEW_DECISIONS.includes(params.status)) {
    throw new Error(`Invalid partner review status: ${params.status}`);
  }

  let cleanRejectionReason: string | null = null;
  if (params.status === 'Rejected') {
    const trimmedReason = normalizeWhitespace(params.rejectionReason || '');
    if (trimmedReason.length < 5) {
      throw new Error('Provide a rejection reason of at least 5 characters.');
    }
    cleanRejectionReason = trimmedReason;
  }

  const { data, error } = await supabase.rpc('admin_review_partner_application', {
    p_application_id: cleanApplicationId,
    p_status: params.status,
    p_rejection_reason: params.status === 'Rejected' ? cleanRejectionReason : null,
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('forbidden')) {
      throw new Error('Forbidden: Active administrator permissions are required.');
    }
    if (msg.includes('rejection reason is required')) {
      throw new Error('Provide a rejection reason of at least 5 characters.');
    }
    if (msg.includes('kyc') && msg.includes('verified')) {
      throw new Error(
        'Partner identity KYC must be verified before approving this partner application.'
      );
    }
    if (msg.includes('not found')) {
      throw new Error('This partner application could not be found.');
    }
    throw new Error(formatPartnerDbError(error));
  }

  return typeof data === 'string' && data ? data : cleanApplicationId;
}

export async function adminVerifyPartnerKyc(params: {
  applicationId: string;
  decision: PartnerKycVerificationDecision;
  reason?: string;
  adminNotes?: string;
}): Promise<string> {
  await verifyActiveAdminSession();
  if (!supabase) {
    throw new Error('Supabase client is unavailable.');
  }

  const cleanApplicationId = params.applicationId.trim();
  if (!cleanApplicationId) {
    throw new Error('Select a valid partner application for identity verification.');
  }

  if (!VALID_PARTNER_KYC_DECISIONS.includes(params.decision)) {
    throw new Error(`Invalid KYC verification decision: ${params.decision}`);
  }

  const requiresReason =
    params.decision === 'rejected' || params.decision === 'resubmission_required';
  const trimmedReason = normalizeWhitespace(params.reason || '');
  if (requiresReason && trimmedReason.length < 5) {
    throw new Error(
      params.decision === 'rejected'
        ? 'Provide a KYC rejection reason of at least 5 characters.'
        : 'Provide a resubmission explanation of at least 5 characters.'
    );
  }

  const trimmedNotes = normalizeWhitespace(params.adminNotes || '');
  const cleanReason = trimmedReason ? trimmedReason : null;
  const cleanAdminNotes = trimmedNotes ? trimmedNotes : null;

  const { data, error } = await supabase.rpc('admin_verify_partner_kyc', {
    p_application_id: cleanApplicationId,
    p_decision: params.decision,
    p_reason: requiresReason ? cleanReason : null,
    p_admin_notes: cleanAdminNotes,
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('forbidden')) {
      throw new Error('Forbidden: Active administrator permissions are required.');
    }
    if (msg.includes('reason') && (msg.includes('required') || msg.includes('character'))) {
      throw new Error('Provide an explanation of at least 5 characters.');
    }
    if (msg.includes('not found')) {
      throw new Error('This partner application could not be found.');
    }
    throw new Error(formatPartnerDbError(error));
  }

  return typeof data === 'string' && data ? data : cleanApplicationId;
}

