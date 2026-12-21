import React, { useState, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import {
  Search,
  Mail,
  Phone,
  MapPin,
  Copy,
  Check,
  UserRound
} from 'lucide-react';
import { FACULTY_DIRECTORY, type FacultyMember } from '../../data/facultyDirectory';
import { matchStudentFaculty } from '../../utils/facultyMatcher';
import { fetchFacultyProfile, getCachedFacultyProfile } from '../../api/facultyProfile';
import type { FacultyProfileDetails } from '../../utils/facultyProfileParser';
import { FacultyAvatar, FacultyProfileModal } from '../modals/FacultyProfileModal';
import {
  InteractiveBentoCard,
  SpringPress,
  GlidingTabGroup,
  GlidingTabItem,
} from '../common/motion';

export const FACULTY_PAGE_SIZE = 30;

type FacultyFilter = 'all' | 'my-faculty' | 'advisors' | 'computing' | 'mathematics' | 'engineering' | 'sciences';

export const FacultyFinderBentoView: React.FC = () => {
  const { user, facultySearchQuery, setFacultySearchQuery } = useSession();
  const shouldReduceMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState(facultySearchQuery || '');
  const [activeFilter, setActiveFilter] = useState<FacultyFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(FACULTY_PAGE_SIZE);
  const [selectedFaculty, setSelectedFaculty] = useState<FacultyMember | null>(null);
  const [liveDetailsMap, setLiveDetailsMap] = useState<Record<string, FacultyProfileDetails>>({});
  const fetchedIdsRef = useRef<Set<string>>(new Set());

  React.useEffect(() => {
    if (facultySearchQuery) {
      setSearchQuery(facultySearchQuery);
      setActiveFilter('all');
      setVisibleCount(FACULTY_PAGE_SIZE);
    }
  }, [facultySearchQuery]);

  // Dynamic faculty directory matching currently logged-in student's real enrolled courses with zero false-positives
  const sortedFaculty = useMemo(() => {
    const mapped = matchStudentFaculty(FACULTY_DIRECTORY, user);
    return mapped.sort((a, b) => {
      if (a.isMyFaculty && !b.isMyFaculty) return -1;
      if (!a.isMyFaculty && b.isMyFaculty) return 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
  }, [user]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const handleFilterChange = (filter: FacultyFilter) => {
    setActiveFilter(filter);
    setVisibleCount(FACULTY_PAGE_SIZE);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    if (!query && facultySearchQuery) {
      setFacultySearchQuery(null);
    }
    setVisibleCount(FACULTY_PAGE_SIZE);
  };

  const filteredFaculty = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    if (!q && activeFilter === 'all') {
      return sortedFaculty;
    }

    return sortedFaculty.filter((f) => {
      // 1. Tag filter
      if (activeFilter === 'my-faculty' && !f.isMyFaculty) return false;
      if (activeFilter === 'advisors' && f.roleBadge !== 'Faculty Advisor' && f.roleBadge !== 'Academic Advisor') return false;
      if (activeFilter === 'computing') {
        const text = `${f.department} ${f.designation}`.toLowerCase();
        if (!text.includes('comput') && !text.includes('software') && !text.includes('information tech') && !text.includes('data science') && !text.includes('ai')) return false;
      }
      if (activeFilter === 'mathematics') {
        const text = `${f.department} ${f.designation}`.toLowerCase();
        if (!text.includes('mathemati')) return false;
      }
      if (activeFilter === 'engineering') {
        const text = `${f.department} ${f.designation}`.toLowerCase();
        if (!text.includes('engineer') && !text.includes('mechanical') && !text.includes('civil') && !text.includes('electrical') && !text.includes('electronics') && !text.includes('aerospace')) return false;
      }
      if (activeFilter === 'sciences') {
        const text = `${f.department} ${f.designation}`.toLowerCase();
        if (!text.includes('science') && !text.includes('physic') && !text.includes('chemist') && !text.includes('biotech') && !text.includes('pharm')) return false;
      }

      // 2. Query filter
      if (!q) return true;

      const nameMatch = f.name.toLowerCase().includes(q);
      const empIdMatch = f.empId ? f.empId.toLowerCase().includes(q) : false;
      const deptMatch = f.department ? f.department.toLowerCase().includes(q) : false;
      const cabinMatch = f.cabin ? f.cabin.toLowerCase().includes(q) : false;
      const emailMatch = f.email ? f.email.toLowerCase().includes(q) : false;
      const designationMatch = f.designation ? f.designation.toLowerCase().includes(q) : false;
      const specMatch = f.specialization ? f.specialization.toLowerCase().includes(q) : false;
      const coursesMatch = f.coursesTaught?.some(
        c => c.code.toLowerCase().includes(q) || c.title.toLowerCase().includes(q) || (c.slot && c.slot.toLowerCase().includes(q))
      );

      return nameMatch || empIdMatch || deptMatch || cabinMatch || emailMatch || designationMatch || specMatch || coursesMatch;
    });
  }, [searchQuery, activeFilter, sortedFaculty]);

  const stats = useMemo(() => {
    const total = sortedFaculty.length;
    const myCount = sortedFaculty.filter(f => f.isMyFaculty).length;
    const advisorCount = sortedFaculty.filter(f => f.roleBadge === 'Faculty Advisor' || f.roleBadge === 'Academic Advisor').length;
    const computingCount = sortedFaculty.filter(f => `${f.department} ${f.designation}`.toLowerCase().includes('comput')).length;
    const mathCount = sortedFaculty.filter(f => `${f.department} ${f.designation}`.toLowerCase().includes('mathemati')).length;
    return { total, myCount, advisorCount, computingCount, mathCount };
  }, [sortedFaculty]);

  const getRoleBadgeStyle = (_role?: string) => {
    return 'text-[#71717A] dark:text-[#A1A1AA]';
  };

  const visibleFaculty = useMemo(() => {
    return filteredFaculty.slice(0, visibleCount);
  }, [filteredFaculty, visibleCount]);

  // Lazily hydrate basic contact info (email & phone) for visible faculty cards
  // so every card matches the Faculty Advisor card layout (prioritizing my faculty).
  React.useEffect(() => {
    if (typeof window === 'undefined' || visibleFaculty.length === 0) return;

    const cachedUpdates: Record<string, FacultyProfileDetails> = {};
    const queue: FacultyMember[] = [];

    const ordered = [...visibleFaculty].sort((a, b) => {
      if (a.isMyFaculty && !b.isMyFaculty) return -1;
      if (!a.isMyFaculty && b.isMyFaculty) return 1;
      return 0;
    });

    for (const f of ordered) {
      if (!f.profileUrl) continue;
      if (f.email && f.phone) continue;

      const cached = getCachedFacultyProfile(f.profileUrl);
      if (cached) {
        if (!liveDetailsMap[f.id]) {
          cachedUpdates[f.id] = cached;
        }
        continue;
      }

      if (!fetchedIdsRef.current.has(f.id)) {
        queue.push(f);
      }
    }

    if (Object.keys(cachedUpdates).length > 0) {
      setLiveDetailsMap((prev) => ({ ...prev, ...cachedUpdates }));
    }

    if (queue.length === 0) return;

    const controller = new AbortController();
    let cursor = 0;
    const CONCURRENCY = 4;

    const worker = async () => {
      while (!controller.signal.aborted && cursor < queue.length) {
        const next = queue[cursor++];
        if (!next?.profileUrl) continue;
        fetchedIdsRef.current.add(next.id);
        try {
          const details = await fetchFacultyProfile(next.profileUrl, controller.signal);
          if (!controller.signal.aborted && details) {
            setLiveDetailsMap((prev) => ({ ...prev, [next.id]: details }));
          }
        } catch {
          // Ignore abort / transient network failures
        }
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker());
    void Promise.all(workers);

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleFaculty]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 w-full space-y-8">
      {/* Top Header & Search Controls (matches Notes & Past Papers layout) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
            faculty finder
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
            official faculty profiles, departments and designations directly from srmist
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="search by professor name, course, dept..."
            className="w-full pl-9 pr-12 py-2 text-xs rounded-2xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#52525B] focus:outline-none focus-visible:ring-2 focus-visible:ring-black/15 dark:focus-visible:ring-white/20 lowercase"
          />
          {searchQuery && (
            <button
              onClick={() => handleSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] cursor-pointer"
            >
              clear
            </button>
          )}
        </div>
      </div>

      {/* Filter Row: Department Tabs & Inline Summary Counts */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-black/[0.04] dark:border-white/[0.04]">
        <div className="overflow-x-auto max-w-full scrollbar-none">
          <GlidingTabGroup
            activeKey={activeFilter}
            role="tablist"
            ariaLabel="Faculty department filter"
            className="inline-flex items-center space-x-1 p-1 rounded-2xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.06] text-xs lowercase"
            pillClassName="rounded-xl bg-black/10 dark:bg-white/10"
          >
            <GlidingTabItem tabKey="all">
              <SpringPress
                onClick={() => handleFilterChange('all')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'all'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                all ({FACULTY_DIRECTORY.length})
              </SpringPress>
            </GlidingTabItem>
            <GlidingTabItem tabKey="my-faculty">
              <SpringPress
                onClick={() => handleFilterChange('my-faculty')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'my-faculty'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                my teachers & advisors ({stats.myCount})
              </SpringPress>
            </GlidingTabItem>
            <GlidingTabItem tabKey="computing">
              <SpringPress
                onClick={() => handleFilterChange('computing')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'computing'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                computing tech
              </SpringPress>
            </GlidingTabItem>
            <GlidingTabItem tabKey="mathematics">
              <SpringPress
                onClick={() => handleFilterChange('mathematics')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'mathematics'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                mathematics
              </SpringPress>
            </GlidingTabItem>
            <GlidingTabItem tabKey="engineering">
              <SpringPress
                onClick={() => handleFilterChange('engineering')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'engineering'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                engineering
              </SpringPress>
            </GlidingTabItem>
            <GlidingTabItem tabKey="sciences">
              <SpringPress
                onClick={() => handleFilterChange('sciences')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${activeFilter === 'sciences'
                  ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                  }`}
              >
                sciences & health
              </SpringPress>
            </GlidingTabItem>
          </GlidingTabGroup>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums shrink-0 px-1">
          <div className="flex items-baseline gap-1">
            <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">{stats.myCount}</span><span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase">my faculty</span>
          </div>
          <span className="text-[#71717A]/40 dark:text-[#A1A1AA]/30">•</span>
          <div className="flex items-baseline gap-1">
            <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">{stats.total.toLocaleString()}</span><span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase">total faculty</span>
          </div>
        </div>
      </div>

      {/* 3. Faculty Grid (direct per-card mount animation so Load More cards are always visible) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredFaculty.length === 0 ? (
          <div className="col-span-full bento-card p-12 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
            no faculty members found matching "{searchQuery}".
          </div>
        ) : (
          visibleFaculty.map((rawFaculty, idx) => {
            const live = liveDetailsMap[rawFaculty.id];
            const f: FacultyMember = live
              ? {
                  ...rawFaculty,
                  email: rawFaculty.email || live.email,
                  phone: rawFaculty.phone || live.phone,
                  department: rawFaculty.department || live.department || '',
                  specialization: rawFaculty.specialization || live.specialization,
                }
              : rawFaculty;

            return (
              <motion.div
                key={f.id}
                initial={shouldReduceMotion ? false : { opacity: 0.01, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="h-full"
              >
                <InteractiveBentoCard
                  className="p-5 sm:p-6 flex flex-col justify-between space-y-4 hover:border-black/20 dark:hover:border-white/20 transition-all group h-full"
                >
                  {/* Top Section: Avatar, Name, Role */}
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setSelectedFaculty(f)}
                      className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        {/* Avatar */}
                        <FacultyAvatar name={f.name} avatarUrl={f.avatarUrl} priority={idx < 6} />

                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h3 className="font-bold text-sm text-[#111111] dark:text-[#FAFAFA] lowercase truncate group-hover:underline underline-offset-2">
                              {f.name}
                            </h3>
                          </div>
                          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase truncate mt-0.5">
                            {f.designation}
                          </p>
                        </div>
                      </div>

                      {/* Role Label */}
                      {f.roleBadge && (
                        <span className={`text-[11px] font-medium shrink-0 lowercase ${getRoleBadgeStyle(f.roleBadge)}`}>
                          {f.roleBadge}
                        </span>
                      )}
                    </button>

                    {/* Department */}
                    {f.department && (
                      <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase truncate">
                        {f.department}
                      </div>
                    )}

                    {/* Specialization Area */}
                    {f.specialization && (
                      <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase line-clamp-2">
                        specialization: {f.specialization}
                      </div>
                    )}

                    {/* Cabin Location Pill (Only if present in data) */}
                    {f.cabin && (
                      <motion.div
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.99 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                        className="p-2.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04] flex items-center space-x-2 text-xs"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
                        <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
                          {f.cabin}
                        </span>
                        {f.building && (
                          <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase truncate">
                            ({f.building})
                          </span>
                        )}
                      </motion.div>
                    )}

                    {/* Courses Taught (plain typographic lines, zero pills) */}
                    {f.coursesTaught && f.coursesTaught.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">
                          courses taught:
                        </span>
                        <div className="space-y-0.5">
                          {f.coursesTaught.map((c) => (
                            <div
                              key={c.code}
                              title={c.title}
                              className="text-[11px] text-[#111111] dark:text-[#FAFAFA] lowercase truncate"
                            >
                              <span className="font-semibold">{c.code}</span>
                              {c.title && (
                                <span className="text-[#71717A] dark:text-[#A1A1AA]">
                                  {' '}· {c.title.toLowerCase()}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Contact Info: Visible Email and Phone if available */}
                    {(f.email || f.phone) && (
                      <div className="space-y-1.5 pt-1 text-xs">
                        {f.email && (
                          <div className="flex items-center space-x-2 text-[#71717A] dark:text-[#A1A1AA]">
                            <Mail className="w-3.5 h-3.5 shrink-0 text-[#111111] dark:text-[#FAFAFA]" />
                            <a
                              href={`mailto:${f.email}`}
                              title={`Send email to ${f.name}`}
                              className="text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2 truncate lowercase"
                            >
                              {f.email}
                            </a>
                          </div>
                        )}
                        {f.phone && (
                          <div className="flex items-center space-x-2 text-[#71717A] dark:text-[#A1A1AA]">
                            <Phone className="w-3.5 h-3.5 shrink-0 text-[#111111] dark:text-[#FAFAFA]" />
                            <a
                              href={`tel:${f.phone.replace(/\s+/g, '')}`}
                              title={`Call ${f.name}`}
                              className="text-[#111111] dark:text-[#FAFAFA] hover:underline underline-offset-2 truncate"
                            >
                              {f.phone}
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom Section: Contact & Quick Actions */}
                  <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-2 min-w-0">
                      {/* Mailto Action */}
                      {f.email && (
                        <motion.a
                          whileHover={{ scale: 1.08 }}
                          whileTap={{ scale: 0.92 }}
                          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                          href={`mailto:${f.email}`}
                          title={`Send email to ${f.email}`}
                          className="p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </motion.a>
                      )}

                      {/* Tel Action (if available) */}
                      {f.phone && (
                        <motion.a
                          whileHover={{ scale: 1.08 }}
                          whileTap={{ scale: 0.92 }}
                          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                          href={`tel:${f.phone.replace(/\s+/g, '')}`}
                          title={`Call ${f.phone}`}
                          className="p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </motion.a>
                      )}

                      {/* Copy Email Button (if available) */}
                      {f.email && (
                        <SpringPress
                          onClick={() => copyToClipboard(f.email!, f.id)}
                          scaleHover={1.04}
                          scaleTap={0.96}
                          title="Copy official email"
                          className="px-2 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] hover:bg-black/5 dark:hover:bg-white/5 text-[10px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center space-x-1 transition-colors cursor-pointer"
                        >
                          {copiedId === f.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span className="truncate max-w-[120px]">{f.email}</span>
                            </>
                          )}
                        </SpringPress>
                      )}

                      {/* In-app Profile Button */}
                      <SpringPress
                        onClick={() => setSelectedFaculty(f)}
                        scaleHover={1.04}
                        scaleTap={0.96}
                        title={`View profile for ${f.name}`}
                        className="p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors flex items-center space-x-1 cursor-pointer shrink-0"
                      >
                        <UserRound className="w-3.5 h-3.5" />
                        <span className="text-[10px] lowercase hidden sm:inline">profile</span>
                      </SpringPress>
                    </div>

                    {f.empId && (
                      <span className="text-[10px] text-[#71717A] dark:text-[#52525B] shrink-0">
                        id: {f.empId}
                      </span>
                    )}
                  </div>
                </InteractiveBentoCard>
              </motion.div>
            );
          })
        )}
      </div>

      {/* 4. Load More Button */}
      {visibleCount < filteredFaculty.length && (
        <div className="pt-4 pb-12 flex flex-col items-center justify-center space-y-2">
          <SpringPress
            onClick={() => setVisibleCount((prev) => prev + FACULTY_PAGE_SIZE)}
            scaleHover={1.02}
            scaleTap={0.98}
            className="px-6 py-2.5 rounded-2xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 text-xs font-medium text-[#111111] dark:text-[#FAFAFA] lowercase transition-colors cursor-pointer"
          >
            load more ({Math.min(FACULTY_PAGE_SIZE, filteredFaculty.length - visibleCount)} more)
          </SpringPress>
          <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
            showing {visibleFaculty.length} of {filteredFaculty.length.toLocaleString()} faculty members
          </span>
        </div>
      )}

      {/* 5. In-app Faculty Profile Modal */}
      <FacultyProfileModal
        faculty={selectedFaculty}
        isOpen={Boolean(selectedFaculty)}
        onClose={() => setSelectedFaculty(null)}
      />
    </div>
  );
};
