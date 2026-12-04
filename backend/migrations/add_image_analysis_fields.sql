-- Migration: Add image analysis fields to cases table
-- This migration adds fields to store evidence PDF, DMCA notice, and other analysis results

-- Add new columns to cases table
ALTER TABLE cases 
ADD COLUMN IF NOT EXISTS archived_url TEXT,
ADD COLUMN IF NOT EXISTS pdf_url TEXT,
ADD COLUMN IF NOT EXISTS pdf_hash VARCHAR(255),
ADD COLUMN IF NOT EXISTS dmca_notice TEXT,
ADD COLUMN IF NOT EXISTS complaint_letter TEXT,
ADD COLUMN IF NOT EXISTS legal_sections INTEGER,
ADD COLUMN IF NOT EXISTS severity VARCHAR(50),
ADD COLUMN IF NOT EXISTS audit_actions JSON,
ADD COLUMN IF NOT EXISTS report_link TEXT,
ADD COLUMN IF NOT EXISTS help_center TEXT;

-- Add index on archived_url for faster lookups
CREATE INDEX IF NOT EXISTS idx_cases_archived_url ON cases(archived_url);

-- Add index on pdf_url for faster lookups
CREATE INDEX IF NOT EXISTS idx_cases_pdf_url ON cases(pdf_url);

-- Add comment on the new columns
COMMENT ON COLUMN cases.archived_url IS 'Wayback Machine archived URL for the content';
COMMENT ON COLUMN cases.pdf_url IS 'URL to the generated evidence PDF';
COMMENT ON COLUMN cases.pdf_hash IS 'SHA-256 hash of the evidence PDF';
COMMENT ON COLUMN cases.dmca_notice IS 'Auto-generated DMCA takedown notice';
COMMENT ON COLUMN cases.complaint_letter IS 'Platform-specific complaint letter';
COMMENT ON COLUMN cases.legal_sections IS 'Number of applicable legal sections';
COMMENT ON COLUMN cases.severity IS 'Severity level of the case (e.g., HIGH, MEDIUM, LOW)';
COMMENT ON COLUMN cases.audit_actions IS 'JSON array of audit actions taken';
COMMENT ON COLUMN cases.report_link IS 'Platform-specific report filing link';
COMMENT ON COLUMN cases.help_center IS 'Platform help center link';
