// Strongly typed CampusWeb / SRM Academia & Student Portal models

export interface StudentProfile {
  name: string;
  regNo: string;
  department: string;
  program: string;
  semester: number | string;
  section?: string;
  comboBatch?: string; // e.g. "2/2" (Batch 2)
  batch?: number | string;
  facultyAdvisor?: {
    name: string;
    email?: string;
    mobile?: string;
  };
  mobile?: string;
  email?: string;
}

export interface AttendanceItem {
  courseCode: string;
  courseTitle: string;
  courseCategory?: string;
  regnType?: string; // e.g. "Regular" | "Arrear" | "Backlog"
  courseType?: string; // e.g. "Theory" | "Practical" | "Embedded"
  academicYear?: string;
  facultyName: string;
  slot?: string;
  roomNo?: string;
  hoursConducted: number;
  hoursPresent: number;
  hoursAbsent: number;
  attendancePercent: number;
  credit?: number;
}

export interface MarkComponent {
  testName: string; // e.g. "FT-I", "FT-II", "FT-III", "FT-IV", "LLT-I"
  score: number;
  maxScore: number;
  weightage?: number;
}

export interface CourseMarks {
  courseCode: string;
  courseTitle: string;
  marks: MarkComponent[];
  totalScore?: number;
  maxTotalScore?: number;
  credit?: number;
}

export interface StudentUserResponse {
  profile: StudentProfile;
  attendance: AttendanceItem[];
  marks: CourseMarks[];
  studentPortalLoginRequired?: boolean;
  rawAttendance?: Record<string, unknown>[];
  rawMarks?: Record<string, unknown>[];
}

export interface TimetableSlot {
  slotName: string;
  timeRange: string;
  courseCode: string;
  courseTitle: string;
  faculty: string;
  room: string;
  dayOrder: number; // 1 to 5
}

/**
 * Check if a room/venue is assigned and valid (skips unallotted, pending, or TBA venues)
 */
export function hasAssignedVenue(room: string | undefined | null): boolean {
  if (!room) return false;
  const r = room.trim().toLowerCase();
  return !(
    r === '' ||
    r === '-' ||
    r === 'n/a' ||
    r === 'na' ||
    r === 'tba' ||
    r === 'tbd' ||
    r.includes('to be allot') ||
    r.includes('to be announce')
  );
}

export interface TimetableDay {
  dayOrder: number;
  slots: TimetableSlot[];
}

export interface TimetableResponse {
  batch: number;
  days: Record<number, TimetableSlot[]>;
}

export interface DayOrderInfo {
  dayOrder: number;
  date: string;
  isHoliday: boolean;
  holidayReason?: string;
}

export interface AuthLoginResponse {
  success: boolean;
  user?: StudentUserResponse;
  sessionToken?: string;
  csrfToken?: string;
  rawCookies?: string;
  message?: string;
}

export interface SPLoginResponse {
  success: boolean;
  message?: string;
  spSessionId?: string;
}

export interface CampusWebRawExamItem {
  semester?: string | number;
  month?: string;
  course_code?: string;
  course_name?: string;
  date?: string;
  session?: string;
  time?: string;
  date_session?: string;
  hall?: string;
  seat?: string;
  scheduled?: boolean;
}

export interface CampusWebExamTimetableResponse {
  status?: string;
  message?: string;
  examTimeTable?: CampusWebRawExamItem[];
}

export interface ExamTimetableItem {
  courseCode: string;
  courseTitle: string;
  slot: string;
  semester: string | number;
  month?: string; // e.g. "November -2026"
  examDate: string; // YYYY-MM-DD (or "" when TBA)
  dayOfWeek: string;
  session: 'FN' | 'AN' | ''; // Forenoon (10:00 AM - 01:00 PM), Afternoon (02:00 PM - 05:00 PM), or "" when TBA
  timeRange: string;
  dateSession?: string; // raw CampusWeb display e.g. "25-NOV-2026 AN  (02:00-05:00)" or "TBA"
  venue?: string;
  seat?: string;
  scheduled?: boolean;
  isBacklog?: boolean;
  regnType?: string;
  source?: 'campusweb' | 'manual' | 'import' | 'default';
  examType: 'Theory' | 'Practical' | 'Online' | 'Arrear';
  hallTicketStatus?: 'Released' | 'Verified';
}

export interface ExamTimetableResponse {
  semester: string;
  academicYear: string;
  exams: ExamTimetableItem[];
  fetchedAt?: number;
  source?: 'campusweb' | 'manual' | 'import' | 'default';
}
