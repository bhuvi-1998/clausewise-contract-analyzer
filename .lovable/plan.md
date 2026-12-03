# AI Contract Analysis System

## Goal
Build a public, working Lovable demo from the uploaded product brief, beginning with document upload and source-grounded clause extraction.

## Product scope
- Replace the template home page with a contract-analysis workspace.
- Upload PDF, DOCX, and text documents; extract readable text and show processing feedback.
- Extract categorized clauses and show exact evidence from the uploaded text.
- Provide risk flags, missing-provision checks, a document summary, contract Q&A, two-document comparison, and downloadable reports.
- Clearly present results as informational AI assistance, not legal advice.

## Technical approach
- Use the existing TanStack Start app and design-system tokens.
- Use Lovable Cloud for server-side AI calls and the Lovable AI Gateway SDK; keep model requests off the browser.
- Validate returned evidence against the uploaded source before displaying it.
- Keep uploaded documents and analysis in the current browser session for this demo; do not persist confidential contract files.
- Add a small regression test for source-evidence validation and verify the main upload-to-results flow in the preview.

## Delivery
- Add route-specific metadata for the home page.
- Run the targeted tests and inspect preview diagnostics.
- Publish the app to create the requested live URL, reporting any service setup still required.

## Assumptions
- The uploaded brief is the available product source; no original application repository or contract file was attached.
- Demo documents are processed on demand and are not retained after the browser session.
