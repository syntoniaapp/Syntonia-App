export const SYNTONIA_PROPERTY_WHATSAPP = '09029056168';
export const SYNTONIA_ADVOCACY_WHATSAPP = '08079724472';

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

export function buildPropertyWhatsAppUrl(referenceId: string, title: string): string {
  const digits = `234${SYNTONIA_PROPERTY_WHATSAPP.slice(1)}`;
  const message = encodeURIComponent(
    `Hello Syntonía team, I am interested in renting "${title}" (Listing Ref: ${referenceId}). Please confirm availability and next steps.`
  );
  return `https://wa.me/${digits}?text=${message}`;
}

export function buildAdvocacyWhatsAppUrl(referenceId?: string): string {
  const digits = `234${SYNTONIA_ADVOCACY_WHATSAPP.slice(1)}`;
  const text = referenceId
    ? `Hello Syntonía Advocacy Team, I need assistance with my tenancy complaint (Ref: ${referenceId}).`
    : `Hello Syntonía Advocacy Team, I am experiencing a tenancy or property issue and would like support.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function calculateAgeFromDob(dobString: string): number | null {
  if (!dobString) return null;
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

export const NIGERIAN_STATES = [
  'Lagos',
  'FCT Abuja',
  'Ogun',
  'Oyo',
  'Rivers',
  'Enugu',
  'Kano',
  'Delta',
  'Anambra',
  'Edo',
  'Kaduna',
  'Kwara',
  'Osun',
  'Ondo',
  'Akwa Ibom',
  'Cross River',
];
