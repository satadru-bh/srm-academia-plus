import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import { 
  searchNotes, 
  getAllSubjects,
  findNotesForCourse,
  formatResourceTitle,
  getExternalResourceUrl,
  getExternalResourceLabel,
  getCourseCodeForSubject,
  fetchLivePapersForCourse,
  SubjectCatalogue, 
  NoteResource,
  ResourceKind
} from '../../api/notes';
import { formatCourseTitle, isFirstYearStudent } from '../../api/grades';
import { 
  Search, 
  ChevronRight,
  FileText,
  ExternalLink,
  X,
  Bookmark,
  CheckCircle2
} from 'lucide-react';
import {
  NotesProgressState,
  getNotesProgressKey,
  getResourceProgressId,
  loadNotesProgress,
  saveNotesProgress,
  toggleProgressItem,
} from '../../utils/notesProgress';
import { PdfViewerModal } from '../modals/PdfViewerModal';
import {
  InteractiveBentoCard,
  StaggerContainer,
  StaggerItem,
  SpringPress,
  GlidingTabGroup,
  GlidingTabItem,
} from '../common/motion';

const PAGE_SIZE = 48;

export const NotesBentoView: React.FC = () => {
  const { user, inspectedNotesSubjectId, setInspectedNotesSubjectId } = useSession();
  const shouldReduceMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSemester, setSelectedSemester] = useState<number | 'all' | 'electives'>('all');
  const [selectedRegulation, setSelectedRegulation] = useState<'all' | '2026' | 'legacy'>(() =>
    isFirstYearStudent(user?.profile) ? '2026' : 'all'
  );
  const lastStudentKeyRef = useRef<string>(
    `${user?.profile?.regNo || ''}|${user?.profile?.semester || ''}`
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'notes' | 'papers' | 'syllabus' | 'strategies'>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Default to 2026 regulation materials when a first-year student (RA26 / sem 1-2) signs in
  useEffect(() => {
    const key = `${user?.profile?.regNo || ''}|${user?.profile?.semester || ''}`;
    if (key !== lastStudentKeyRef.current) {
      lastStudentKeyRef.current = key;
      if (isFirstYearStudent(user?.profile)) {
        setSelectedRegulation('2026');
        setSelectedSemester('all');
      } else {
        setSelectedRegulation('all');
      }
    }
  }, [user?.profile?.regNo, user?.profile?.semester]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedSemester, selectedRegulation, selectedCategory]);

  // Currently inspected subject in the File Explorer modal
  const [inspectedSubject, setInspectedSubject] = useState<SubjectCatalogue | null>(null);
  const [inspectedSubFilter, setInspectedSubFilter] = useState<'all' | 'notes' | 'papers' | 'syllabus' | 'strategies' | 'saved'>('all');
  const [inspectedSearch, setInspectedSearch] = useState('');
  const [livePapers, setLivePapers] = useState<NoteResource[]>([]);
  const [isLoadingLivePapers, setIsLoadingLivePapers] = useState(false);

  // Lazily check live SRM PYQ API when opening a subject with a known course code
  useEffect(() => {
    if (!inspectedSubject) {
      setLivePapers([]);
      setIsLoadingLivePapers(false);
      return;
    }

    const code = inspectedSubject.courseCode || getCourseCodeForSubject(inspectedSubject.name);
    if (!code) {
      setLivePapers([]);
      setIsLoadingLivePapers(false);
      return;
    }

    let cancelled = false;
    setIsLoadingLivePapers(true);
    setLivePapers([]);

    fetchLivePapersForCourse(code)
      .then((papers) => {
        if (cancelled || !Array.isArray(papers)) return;
        const existingUrls = new Set(
          [
            ...inspectedSubject.notes,
            ...inspectedSubject.papers,
            ...inspectedSubject.syllabus,
            ...(inspectedSubject.strategies || []),
          ]
            .map((r) => (r.url || '').trim())
            .filter(Boolean)
        );
        const fresh = papers.filter((p) => p.url && !existingUrls.has(p.url.trim()));
        setLivePapers(fresh);
      })
      .catch(() => {
        if (!cancelled) setLivePapers([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLivePapers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inspectedSubject]);

  // Local-only bookmarks & revised checklist per user
  const progressStorageKey = useMemo(
    () => getNotesProgressKey(user?.profile?.regNo || user?.profile?.email || 'anonymous'),
    [user?.profile?.regNo, user?.profile?.email]
  );
  const [progress, setProgress] = useState<NotesProgressState>(() => loadNotesProgress(progressStorageKey));

  useEffect(() => {
    setProgress(loadNotesProgress(progressStorageKey));
  }, [progressStorageKey]);

  const handleToggleBookmark = (id: string) => {
    setProgress((prev) => {
      const next = { ...prev, bookmarks: toggleProgressItem(prev.bookmarks, id) };
      saveNotesProgress(progressStorageKey, next);
      return next;
    });
  };

  const handleToggleRead = (id: string) => {
    setProgress((prev) => {
      const next = { ...prev, read: toggleProgressItem(prev.read, id) };
      saveNotesProgress(progressStorageKey, next);
      return next;
    });
  };

  const bookmarkSet = useMemo(() => new Set(progress.bookmarks), [progress.bookmarks]);
  const readSet = useMemo(() => new Set(progress.read), [progress.read]);

  // Automatically open inspected subject when targeted externally (from Ctrl+K, Glance tile, etc.)
  useEffect(() => {
    if (inspectedNotesSubjectId) {
      const all = getAllSubjects();
      const match = all.find(
        (s) => s.id === inspectedNotesSubjectId || 
               s.name.toLowerCase() === inspectedNotesSubjectId.toLowerCase()
      ) || findNotesForCourse(inspectedNotesSubjectId, inspectedNotesSubjectId);

      if (match) {
        setInspectedSubject(match);
        setInspectedSubFilter('all');
        setInspectedSearch('');
      }
    }
  }, [inspectedNotesSubjectId]);

  const closeInspectedSubject = () => {
    setInspectedSubject(null);
    setInspectedNotesSubjectId(null);
  };

  // Active PDF viewer modal state
  const [viewerState, setViewerState] = useState<{
    isOpen: boolean;
    title: string;
    subjectName: string;
    resourceKind: ResourceKind;
    url: string;
  }>({
    isOpen: false,
    title: '',
    subjectName: '',
    resourceKind: 'note',
    url: ''
  });

  const openViewer = (
    title: string, 
    subjectName: string, 
    url: string, 
    resourceKind: ResourceKind = 'note'
  ) => {
    setViewerState({
      isOpen: true,
      title: formatResourceTitle(title, resourceKind),
      subjectName,
      resourceKind,
      url
    });
  };

  // 1. Identify enrolled courses and match to notes catalogue
  const enrolledSubjectMatches = useMemo(() => {
    if (!user) return [];
    const sourceCourses = user.attendance && user.attendance.length > 0 
      ? user.attendance 
      : (user.marks || []);

    const matches: Array<{
      courseCode: string;
      courseTitle: string;
      credit?: number;
      catalogueEntry?: SubjectCatalogue;
    }> = [];

    const seenCodes = new Set<string>();

    sourceCourses.forEach((c) => {
      const code = c.courseCode;
      if (seenCodes.has(code)) return;
      seenCodes.add(code);

      const entry = findNotesForCourse(code, c.courseTitle);
      matches.push({
        courseCode: code,
        courseTitle: c.courseTitle,
        credit: c.credit,
        catalogueEntry: entry
      });
    });

    return matches;
  }, [user]);

  // 2. Filtered catalogue of all subjects
  const filteredSubjects = useMemo(() => {
    return searchNotes(searchQuery, selectedSemester, selectedCategory, selectedRegulation);
  }, [searchQuery, selectedSemester, selectedCategory, selectedRegulation]);

  const displayedSubjects = useMemo(() => {
    return filteredSubjects.slice(0, visibleCount);
  }, [filteredSubjects, visibleCount]);

  // 3. Files of the inspected subject filtered by type & local search
  const inspectedAllResources = useMemo(() => {
    if (!inspectedSubject) return [];
    const list: Array<{
      id: string;
      file: NoteResource;
      kind: ResourceKind;
      formattedTitle: string;
    }> = [];
    inspectedSubject.notes.forEach((f) => {
      list.push({
        id: getResourceProgressId(inspectedSubject.id, f.url, f.name),
        file: f,
        kind: 'note',
        formattedTitle: formatResourceTitle(f.name, 'note'),
      });
    });
    inspectedSubject.papers.forEach((f) => {
      list.push({
        id: getResourceProgressId(inspectedSubject.id, f.url, f.name),
        file: f,
        kind: 'paper',
        formattedTitle: formatResourceTitle(f.name, 'paper'),
      });
    });
    livePapers.forEach((f) => {
      list.push({
        id: getResourceProgressId(inspectedSubject.id, f.url, f.name),
        file: f,
        kind: 'paper',
        formattedTitle: formatResourceTitle(f.name, 'paper'),
      });
    });
    inspectedSubject.syllabus.forEach((f) => {
      list.push({
        id: getResourceProgressId(inspectedSubject.id, f.url, f.name),
        file: f,
        kind: 'syllabus',
        formattedTitle: formatResourceTitle(f.name, 'syllabus'),
      });
    });
    (inspectedSubject.strategies || []).forEach((f) => {
      list.push({
        id: getResourceProgressId(inspectedSubject.id, f.url, f.name),
        file: f,
        kind: 'strategy',
        formattedTitle: formatResourceTitle(f.name, 'strategy'),
      });
    });
    return list;
  }, [inspectedSubject, livePapers]);

  const inspectedSavedCount = useMemo(
    () => inspectedAllResources.filter((item) => bookmarkSet.has(item.id)).length,
    [inspectedAllResources, bookmarkSet]
  );

  const inspectedReadCount = useMemo(
    () => inspectedAllResources.filter((item) => readSet.has(item.id)).length,
    [inspectedAllResources, readSet]
  );

  const inspectedFiles = useMemo(() => {
    const byType = inspectedAllResources.filter((item) => {
      if (inspectedSubFilter === 'all') return true;
      if (inspectedSubFilter === 'saved') return bookmarkSet.has(item.id);
      if (inspectedSubFilter === 'notes') return item.kind === 'note';
      if (inspectedSubFilter === 'papers') return item.kind === 'paper';
      if (inspectedSubFilter === 'syllabus') return item.kind === 'syllabus';
      if (inspectedSubFilter === 'strategies') return item.kind === 'strategy';
      return true;
    });

    if (!inspectedSearch.trim()) return byType;

    const q = inspectedSearch.trim().toLowerCase();
    return byType.filter((item) => item.formattedTitle.toLowerCase().includes(q) || item.file.name.toLowerCase().includes(q));
  }, [inspectedAllResources, inspectedSubFilter, inspectedSearch, bookmarkSet]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 max-w-7xl mx-auto w-full space-y-8">
      {/* Top Header & Search Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
            notes & past papers
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
            unit-wise lecture presentations, pyqs and university syllabus
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#71717A] dark:text-[#A1A1AA]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="search subject, unit, or topic..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-2xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-black/20 dark:focus:ring-white/20"
          />
        </div>
      </div>

      {/* Filter Row: Category Tabs & Semester Chips (Clean Minimalist Monochrome) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-black/[0.04] dark:border-white/[0.04]">
        {/* Category switcher */}
        <div className="overflow-x-auto max-w-full">
          <GlidingTabGroup
            activeKey={selectedCategory}
            role="tablist"
            ariaLabel="Resource category filter"
            className="inline-flex items-center space-x-1 p-1 rounded-2xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.06]"
            pillClassName="rounded-xl bg-black/10 dark:bg-white/10"
          >
            {[
              { id: 'all', label: 'all resources' },
              { id: 'notes', label: 'notes & ppts' },
              { id: 'papers', label: 'past papers' },
              { id: 'syllabus', label: 'syllabus' },
              { id: 'strategies', label: 'strategies' }
            ].map((cat) => (
              <GlidingTabItem key={cat.id} tabKey={cat.id}>
                <SpringPress
                  onClick={() => setSelectedCategory(cat.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium lowercase whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                      : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <span>{cat.label}</span>
                </SpringPress>
              </GlidingTabItem>
            ))}
          </GlidingTabGroup>
        </div>

        {/* Regulation + Semester Chips */}
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <div className="overflow-x-auto max-w-full">
            <GlidingTabGroup
              activeKey={selectedRegulation}
              role="tablist"
              ariaLabel="Regulation filter"
              className="inline-flex items-center space-x-1 p-1 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.04] dark:border-white/[0.04]"
              pillClassName="rounded-xl bg-[#FFFFFF] dark:bg-[#131316] shadow-xs"
            >
              {[
                { id: 'all', label: 'all reg' },
                { id: '2026', label: '2026 reg' }
              ].map((reg) => (
                <GlidingTabItem key={reg.id} tabKey={reg.id}>
                  <SpringPress
                    onClick={() => {
                      const next = reg.id as 'all' | '2026';
                      setSelectedRegulation(next);
                      if (next === '2026') setSelectedSemester('all');
                    }}
                    className={`px-2.5 py-1 rounded-xl text-xs lowercase whitespace-nowrap transition-colors cursor-pointer ${
                      selectedRegulation === reg.id
                        ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                        : 'text-[#71717A] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <span>{reg.label}</span>
                  </SpringPress>
                </GlidingTabItem>
              ))}
            </GlidingTabGroup>
          </div>

          <div className="overflow-x-auto max-w-full">
            <GlidingTabGroup
              activeKey={String(selectedSemester)}
              role="tablist"
              ariaLabel="Semester filter"
              className="inline-flex items-center space-x-1 p-1 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.04] dark:border-white/[0.04]"
              pillClassName="rounded-xl bg-[#FFFFFF] dark:bg-[#131316] shadow-xs"
            >
              <GlidingTabItem tabKey="all">
                <SpringPress
                  onClick={() => setSelectedSemester('all')}
                  className={`px-2.5 py-1 rounded-xl text-xs lowercase whitespace-nowrap transition-colors cursor-pointer ${
                    selectedSemester === 'all'
                      ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                      : 'text-[#71717A] dark:text-[#A1A1AA]'
                  }`}
                >
                  <span>all sem</span>
                </SpringPress>
              </GlidingTabItem>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                <GlidingTabItem key={sem} tabKey={String(sem)}>
                  <SpringPress
                    onClick={() => {
                      setSelectedSemester(sem);
                      if (sem !== 1) setSelectedRegulation('all');
                    }}
                    className={`px-2 py-1 rounded-xl text-xs lowercase transition-colors cursor-pointer ${
                      selectedSemester === sem
                        ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                        : 'text-[#71717A] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <span>s{sem}</span>
                  </SpringPress>
                </GlidingTabItem>
              ))}
              <GlidingTabItem tabKey="electives">
                <SpringPress
                  onClick={() => {
                    setSelectedSemester('electives');
                    setSelectedRegulation('all');
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs lowercase whitespace-nowrap transition-colors cursor-pointer ${
                    selectedSemester === 'electives'
                      ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                      : 'text-[#71717A] dark:text-[#A1A1AA]'
                  }`}
                >
                  <span>electives</span>
                </SpringPress>
              </GlidingTabItem>
            </GlidingTabGroup>
          </div>
        </div>
      </div>

      {/* SECTION 1: Pinned "Enrolled in your semester" Shelf */}
      {!searchQuery && selectedSemester === 'all' && selectedRegulation === 'all' && enrolledSubjectMatches.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
              enrolled courses
            </h2>
            <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
              {enrolledSubjectMatches.filter((m) => m.catalogueEntry).length} available
            </span>
          </div>

          <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {enrolledSubjectMatches.map((item) => {
              const entry = item.catalogueEntry;
              const title = formatCourseTitle(item.courseTitle);

              return (
                <StaggerItem key={item.courseCode}>
                  <InteractiveBentoCard
                    className="p-5 flex flex-col justify-between space-y-4 hover:border-black/20 dark:hover:border-white/20 transition-all h-full"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-[#111111] dark:text-[#FAFAFA]">
                          {item.courseCode}
                        </span>
                        {entry && (
                          <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                            {entry.counts.total} files total
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-sm text-[#111111] dark:text-[#FAFAFA] lowercase leading-snug">
                        {title}
                      </h3>

                      {entry && (
                        <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] pt-0.5">
                          {entry.counts.notes} notes • {entry.counts.papers} pyqs • {entry.counts.syllabus} syllabus
                        </div>
                      )}
                    </div>

                    {entry ? (
                      <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between">
                        <SpringPress
                          onClick={() => {
                            setInspectedSubject(entry);
                            setInspectedSubFilter('all');
                            setInspectedSearch('');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-xs text-[#111111] dark:text-[#FAFAFA] transition-colors cursor-pointer"
                        >
                          <span>browse all {entry.counts.total} files</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </SpringPress>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] text-[11px] text-[#71717A] dark:text-[#52525B]">
                        practical / lab coursework
                      </div>
                    )}
                  </InteractiveBentoCard>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </section>
      )}

      {/* SECTION 2: All Subjects Directory */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
            {searchQuery ? `search results for “${searchQuery}”` : 'all university subjects'}
          </h2>
          <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            {filteredSubjects.length} subjects found
          </span>
        </div>

        {filteredSubjects.length === 0 ? (
          <div className="bento-card p-12 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
            no subjects match your current search query or semester filter.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedSubjects.map((subject) => (
                <motion.div
                  key={subject.id}
                  initial={shouldReduceMotion ? false : { opacity: 0.01, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <InteractiveBentoCard
                    onClick={() => {
                      setInspectedSubject(subject);
                      setInspectedSubFilter('all');
                      setInspectedSearch('');
                    }}
                    className="p-5 flex flex-col justify-between space-y-3.5 hover:border-black/20 dark:hover:border-white/20 transition-all cursor-pointer group h-full"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                          <span className="font-semibold text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                            {subject.semester ? `sem ${subject.semester}` : 'core / elective'}
                          </span>
                          {subject.regulation === '2026' && (
                            <span className="font-bold text-[#111111] dark:text-[#FAFAFA] shrink-0">
                              • 2026 reg
                            </span>
                          )}
                          {subject.isElective && (
                            <span className="font-medium text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                              • elective
                            </span>
                          )}
                          {subject.courseCode && (
                            <span className="font-medium text-[#71717A] dark:text-[#A1A1AA] truncate">
                              • {subject.courseCode}
                            </span>
                          )}
                        </div>

                        <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                          {subject.counts.total} {subject.counts.total === 1 ? 'file' : 'files'}
                        </span>
                      </div>

                      <h3 className="font-bold text-sm text-[#111111] dark:text-[#FAFAFA] lowercase leading-snug group-hover:underline underline-offset-2">
                        {subject.name}
                      </h3>
                    </div>

                    <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
                      <span>
                        {subject.counts.notes} notes • {subject.counts.papers} pyqs
                        {subject.counts.syllabus > 0 ? ` • ${subject.counts.syllabus} syl` : ''}
                      </span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </InteractiveBentoCard>
                </motion.div>
              ))}
            </div>

            {filteredSubjects.length > visibleCount && (
              <div className="flex justify-center pt-2">
                <SpringPress
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="px-5 py-2.5 rounded-2xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase transition-colors cursor-pointer"
                >
                  <span>show more subjects ({filteredSubjects.length - visibleCount} remaining)</span>
                </SpringPress>
              </div>
            )}
          </>
        )}
      </section>

      {/* MODAL 1: Complete Subject File Explorer (Mounted cleanly via Portal to document.body) */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {inspectedSubject && (
          <div className="fixed inset-0 z-[99990] flex items-center justify-center p-3 sm:p-6 overflow-hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeInspectedSubject}
              className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-md z-[99990]"
            />

            {/* Modal Dialog */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              data-resource-viewer="true"
              className="relative w-full max-w-3xl h-[min(640px,84vh)] max-h-[88vh] bg-[#FFFFFF] dark:bg-[#131316] border border-black/10 dark:border-white/10 shadow-2xl rounded-3xl z-[99991] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-black/[0.06] dark:border-white/[0.06] flex items-start justify-between gap-4 shrink-0">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    {inspectedSubject.semester && (
                      <span className="font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        semester {inspectedSubject.semester}
                      </span>
                    )}
                    {inspectedSubject.regulation === '2026' && (
                      <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">
                        • 2026 regulation
                      </span>
                    )}
                    {inspectedSubject.isElective && (
                      <span className="font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        • elective
                      </span>
                    )}
                    {inspectedSubject.courseCode && (
                      <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">
                        • {inspectedSubject.courseCode}
                      </span>
                    )}
                    <span className="text-[#71717A] dark:text-[#A1A1AA]">
                      • {inspectedSubject.counts.total + livePapers.length} files
                    </span>
                    {isLoadingLivePapers && (
                      <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">
                        • checking live pyqs...
                      </span>
                    )}
                    {!isLoadingLivePapers && livePapers.length > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium lowercase tabular-nums">
                        • +{livePapers.length} live
                      </span>
                    )}
                    {inspectedReadCount > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                        • {inspectedReadCount}/{inspectedAllResources.length} revised
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg sm:text-xl font-extrabold text-[#111111] dark:text-[#FAFAFA] lowercase">
                    {inspectedSubject.name}
                  </h2>
                </div>

                <button
                  onClick={closeInspectedSubject}
                  className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer"
                  aria-label="close subject file browser"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Sub-Filters: Category & Quick Search */}
              <div className="px-5 py-3 border-b border-black/[0.04] dark:border-white/[0.04] flex flex-wrap items-center justify-between gap-2.5 shrink-0 bg-black/[0.01] dark:bg-white/[0.01]">
                <GlidingTabGroup
                  activeKey={inspectedSubFilter}
                  role="tablist"
                  ariaLabel="Subject file type filter"
                  className="flex items-center space-x-1 p-0.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs lowercase"
                  pillClassName="rounded-lg bg-[#FFFFFF] dark:bg-[#131316] shadow-xs"
                >
                  {[
                    { id: 'all', label: `all (${inspectedSubject.counts.total + livePapers.length})` },
                    { id: 'notes', label: `notes (${inspectedSubject.counts.notes})` },
                    { id: 'papers', label: `pyqs (${inspectedSubject.counts.papers + livePapers.length})` },
                    { id: 'syllabus', label: `syllabus (${inspectedSubject.counts.syllabus})` },
                    ...((inspectedSubject.counts.strategies || 0) > 0
                      ? [{ id: 'strategies', label: `strategies (${inspectedSubject.counts.strategies})` }]
                      : []),
                    ...(inspectedSavedCount > 0 || inspectedSubFilter === 'saved'
                      ? [{ id: 'saved', label: `saved (${inspectedSavedCount})` }]
                      : [])
                  ].map((tab) => (
                    <GlidingTabItem key={tab.id} tabKey={tab.id}>
                      <SpringPress
                        onClick={() => setInspectedSubFilter(tab.id as any)}
                        className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          inspectedSubFilter === tab.id
                            ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                            : 'text-[#71717A] dark:text-[#A1A1AA]'
                        }`}
                      >
                        <span>{tab.label}</span>
                      </SpringPress>
                    </GlidingTabItem>
                  ))}
                </GlidingTabGroup>

                <div className="relative w-48 sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A] dark:text-[#A1A1AA]" />
                  <input
                    type="text"
                    value={inspectedSearch}
                    onChange={(e) => setInspectedSearch(e.target.value)}
                    placeholder="filter files..."
                    className="w-full pl-8 pr-3 py-1 text-xs rounded-xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.06] text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#52525B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Complete File List (Scrollable, fixed container height regardless of item count) */}
              <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto divide-y divide-black/[0.04] dark:divide-white/[0.04] space-y-1">
                {inspectedFiles.length === 0 ? (
                  <div className="h-full flex items-center justify-center py-12 text-center text-xs text-[#71717A] dark:text-[#52525B] lowercase">
                    no files found matching this filter.
                  </div>
                ) : (
                  inspectedFiles.map((item) => {
                    const isBookmarked = bookmarkSet.has(item.id);
                    const isRead = readSet.has(item.id);

                    return (
                      <motion.div
                        key={item.id}
                        whileHover={{ scale: 1.005 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                        className={`py-3 px-3 rounded-2xl hover:bg-black/[0.02] dark:hover:bg-white/[0.02] flex items-center justify-between gap-3 transition-colors group ${
                          isRead ? 'opacity-75' : ''
                        }`}
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isRead
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]'
                          }`}>
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className={`text-xs sm:text-sm font-semibold text-[#111111] dark:text-[#FAFAFA] truncate lowercase ${
                              isRead ? 'line-through decoration-black/25 dark:decoration-white/25' : ''
                            }`}>
                              {item.formattedTitle}
                            </div>
                            <div className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] flex items-center space-x-2 mt-0.5">
                              <span className="lowercase">
                                {item.kind === 'note'
                                  ? 'lecture resource'
                                  : item.kind === 'paper'
                                    ? 'university pyq'
                                    : item.kind === 'strategy'
                                      ? 'exam strategy'
                                      : 'syllabus'}
                              </span>
                              {item.file.unit && <span>• unit {item.file.unit}</span>}
                              {isRead && <span className="text-emerald-600 dark:text-emerald-400 font-medium">• revised</span>}
                            </div>
                          </div>
                        </div>

                        {/* File Action Buttons */}
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleRead(item.id)}
                            aria-label={isRead ? 'mark as unrevised' : 'mark as revised'}
                            title={isRead ? 'Mark as unrevised' : 'Mark as revised'}
                            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                              isRead
                                ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                                : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(item.id)}
                            aria-label={isBookmarked ? 'remove bookmark' : 'bookmark resource'}
                            title={isBookmarked ? 'Remove bookmark' : 'Bookmark for quick access'}
                            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                              isBookmarked
                                ? 'text-amber-500 bg-amber-500/10'
                                : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
                          </button>
                          <SpringPress
                            onClick={() => openViewer(item.formattedTitle, inspectedSubject.name, item.file.url, item.kind)}
                            scaleHover={1.02}
                            scaleTap={0.96}
                            className="px-3 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-xs text-[#111111] dark:text-[#FAFAFA] font-medium transition-colors cursor-pointer"
                          >
                            <span>view</span>
                          </SpringPress>
                          <motion.a
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.94 }}
                            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                            href={getExternalResourceUrl(item.file.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors"
                            title={getExternalResourceLabel(item.file.url)}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </motion.a>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
    )}

      {/* MODAL 2: Embedded Document Viewer Modal */}
      <PdfViewerModal
        isOpen={viewerState.isOpen}
        onClose={() => setViewerState((prev) => ({ ...prev, isOpen: false }))}
        title={viewerState.title}
        subjectName={viewerState.subjectName}
        resourceKind={viewerState.resourceKind}
        url={viewerState.url}
      />
    </div>
  );
};
