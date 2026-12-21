import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PdfViewerModal } from '../PdfViewerModal';

describe('PdfViewerModal', () => {
  it('renders modal with embedded Google Drive preview URL when open', () => {
    const html = renderToString(
      React.createElement(PdfViewerModal, {
        isOpen: true,
        onClose: () => {},
        title: 'Unit 1 Lecture Notes',
        subjectName: 'Transforms and Boundary Value Problems',
        resourceKind: 'note',
        url: 'https://drive.google.com/file/d/1yB4vRF4qjKsyvb24tzt0lYYvA96CEUqC/preview'
      })
    );

    expect(html).toContain('Unit 1 Lecture Notes');
    expect(html).toContain('Transforms and Boundary Value Problems');
    expect(html).toContain('drive.google.com/file/d/1yB4vRF4qjKsyvb24tzt0lYYvA96CEUqC/preview');
    expect(html).toContain('data-resource-viewer="true"');
    // Ensure top uppercase eyebrow text and icon are removed
    expect(html).not.toContain('Official Syllabus');
    expect(html).not.toContain('Past Question Paper');
    expect(html).not.toContain('Lecture Resource');
    expect(html).not.toContain('uppercase tracking-wider');
  });

  it('renders modal with direct thehelpers.tech PDF URL and open pdf label', () => {
    const pdfUrl = 'https://files.thehelpers.tech/Semester%201/BEEE%20(2026%20Regulation)/PYQs/CT2%202026%20Set%20A.pdf';
    const html = renderToString(
      React.createElement(PdfViewerModal, {
        isOpen: true,
        onClose: () => {},
        title: 'CT2 2026 Set A',
        subjectName: 'Basic Electrical and Electronics Engineering',
        resourceKind: 'paper',
        url: pdfUrl
      })
    );

    expect(html).toContain('CT2 2026 Set A');
    expect(html).toContain(pdfUrl);
    expect(html).toContain('open pdf');
    expect(html).not.toContain('open in drive');
  });

  it('renders null when isOpen is false', () => {
    const html = renderToString(
      React.createElement(PdfViewerModal, {
        isOpen: false,
        onClose: () => {},
        title: 'Unit 1',
        url: 'https://drive.google.com/file/d/1yB4vRF4qjKsyvb24tzt0lYYvA96CEUqC/preview'
      })
    );

    expect(html).toBe('');
  });
});
