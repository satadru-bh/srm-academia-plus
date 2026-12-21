import { describe, it, expect } from 'vitest';
import {
  extractFacultySlug,
  isValidFacultySlug,
  parseFacultyProfileHtml,
} from '../facultyProfileParser';

describe('facultyProfileParser', () => {
  it('strictly extracts and validates official SRMIST faculty slugs', () => {
    expect(extractFacultySlug('https://www.srmist.edu.in/faculty/dr-s-vidhya/')).toBe('dr-s-vidhya');
    expect(extractFacultySlug('https://srmist.edu.in/faculty/prof-v-chitra')).toBe('prof-v-chitra');
    expect(extractFacultySlug('https://evil.example.com/faculty/dr-s-vidhya/')).toBeNull();
    expect(extractFacultySlug('https://www.srmist.edu.in/other/path/')).toBeNull();
    expect(isValidFacultySlug('dr-s-vidhya')).toBe(true);
    expect(isValidFacultySlug('../admin')).toBe(false);
    expect(isValidFacultySlug('http://evil.com')).toBe(false);
  });

  it('extracts email, phone, department, campus, experience, specialization, research interest, and courses from SRMIST HTML', () => {
    const html = `
      <html>
        <head><meta name="author" content="fallback@srmist.edu.in"/></head>
        <body>
          <footer><a href="tel:+917026452645">7026452645</a></footer>
          <main>
            <h1>Dr. Vidhya S</h1>
            <span class="elementor-icon-list-text">Assistant Professor</span>
            <span class="elementor-icon-list-text">Machine Learning</span>
            <span class="elementor-icon-list-text">9444069002</span>
            <span class="elementor-icon-list-text">vidhyas2@srmist.edu.in</span>
            <div>CAMPUS:</div>
            <div>Department of Computing Technologies</div>
            <div>,</div>
            <div>Faculty of Engineering &#038; Technology</div>
            <div>,</div>
            <div>Kattankulathur - Chennai</div>
            <div>EXPERIENCE :</div>
            <div>12 years of experience</div>
            <div>RESEARCH INTEREST :</div>
            <div>AI for Sustainability, Smart Energy, Machine Learning, Data Mining.</div>
            <div>COURSES :</div>
            <div>Advanced Programming Practice</div>
            <div>Artificial Intelligence</div>
            <div>Education</div>
          </main>
        </body>
      </html>
    `;

    const parsed = parseFacultyProfileHtml(html);
    expect(parsed.email).toBe('vidhyas2@srmist.edu.in');
    expect(parsed.phone).toBe('9444069002');
    expect(parsed.department).toBe('Department of Computing Technologies');
    expect(parsed.school).toBe('Faculty of Engineering & Technology');
    expect(parsed.campus).toBe('Kattankulathur - Chennai');
    expect(parsed.experience).toBe('12 years of experience');
    expect(parsed.specialization).toBe('Machine Learning');
    expect(parsed.researchInterest).toBe('AI for Sustainability, Smart Energy, Machine Learning, Data Mining.');
    expect(parsed.courses).toEqual(['Advanced Programming Practice', 'Artificial Intelligence']);
  });

  it('ignores SRMIST university helpline numbers and falls back to author email meta', () => {
    const html = `
      <html>
        <head><meta name="author" content="thenmozs2@srmist.edu.in"/></head>
        <body>
          <main>
            <span class="elementor-icon-list-text">Assistant Professor</span>
            <span class="elementor-icon-list-text">7026452645</span>
          </main>
        </body>
      </html>
    `;
    const parsed = parseFacultyProfileHtml(html);
    expect(parsed.email).toBe('thenmozs2@srmist.edu.in');
    expect(parsed.phone).toBeUndefined();
  });

  it('deduplicates repeated years word in experience strings', () => {
    const html = `
      <html>
        <body>
          <main>
            <div>EXPERIENCE :</div>
            <div>10.5 years years of experience</div>
          </main>
        </body>
      </html>
    `;
    const parsed = parseFacultyProfileHtml(html);
    expect(parsed.experience).toBe('10.5 years of experience');
  });
});
