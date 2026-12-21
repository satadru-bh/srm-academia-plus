import React, { useEffect, useState, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import type { FacultyMember } from '../../data/facultyDirectory';
import { fetchFacultyProfile, getCachedFacultyProfile } from '../../api/facultyProfile';
import type { FacultyProfileDetails } from '../../utils/facultyProfileParser';

/**
 * Maps an SRMIST WordPress upload URL to its native 150x150 thumbnail
 * (~91% smaller than full-resolution portraits, crisp at 40-64px avatar sizes).
 */
export function getFacultyThumbnailUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  if (!/^https:\/\/(?:www\.)?srmist\.edu\.in\/wp-content\/uploads\//i.test(avatarUrl)) {
    return avatarUrl;
  }
  if (/-\d+x\d+\.(?:jpe?g|png|webp)$/i.test(avatarUrl)) {
    return avatarUrl;
  }
  return avatarUrl.replace(/(\.(?:jpe?g|png|webp))$/i, '-150x150$1');
}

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
  imgClass?: string;
  priority?: boolean;
  fullRes?: boolean;
}

export const FacultyAvatar: React.FC<FacultyAvatarProps> = ({
  name,
  avatarUrl,
  sizeClass = 'w-10 h-10 rounded-2xl',
  textClass = 'text-xs',
  imgClass = 'object-cover',
  priority = false,
  fullRes = false,
}) => {
  const thumbnailUrl = fullRes ? avatarUrl ?? null : getFacultyThumbnailUrl(avatarUrl);
  // 0 = preferred URL (thumbnail or full-res), 1 = original fallback, 2 = failed (initials only)
  const [stage, setStage] = useState<0 | 1 | 2>(thumbnailUrl ? 0 : 2);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setStage(thumbnailUrl ? 0 : 2);
    setLoaded(false);
  }, [thumbnailUrl]);

  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [stage, thumbnailUrl]);

  const activeSrc = stage === 0 ? thumbnailUrl : stage === 1 ? avatarUrl : null;

  return (
    <div
      className={`relative ${sizeClass} bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center font-bold ${textClass} text-[#111111] dark:text-[#FAFAFA] shrink-0 overflow-hidden`}
    >
      <span aria-hidden={Boolean(activeSrc && loaded)}>{getFacultyInitials(name)}</span>
      {activeSrc && (
        <img
          ref={imgRef}
          src={activeSrc}
          alt={name}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          {...({ fetchpriority: priority ? 'high' : 'auto' } as any)}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            setStage((prev) => {
              if (prev === 0 && avatarUrl && avatarUrl !== thumbnailUrl) return 1;
              return 2;
            });
          }}
          className={`absolute inset-0 w-full h-full ${imgClass} transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

interface FacultyProfileModalProps {
  faculty: FacultyMember | null;
  isOpen: boolean;
  onClose: () => void;
  onDetailsLoaded?: (facultyId: string, details: FacultyProfileDetails) => void;
}

export const FacultyProfileModal: React.FC<FacultyProfileModalProps> = ({
  faculty,
  isOpen,
  onClose,
  onDetailsLoaded,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const titleId = useId();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [liveDetails, setLiveDetails] = useState<FacultyProfileDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const onDetailsLoadedRef = useRef(onDetailsLoaded);
  onDetailsLoadedRef.current = onDetailsLoaded;

  useEffect(() => {
    if (!isOpen || !faculty) return;
    setCopiedField(null);

    const cached = getCachedFacultyProfile(faculty.profileUrl);
    if (cached) {
      setLiveDetails(cached);
      setIsLoadingDetails(false);
      onDetailsLoadedRef.current?.(faculty.id, cached);
    } else if (faculty.profileUrl) {
      setLiveDetails(null);
      setIsLoadingDetails(true);
    } else {
      setLiveDetails(null);
      setIsLoadingDetails(false);
    }

    const controller = new AbortController();
    if (!cached && faculty.profileUrl) {
      fetchFacultyProfile(faculty.profileUrl, controller.signal)
        .then((details) => {
          if (!controller.signal.aborted) {
            setLiveDetails(details);
            setIsLoadingDetails(false);
            if (details) {
              onDetailsLoadedRef.current?.(faculty.id, details);
            }
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setIsLoadingDetails(false);
          }
        });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      controller.abort();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, faculty, onClose]);

  const email = faculty?.email || liveDetails?.email;
  const phone = faculty?.phone || liveDetails?.phone;
  const department = faculty?.department || liveDetails?.department;
  const campus = liveDetails?.campus;
  const experience = liveDetails?.experience;
  const specialization = faculty?.specialization || liveDetails?.specialization;
  const researchInterest = liveDetails?.researchInterest;
  const hasEnrolledCourses = Boolean(faculty?.coursesTaught && faculty.coursesTaught.length > 0);
  const profileCourses = !hasEnrolledCourses && liveDetails?.courses?.length ? liveDetails.courses : [];

  const handleCopy = (value: string, field: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 1800);
  };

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
            className="relative w-full max-w-md max-h-[88vh] bento-card border border-black/10 dark:border-white/10 shadow-2xl rounded-3xl z-[99996] flex flex-col overflow-hidden"
          >
            {/* Floating Close Button over Hero Portrait */}
            <button
              type="button"
              onClick={onClose}
              aria-label="close faculty profile"
              className="absolute top-3.5 right-3.5 z-20 p-1.5 rounded-lg bg-black/35 text-white hover:bg-black/55 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Scrollable Portrait + Info */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {/* Square Hero Portrait fading seamlessly into card surface */}
              <div className="relative w-full aspect-square overflow-hidden">
                <FacultyAvatar
                  name={faculty.name}
                  avatarUrl={faculty.avatarUrl}
                  sizeClass="w-full h-full border-0"
                  textClass="text-4xl"
                  imgClass="object-cover object-top"
                  priority
                  fullRes
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%]"
                  style={{
                    background:
                      'linear-gradient(to top, var(--color-bento-card) 0%, color-mix(in srgb, var(--color-bento-card) 85%, transparent) 24%, color-mix(in srgb, var(--color-bento-card) 38%, transparent) 55%, transparent 100%)',
                  }}
                />
              </div>

              {/* Identity below portrait (tucked cleanly into the bottom fade) */}
              <div className="relative z-10 -mt-12 px-6 pt-2 pb-4 border-b border-black/[0.06] dark:border-white/[0.06] space-y-0.5">
                <h2
                  id={titleId}
                  className="text-xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase leading-snug"
                >
                  {faculty.name}
                </h2>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase leading-relaxed">
                  {faculty.designation}
                </p>
                {faculty.roleBadge && (
                  <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    {faculty.roleBadge}
                  </p>
                )}
              </div>

              {/* Pure typographic rows, no pills or decorative icons */}
              <div className="px-6 py-2 divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {(department || campus) && (
                <div className="py-3 space-y-0.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    department
                  </div>
                  <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase">
                    {[department, campus].filter(Boolean).join(' · ')}
                  </div>
                </div>
              )}

              {faculty.empId && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      employee id
                    </div>
                    <div className="text-xs font-medium tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                      {faculty.empId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(faculty.empId!, 'empId')}
                    className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer shrink-0 lowercase"
                  >
                    {copiedField === 'empId' ? 'copied' : 'copy'}
                  </button>
                </div>
              )}

              {faculty.cabin && (
                <div className="py-3 space-y-0.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    cabin
                  </div>
                  <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase">
                    {faculty.cabin}
                    {faculty.building ? ` · ${faculty.building}` : ''}
                  </div>
                </div>
              )}

              {experience && (
                <div className="py-3 space-y-0.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    experience
                  </div>
                  <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase">
                    {experience}
                  </div>
                </div>
              )}

              {specialization && (
                <div className="py-3 space-y-0.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    specialization
                  </div>
                  <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase leading-relaxed">
                    {specialization}
                  </div>
                </div>
              )}

              {researchInterest && researchInterest.toLowerCase() !== specialization?.toLowerCase() && (
                <div className="py-3 space-y-0.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    research interest
                  </div>
                  <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase leading-relaxed">
                    {researchInterest}
                  </div>
                </div>
              )}

              <div className="py-3 space-y-1.5">
                <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                  contact
                </div>
                {email || phone ? (
                  <div className="space-y-1.5">
                    {email && (
                      <div className="flex items-center justify-between gap-4">
                        <a
                          href={`mailto:${email}`}
                          className="text-xs text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2 lowercase truncate"
                        >
                          {email}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(email, 'email')}
                          className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer shrink-0 lowercase"
                        >
                          {copiedField === 'email' ? 'copied' : 'copy'}
                        </button>
                      </div>
                    )}
                    {phone && (
                      <div className="flex items-center justify-between gap-4">
                        <a
                          href={`tel:${phone.replace(/\s+/g, '')}`}
                          className="text-xs tabular-nums text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2 truncate"
                        >
                          {phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(phone, 'phone')}
                          className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer shrink-0 lowercase"
                        >
                          {copiedField === 'phone' ? 'copied' : 'copy'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    {isLoadingDetails ? 'fetching details...' : 'not listed'}
                  </div>
                )}
              </div>

              {(hasEnrolledCourses || profileCourses.length > 0) && (
                <div className="py-3 space-y-1.5">
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    courses
                  </div>
                  {hasEnrolledCourses ? (
                    <div className="space-y-1">
                      {faculty.coursesTaught!.map((c) => (
                        <div
                          key={c.code}
                          className="flex items-baseline justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#111111] dark:text-[#FAFAFA]">
                              {c.code}
                            </span>
                            {c.title && (
                              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">
                                {' '}· {c.title.toLowerCase()}
                              </span>
                            )}
                          </div>
                          {c.slot && (
                            <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase shrink-0">
                              slot {c.slot.toLowerCase()}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[#111111] dark:text-[#FAFAFA] lowercase leading-relaxed">
                      {profileCourses.join(' · ')}
                    </div>
                  )}
                </div>
              )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-4 shrink-0">
              {faculty.profileUrl ? (
                <a
                  href={faculty.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:underline underline-offset-2 transition-colors lowercase"
                >
                  open on srmist
                </a>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] hover:opacity-70 transition-opacity cursor-pointer lowercase"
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
