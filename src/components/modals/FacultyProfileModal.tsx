import React, { useEffect, useState, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  Mail,
  Phone,
  MapPin,
  Copy,
  Check,
  ExternalLink,
  Building2,
  BookOpen,
  IdCard,
  Sparkles,
} from 'lucide-react';
import type { FacultyMember } from '../../data/facultyDirectory';

export function getFacultyInitials(name: string): string {
  return (
    name
      .replace(/Dr\.|Prof\.|Mr\.|Ms\.|Mrs\./gi, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'FA'
  );
}

interface FacultyAvatarProps {
  name: string;
  avatarUrl?: string;
  sizeClass?: string;
  textClass?: string;
}

export const FacultyAvatar: React.FC<FacultyAvatarProps> = ({
  name,
  avatarUrl,
  sizeClass = 'w-10 h-10 rounded-2xl',
  textClass = 'text-xs',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-cover border border-black/[0.06] dark:border-white/[0.06] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center font-bold ${textClass} text-[#111111] dark:text-[#FAFAFA] shrink-0`}
    >
      {getFacultyInitials(name)}
    </div>
  );
};

interface FacultyProfileModalProps {
  faculty: FacultyMember | null;
  isOpen: boolean;
  onClose: () => void;
}

export const FacultyProfileModal: React.FC<FacultyProfileModalProps> = ({
  faculty,
  isOpen,
  onClose,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const titleId = useId();
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCopiedField(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCopy = (value: string, field: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 1800);
  };

  const hasContactOrLocation = Boolean(
    faculty?.email || faculty?.phone || faculty?.cabin
  );

  const modalContent = (
    <AnimatePresence>
      {isOpen && faculty && (
        <div className="fixed inset-0 z-[99995] flex items-end sm:items-center justify-center p-3 sm:p-6 overscroll-contain">
          {/* Backdrop */}
          <motion.div
            key="faculty-profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 dark:bg-black/72 sm:backdrop-blur-sm z-[99995] overscroll-contain"
          />

          {/* In-app Profile Dialog */}
          <motion.div
            key="faculty-profile-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 14 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 10 }
            }
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-lg max-h-[85vh] bento-card border border-black/10 dark:border-white/10 shadow-2xl rounded-3xl z-[99996] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-black/[0.06] dark:border-white/[0.06] flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3.5 min-w-0">
                <FacultyAvatar
                  name={faculty.name}
                  avatarUrl={faculty.avatarUrl}
                  sizeClass="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl"
                  textClass="text-base sm:text-lg"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id={titleId}
                      className="text-base sm:text-lg font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase leading-snug"
                    >
                      {faculty.name}
                    </h2>
                    {faculty.roleBadge && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA] lowercase">
                        {faculty.roleBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
                    {faculty.designation}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="close faculty profile"
                className="p-1.5 rounded-xl text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
              {/* Basic Academic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {faculty.department && (
                  <div className="p-3.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] space-y-1 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>department</span>
                    </div>
                    <div className="text-xs font-medium text-[#111111] dark:text-[#FAFAFA] lowercase">
                      {faculty.department}
                    </div>
                  </div>
                )}

                {faculty.empId && (
                  <div className="p-3.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] flex items-center justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                        <IdCard className="w-3.5 h-3.5 shrink-0" />
                        <span>employee id</span>
                      </div>
                      <div className="text-xs font-bold tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                        {faculty.empId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(faculty.empId!, 'empId')}
                      aria-label="copy employee id"
                      className="p-1.5 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer shrink-0"
                    >
                      {copiedField === 'empId' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {faculty.cabin && (
                  <div className="p-3.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>cabin location</span>
                    </div>
                    <div className="text-xs font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                      {faculty.cabin}
                      {faculty.building && (
                        <span className="font-normal text-[#71717A] dark:text-[#A1A1AA]">
                          {' '}• {faculty.building}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {faculty.specialization && (
                  <div className="p-3.5 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] space-y-1 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>specialization</span>
                    </div>
                    <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase leading-relaxed">
                      {faculty.specialization}
                    </div>
                  </div>
                )}
              </div>

              {/* Contact Information */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                  contact information
                </h3>

                {faculty.email || faculty.phone ? (
                  <div className="space-y-2">
                    {faculty.email && (
                      <div className="p-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] flex items-center justify-between gap-2">
                        <a
                          href={`mailto:${faculty.email}`}
                          className="flex items-center gap-2.5 min-w-0 text-xs text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2 lowercase"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                          <span className="truncate">{faculty.email}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(faculty.email!, 'email')}
                          aria-label="copy email"
                          className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[10px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedField === 'email' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {faculty.phone && (
                      <div className="p-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] flex items-center justify-between gap-2">
                        <a
                          href={`tel:${faculty.phone.replace(/\s+/g, '')}`}
                          className="flex items-center gap-2.5 min-w-0 text-xs tabular-nums text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                          <span className="truncate">{faculty.phone}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(faculty.phone!, 'phone')}
                          aria-label="copy phone number"
                          className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[10px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedField === 'phone' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04]">
                    {hasContactOrLocation
                      ? 'email and phone are not listed in the directory snapshot.'
                      : 'contact details and cabin are not listed in the directory snapshot.'}
                  </p>
                )}
              </div>

              {/* Courses Taught */}
              {faculty.coursesTaught && faculty.coursesTaught.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>your courses with this faculty</span>
                  </div>
                  <div className="space-y-1.5">
                    {faculty.coursesTaught.map((c) => (
                      <div
                        key={c.code}
                        className="p-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">
                            {c.code}
                          </span>
                          {c.title && (
                            <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">
                              {' '}• {c.title.toLowerCase()}
                            </span>
                          )}
                        </div>
                        {c.slot && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-black/5 dark:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                            slot {c.slot}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
              {faculty.profileUrl ? (
                <a
                  href={faculty.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors lowercase"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>open on srmist</span>
                </a>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#111111] dark:bg-[#FAFAFA] text-[#FAFAFA] dark:text-[#111111] text-xs font-semibold lowercase hover:opacity-90 transition-opacity cursor-pointer"
              >
                close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
