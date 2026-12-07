import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Clock,
  Droplets,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  MessageSquareMore,
  Shield,
  ShieldCheck,
  UserCheck,
  Video,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useSyntonia } from '../context/SyntoniaContext';
import { useMediaViewer } from '../context/MediaViewerContext';
import {
  AdvocacyAttachment,
  ComplaintCategory,
  ComplaintStatus,
} from '../types/syntonia';
import {
  buildAdvocacyWhatsAppUrl,
  SYNTONIA_ADVOCACY_WHATSAPP,
} from '../utils/format';
import {
  EASE_SMOOTH,
  FormFeedbackBanner,
  SPRING_TACTILE,
} from '../components/common/MotionPrimitives';
import { VALIDATION_CONFIG } from '../config/validationConfig';
import { validateTextRule } from '../utils/validation';
import { processAndUploadAdvocacyFile } from '../services/mediaService';
import { FieldError } from '../components/common/ValidationMessage';

const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Unresolved Maintenance',
  'Landlord / Caretaker Dispute',
  'Agent / Property Manager Issue',
  'Electricity Problems',
  'Water Supply Problems',
  'Security Concerns',
  'Unfair Treatment',
  'Property Condition Issues',
  'Unfulfilled Rental Agreement',
  'Other Tenancy Issue',
];

const STATUS_STYLE: Record<ComplaintStatus, string> = {
  Submitted: 'bg-slate-100 text-slate-800',
  'Under Review': 'bg-amber-50 text-amber-800',
  'In Progress': 'bg-[#EEF1FF] text-[#0509F9]',
  Resolved: 'bg-emerald-50 text-emerald-800',
};

export const AdvocacyPage: React.FC = () => {
  const { complaints, submitComplaint } = useSyntonia();
  const { openMediaViewer } = useMediaViewer();

  const [category, setCategory] = useState<ComplaintCategory>('Unresolved Maintenance');
  const [propertyRef, setPropertyRef] = useState('');
  const [dateOccurred, setDateOccurred] = useState('');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<AdvocacyAttachment[]>([]);
  const [acknowledgementRef, setAcknowledgementRef] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    propertyRef?: string;
    dateOccurred?: string;
    description?: string;
    attachments?: string;
  }>({});
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (key: keyof typeof fieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    clearFieldError('attachments');
    const maxCount = VALIDATION_CONFIG.media.advocacyEvidence.maxCount;
    const remainingSlots = Math.max(0, maxCount - attachments.length);
    if (remainingSlots <= 0) {
      setFieldErrors((prev) => ({
        ...prev,
        attachments: `You can attach up to ${maxCount} evidence files per report.`,
      }));
      e.target.value = '';
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setUploadingFiles(true);
    setUploadProgress(5);

    const added: AdvocacyAttachment[] = [];
    let firstError = '';
    if (files.length > remainingSlots) {
      firstError = `Only ${remainingSlots} more ${remainingSlots === 1 ? 'file' : 'files'} can be attached (maximum ${maxCount}).`;
    }

    for (let idx = 0; idx < toProcess.length; idx += 1) {
      const file = toProcess[idx];
      try {
        const result = await processAndUploadAdvocacyFile(file, (pct) => {
          const base = (idx / toProcess.length) * 100;
          const share = pct / toProcess.length;
          setUploadProgress(Math.min(100, Math.round(base + share)));
        });
        added.push({
          name: result.name,
          kind: result.kind,
          previewUrl: result.previewUrl,
          thumbnailUrl: result.thumbnailUrl,
          mimeType: result.mimeType,
          sizeBytes: result.sizeBytes,
        });
      } catch (err) {
        if (!firstError) {
          firstError = err instanceof Error ? err.message : `Could not upload ${file.name}.`;
        }
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
    }
    if (firstError) {
      setFieldErrors((prev) => ({ ...prev, attachments: firstError }));
    }

    setUploadingFiles(false);
    setUploadProgress(0);
    e.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
    clearFieldError('attachments');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setAcknowledgementRef(null);

    const nextErrors: typeof fieldErrors = {};
    const propCheck = validateTextRule('propertyReference', propertyRef);
    if (!propCheck.valid) {
      nextErrors.propertyRef = propCheck.error;
    }

    if (!dateOccurred) {
      nextErrors.dateOccurred = 'Select the date the problem occurred.';
    } else {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (dateOccurred > todayIso) {
        nextErrors.dateOccurred = 'Date occurred cannot be in the future.';
      }
    }

    const descCheck = validateTextRule('complaintDescription', description);
    if (!descCheck.valid) {
      nextErrors.description = descCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/advocacy/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category,
          propertyReference: propCheck.cleanedText || propertyRef.trim(),
          description: descCheck.cleanedText || description.trim(),
          dateOccurred,
          attachments,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data?.error || 'Could not submit your complaint. Check your details and try again.');
        return;
      }

      const created = submitComplaint({
        category,
        propertyReference: propCheck.cleanedText || propertyRef.trim(),
        description: descCheck.cleanedText || description.trim(),
        dateOccurred,
        attachments,
      });
      setAcknowledgementRef(data?.complaint?.referenceId || created.referenceId);
      setPropertyRef('');
      setDateOccurred('');
      setDescription('');
      setAttachments([]);
    } catch {
      setFormError('Network error while logging your report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Advocacy Hero + Issue Checklist + Direct WhatsApp Card */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#EEF1FF] text-[#0509F9] flex items-center justify-center mx-auto">
              <Shield className="w-8 h-8" />
            </div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#0B1238] leading-snug text-balance">
              Having Issues With Your Landlord or Property? We’re Here to Help.
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Report maintenance & repair problems, landlord or caretaker disputes, agent issues, or rental agreement breaches directly to Syntonía Advocacy.
            </p>
          </div>

          {/* Core Issue Quick Selectors */}
          <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-sm">
            {[
              { icon: Wrench, label: 'Maintenance & Repair Issues', cat: 'Unresolved Maintenance' as ComplaintCategory },
              { icon: UserCheck, label: 'Landlord, Caretaker or Agent Disputes', cat: 'Landlord / Caretaker Dispute' as ComplaintCategory },
              { icon: Zap, label: 'Electricity Problems', cat: 'Electricity Problems' as ComplaintCategory },
              { icon: Droplets, label: 'Water Supply', cat: 'Water Supply Problems' as ComplaintCategory },
              { icon: ShieldCheck, label: 'Security & Property Condition', cat: 'Security Concerns' as ComplaintCategory },
              { icon: MessageSquareMore, label: 'Rental Agreement & Other Issues', cat: 'Unfulfilled Rental Agreement' as ComplaintCategory },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setCategory(item.cat);
                    document.getElementById('complaint-form')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`w-full py-3 px-2 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    category === item.cat ? 'bg-[#EEF1FF]/50 text-[#0509F9]' : 'hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 text-[#0509F9] shrink-0" />
                  <span className="font-medium text-slate-800">{item.label}</span>
                </button>
              );
            })}
          </div>

          <a
            href="#complaint-form"
            className="w-full h-11 rounded-full bg-[#0509F9] text-white text-sm font-semibold flex items-center justify-center hover:bg-[#0407d4] transition-colors"
          >
            Report an Issue
          </a>

          {/* WhatsApp Advocacy Support Card */}
          <a
            href={buildAdvocacyWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-3 p-4 rounded-2xl bg-[#F2F4F8] border border-slate-200 hover:border-[#0509F9] transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">Chat With Our Advocacy Team</p>
              <p className="font-mono font-bold text-base text-[#0B1238] tabular-nums">
                {SYNTONIA_ADVOCACY_WHATSAPP}
              </p>
            </div>
          </a>
        </section>

        {/* Right: Report an Issue Form + Submitted Complaints Tracker */}
        <div className="lg:col-span-7 space-y-6">
          <section
            id="complaint-form"
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display font-bold text-lg text-[#0B1238]">
                Report an Issue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Attach supporting photographs or videos. Every submission generates a trackable reference for our advocacy team.
              </p>
            </div>

            <FormFeedbackBanner type="error" message={formError} />
            <FormFeedbackBanner
              type="success"
              message={
                acknowledgementRef
                  ? `Issue Logged & Acknowledged · Ref: ${acknowledgementRef}. Estimated initial human response: 24–48 business hours. You may also message ${SYNTONIA_ADVOCACY_WHATSAPP} on WhatsApp quoting ${acknowledgementRef}.`
                  : null
              }
            />

            <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Complaint Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0509F9]"
                >
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Property Address or Listing Ref *
                  </label>
                  <input
                    type="text"
                    value={propertyRef}
                    onChange={(e) => {
                      setPropertyRef(e.target.value);
                      clearFieldError('propertyRef');
                    }}
                    placeholder="e.g. SYN-LAG-1042 or Yaba Flat"
                    className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                      fieldErrors.propertyRef ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={fieldErrors.propertyRef} />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Date Problem Occurred *
                  </label>
                  <input
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={dateOccurred}
                    onChange={(e) => {
                      setDateOccurred(e.target.value);
                      clearFieldError('dateOccurred');
                    }}
                    className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                      fieldErrors.dateOccurred ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                  <FieldError message={fieldErrors.dateOccurred} />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description of the Problem *
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clearFieldError('description');
                  }}
                  placeholder="Describe the repair, landlord, caretaker, or agent issue and any steps already taken..."
                  className={`w-full p-3 rounded-xl border text-sm focus:outline-none focus:border-[#0509F9] ${
                    fieldErrors.description ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                <FieldError message={fieldErrors.description} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Upload Photographs or Videos
                </label>
                <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border border-dashed border-slate-300 bg-[#F6F7FB] hover:border-[#0509F9] transition-colors cursor-pointer text-center">
                  <div className="flex items-center gap-2 text-[#0509F9] font-semibold">
                    <ImageIcon className="w-4 h-4" />
                    <Video className="w-4 h-4" />
                    <span>Select Photos, Videos, or Documents</span>
                  </div>
                  <input
                    type="file"
                    multiple
                    disabled={uploadingFiles}
                    accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf,image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>

                {uploadingFiles && (
                  <div className="mt-2.5 rounded-xl border border-[#E6EAF2] bg-[#F8FAFD] px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12px] font-semibold text-[#0B1238]">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0509F9]" />
                        Uploading evidence...
                      </span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E3E8F5]">
                      <div
                        className="h-full rounded-full bg-[#0509F9] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <FieldError message={fieldErrors.attachments} />

                {attachments.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {attachments.map((att, idx) => (
                      <div
                        key={`${att.name}-${idx}`}
                        className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
                      >
                        <button
                          type="button"
                          onClick={() => removeAttachment(idx)}
                          aria-label={`Remove ${att.name}`}
                          className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        {att.kind === 'image' && att.previewUrl && (
                          <img
                            src={att.previewUrl}
                            alt={att.name}
                            className="w-full h-24 object-cover"
                          />
                        )}
                        {att.kind === 'video' && att.previewUrl && (
                          <video
                            src={att.previewUrl}
                            poster={att.thumbnailUrl}
                            controls
                            playsInline
                            className="w-full h-24 bg-black object-cover"
                          />
                        )}
                        {att.kind === 'document' && (
                          <div className="h-24 flex flex-col items-center justify-center p-2 text-slate-600">
                            <FileText className="w-6 h-6 text-[#0509F9]" />
                          </div>
                        )}
                        <p className="px-2 py-1 text-[11px] text-slate-600 truncate border-t border-slate-200">
                          {att.name}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Syntonía advocates for tenants based on agreed rental terms, the nature of the complaint, and cooperation of the property representative; outcomes cannot be automatically guaranteed.
                </span>
              </div>

              <motion.button
                type="submit"
                disabled={submitting || uploadingFiles}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TACTILE}
                className="w-full h-11 rounded-full bg-[#0509F9] text-white text-sm font-semibold hover:bg-[#0407d4] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Report an Issue'}
              </motion.button>
            </form>
          </section>

          {/* Submitted Complaints Tracker */}
          <section className="space-y-3.5">
            <h2 className="font-display font-bold text-lg text-[#0B1238]">
              Submitted Complaints Tracker ({complaints.length})
            </h2>

            {complaints.map((cmp, cmpIdx) => (
              <motion.article
                key={cmp.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(cmpIdx * 0.03, 0.14),
                  ease: EASE_SMOOTH,
                }}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#0509F9]">
                      {cmp.referenceId}
                    </span>
                    <h3 className="font-display font-bold text-sm text-slate-900 mt-0.5">
                      {cmp.category}
                    </h3>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      STATUS_STYLE[cmp.status]
                    }`}
                  >
                    {cmp.status}
                  </span>
                </div>

                <p className="text-xs text-slate-500">
                  Property: <strong className="text-slate-800">{cmp.propertyReference}</strong> · Occurred {cmp.dateOccurred}
                </p>

                <p className="text-xs text-slate-700 leading-relaxed">{cmp.description}</p>

                {cmp.attachments && cmp.attachments.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {cmp.attachments.map((att, idx) => (
                      <div key={idx} className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                        {att.kind === 'image' && att.previewUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              openMediaViewer([
                                {
                                  type: 'image',
                                  url: att.previewUrl,
                                  title: cmp.referenceId,
                                  caption: att.name,
                                },
                              ])
                            }
                            className="block w-full cursor-zoom-in"
                          >
                            <img src={att.previewUrl} alt={att.name} className="w-full h-20 object-cover" />
                          </button>
                        )}
                        {att.kind === 'video' && att.previewUrl && (
                          <video src={att.previewUrl} controls className="w-full h-20 bg-black" />
                        )}
                        <p className="px-2 py-1 text-[10px] text-slate-600 truncate">{att.name}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-[#F6F7FB] border border-slate-200 text-xs space-y-1">
                  <p className="font-medium text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#0509F9]" />
                    <span>Assigned: {cmp.assignedOfficer}</span>
                  </p>
                  <p className="text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{cmp.estimatedResponse}</span>
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1">
                  {cmp.actionsLog.map((log, i) => (
                    <p key={i} className="text-xs text-slate-600">
                      <span className="font-mono text-[11px] text-slate-400 mr-2">{log.date}</span>
                      <span>{log.note}</span>
                    </p>
                  ))}
                </div>
              </motion.article>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
};
