export interface FacultyProfileDetails {
  email?: string;
  phone?: string;
  department?: string;
  school?: string;
  campus?: string;
  experience?: string;
  specialization?: string;
  researchInterest?: string;
  courses?: string[];
}

export function isValidFacultySlug(slug?: string | null): slug is string;
export function parseFacultyProfileHtml(html: string): FacultyProfileDetails;
