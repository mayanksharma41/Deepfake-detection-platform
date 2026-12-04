-- DeepGuard AI - Takedown System Database Schema
-- Compatible with Neon PostgreSQL
-- Run this in your Neon database console to create the takedown tables

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- TABLE: platform_configs
-- Stores platform-specific configurations and reporting instructions
-- ============================================
CREATE TABLE IF NOT EXISTS platform_configs (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    base_url_patterns TEXT[] NOT NULL,
    removal_method VARCHAR(100) NOT NULL,
    expected_response_hours INTEGER,
    is_urgent BOOLEAN DEFAULT FALSE,
    reporting_form_url TEXT,
    escalation_email TEXT,
    legal_escalation_url TEXT,
    navigation_steps JSONB,
    hindi_labels JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index on platform_configs for faster lookups
CREATE INDEX IF NOT EXISTS idx_platform_configs_id ON platform_configs(id);
CREATE INDEX IF NOT EXISTS idx_platform_configs_urgent ON platform_configs(is_urgent);

-- ============================================
-- TABLE: takedown_reports
-- Tracks individual takedown reports submitted to platforms
-- ============================================
CREATE TABLE IF NOT EXISTS takedown_reports (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    case_id VARCHAR(36) NOT NULL,
    platform_id VARCHAR(50) NOT NULL,
    content_url TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    submitted_at TIMESTAMP WITH TIME ZONE,
    platform_response_at TIMESTAMP WITH TIME ZONE,
    platform_ticket_id TEXT,
    evidence_report_url TEXT,
    report_template_json JSONB,
    user_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_takedown_reports_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
    CONSTRAINT fk_takedown_reports_platform FOREIGN KEY (platform_id) REFERENCES platform_configs(id) ON DELETE RESTRICT
);

-- Create indexes for takedown_reports
CREATE INDEX IF NOT EXISTS idx_takedown_reports_case_id ON takedown_reports(case_id);
CREATE INDEX IF NOT EXISTS idx_takedown_reports_platform_id ON takedown_reports(platform_id);
CREATE INDEX IF NOT EXISTS idx_takedown_reports_status ON takedown_reports(status);
CREATE INDEX IF NOT EXISTS idx_takedown_reports_submitted_at ON takedown_reports(submitted_at);

-- ============================================
-- TABLE: platform_screenshots
-- Stores screenshot references for guided reporting
-- ============================================
CREATE TABLE IF NOT EXISTS platform_screenshots (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    platform_id VARCHAR(50) NOT NULL,
    step_number INTEGER NOT NULL,
    screenshot_url TEXT NOT NULL,
    annotation_text TEXT,
    hotspots JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_platform_screenshots_platform FOREIGN KEY (platform_id) REFERENCES platform_configs(id) ON DELETE CASCADE
);

-- Create indexes for platform_screenshots
CREATE INDEX IF NOT EXISTS idx_platform_screenshots_platform_id ON platform_screenshots(platform_id);
CREATE INDEX IF NOT EXISTS idx_platform_screenshots_step_number ON platform_screenshots(platform_id, step_number);

-- ============================================
-- TABLE: stopncii_submissions
-- Tracks StopNCII.org hash submissions
-- ============================================
CREATE TABLE IF NOT EXISTS stopncii_submissions (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    case_id VARCHAR(36) NOT NULL,
    takedown_report_id VARCHAR(36),
    image_hash VARCHAR(64) NOT NULL,
    stopncii_case_id TEXT,
    status VARCHAR(50) DEFAULT 'pending',
    submitted_at TIMESTAMP WITH TIME ZONE,
    verified_at TIMESTAMP WITH TIME ZONE,
    cross_platform_blocked BOOLEAN DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_stopncii_submissions_case FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE,
    CONSTRAINT fk_stopncii_submissions_report FOREIGN KEY (takedown_report_id) REFERENCES takedown_reports(id) ON DELETE SET NULL
);

-- Create indexes for stopncii_submissions
CREATE INDEX IF NOT EXISTS idx_stopncii_submissions_case_id ON stopncii_submissions(case_id);
CREATE INDEX IF NOT EXISTS idx_stopncii_submissions_report_id ON stopncii_submissions(takedown_report_id);
CREATE INDEX IF NOT EXISTS idx_stopncii_submissions_image_hash ON stopncii_submissions(image_hash);
CREATE INDEX IF NOT EXISTS idx_stopncii_submissions_status ON stopncii_submissions(status);

-- ============================================
-- TABLE: platform_responses
-- Tracks platform responses to takedown reports
-- ============================================
CREATE TABLE IF NOT EXISTS platform_responses (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    takedown_report_id VARCHAR(36) NOT NULL,
    response_type VARCHAR(50) NOT NULL,
    response_text TEXT,
    response_timestamp TIMESTAMP WITH TIME ZONE,
    decision VARCHAR(50),
    escalation_triggered BOOLEAN DEFAULT FALSE,
    appeal_guided BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_platform_responses_report FOREIGN KEY (takedown_report_id) REFERENCES takedown_reports(id) ON DELETE CASCADE
);

-- Create indexes for platform_responses
CREATE INDEX IF NOT EXISTS idx_platform_responses_report_id ON platform_responses(takedown_report_id);
CREATE INDEX IF NOT EXISTS idx_platform_responses_type ON platform_responses(response_type);
CREATE INDEX IF NOT EXISTS idx_platform_responses_timestamp ON platform_responses(response_timestamp);

-- ============================================
-- TABLE: escalations
-- Tracks escalation records for unresolved reports
-- ============================================
CREATE TABLE IF NOT EXISTS escalations (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    takedown_report_id VARCHAR(36) NOT NULL,
    escalation_type VARCHAR(50) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    escalated_to TEXT,
    escalation_date TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT fk_escalations_report FOREIGN KEY (takedown_report_id) REFERENCES takedown_reports(id) ON DELETE CASCADE
);

-- Create indexes for escalations
CREATE INDEX IF NOT EXISTS idx_escalations_report_id ON escalations(takedown_report_id);
CREATE INDEX IF NOT EXISTS idx_escalations_type ON escalations(escalation_type);
CREATE INDEX IF NOT EXISTS idx_escalations_status ON escalations(status);

-- ============================================
-- SEED DATA: Platform Configurations
-- Pre-populate with common platforms
-- ============================================

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'youtube',
    'YouTube',
    ARRAY['youtube.com', 'youtu.be'],
    'Privacy / DMCA Form',
    72,
    FALSE,
    'https://support.google.com/youtube/answer/142443',
    'legal@youtube.com',
    'https://support.google.com/legal/troubleshooter/1114905',
    '[
        {"step": 1, "en": "Go to the video and click the three-dot menu (⋮)", "hi": "वीडियो पर तीन-डॉट मेनू (⋮) पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report\" → \"Privacy\" → \"This shows me or my personal information\"", "hi": "\"रिपोर्ट\" → \"गोपनीयता\" चुनें"},
        {"step": 3, "en": "Or use YouTube''s dedicated Privacy Complaint Form directly", "hi": "या YouTube का प्राइवेसी फॉर्म सीधे खोलें"},
        {"step": 4, "en": "Attach your Evidence Report PDF from DeepGuard", "hi": "DeepGuard का Evidence PDF संलग्न करें"},
        {"step": 5, "en": "Track status under YouTube Studio → Copyright → Cases", "hi": "YouTube Studio → Copyright → Cases में स्थिति देखें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Go to the video and click the three-dot menu (⋮)", "hi": "वीडियो पर तीन-डॉट मेनू (⋮) पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report\" → \"Privacy\" → \"This shows me or my personal information\"", "hi": "\"रिपोर्ट\" → \"गोपनीयता\" चुनें"},
        {"step": 3, "en": "Or use YouTube''s dedicated Privacy Complaint Form directly", "hi": "या YouTube का प्राइवेसी फॉर्म सीधे खोलें"},
        {"step": 4, "en": "Attach your Evidence Report PDF from DeepGuard", "hi": "DeepGuard का Evidence PDF संलग्न करें"},
        {"step": 5, "en": "Track status under YouTube Studio → Copyright → Cases", "hi": "YouTube Studio → Copyright → Cases में स्थिति देखें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'instagram',
    'Instagram',
    ARRAY['instagram.com'],
    'Non-Consensual Intimacy Report',
    72,
    FALSE,
    'https://help.instagram.com/',
    'legal@instagram.com',
    'https://help.instagram.com/contact/1652567838300272',
    '[
        {"step": 1, "en": "Tap the three dots (⋯) on the post or reel", "hi": "पोस्ट पर तीन बिंदु (⋯) पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report\" → \"It''s inappropriate\" → \"Nudity or sexual activity\"", "hi": "\"रिपोर्ट\" → \"अनुचित\" → \"nudity\" चुनें"},
        {"step": 3, "en": "Choose \"Non-consensual intimate imagery\"", "hi": "\"Non-consensual intimate imagery\" चुनें"},
        {"step": 4, "en": "Submit with URLs and your evidence from DeepGuard", "hi": "URL और DeepGuard साक्ष्य के साथ जमा करें"},
        {"step": 5, "en": "Follow up via Instagram Help Center if no response in 72hrs", "hi": "72 घंटे में जवाब न मिले तो Help Center से फॉलोअप करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Tap the three dots (⋯) on the post or reel", "hi": "पोस्ट पर तीन बिंदु (⋯) पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report\" → \"It''s inappropriate\" → \"Nudity or sexual activity\"", "hi": "\"रिपोर्ट\" → \"अनुचित\" → \"nudity\" चुनें"},
        {"step": 3, "en": "Choose \"Non-consensual intimate imagery\"", "hi": "\"Non-consensual intimate imagery\" चुनें"},
        {"step": 4, "en": "Submit with URLs and your evidence from DeepGuard", "hi": "URL और DeepGuard साक्ष्य के साथ जमा करें"},
        {"step": 5, "en": "Follow up via Instagram Help Center if no response in 72hrs", "hi": "72 घंटे में जवाब न मिले तो Help Center से फॉलोअप करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'tiktok',
    'TikTok',
    ARRAY['tiktok.com'],
    'Deepfake-Specific Report',
    48,
    FALSE,
    'https://support.tiktok.com/',
    'legal@tiktok.com',
    'https://www.tiktok.com/legal/report/feedback',
    '[
        {"step": 1, "en": "Press and hold the video, tap ''Report''", "hi": "वीडियो दबाएं, ''Report'' चुनें"},
        {"step": 2, "en": "Select \"Misleading information\" → \"Synthetic / Manipulated Media\"", "hi": "\"भ्रामक जानकारी\" → \"Synthetic Media\" चुनें"},
        {"step": 3, "en": "Or use TikTok''s dedicated NCII form directly", "hi": "TikTok के NCII फॉर्म का सीधे उपयोग करें"},
        {"step": 4, "en": "Reference your DeepGuard evidence report number", "hi": "DeepGuard रिपोर्ट नंबर दर्ज करें"},
        {"step": 5, "en": "Escalate to legal@tiktok.com if unresolved in 48hrs", "hi": "48 घंटे में हल न हो तो legal@tiktok.com से संपर्क करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Press and hold the video, tap ''Report''", "hi": "वीडियो दबाएं, ''Report'' चुनें"},
        {"step": 2, "en": "Select \"Misleading information\" → \"Synthetic / Manipulated Media\"", "hi": "\"भ्रामक जानकारी\" → \"Synthetic Media\" चुनें"},
        {"step": 3, "en": "Or use TikTok''s dedicated NCII form directly", "hi": "TikTok के NCII फॉर्म का सीधे उपयोग करें"},
        {"step": 4, "en": "Reference your DeepGuard evidence report number", "hi": "DeepGuard रिपोर्ट नंबर दर्ज करें"},
        {"step": 5, "en": "Escalate to legal@tiktok.com if unresolved in 48hrs", "hi": "48 घंटे में हल न हो तो legal@tiktok.com से संपर्क करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'pornhub',
    'Pornhub',
    ARRAY['pornhub.com'],
    'Content Removal (NCII)',
    48,
    TRUE,
    'https://www.pornhub.com/content-removal',
    'trust@pornhub.com',
    'https://www.pornhub.com/content-removal',
    '[
        {"step": 1, "en": "Use Pornhub''s dedicated DMCA & Content Removal form", "hi": "Pornhub का DMCA Content Removal फॉर्म खोलें"},
        {"step": 2, "en": "Report as ''Non-Consensual Intimate Imagery (NCII)''", "hi": "''Non-Consensual Intimate Imagery (NCII)'' के रूप में रिपोर्ट करें"},
        {"step": 3, "en": "Provide video URL, timestamp, and your identity proof", "hi": "वीडियो URL, टाइमस्टैम्प और पहचान प्रमाण दें"},
        {"step": 4, "en": "Register on StopNCII.org to block cross-platform spread", "hi": "StopNCII.org पर पंजीकरण करें ताकि सभी प्लेटफ़ॉर्म पर ब्लॉक हो"},
        {"step": 5, "en": "Contact trust@pornhub.com directly for urgent cases", "hi": "जरूरी मामलों के लिए trust@pornhub.com पर सीधे ईमेल करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Use Pornhub''s dedicated DMCA & Content Removal form", "hi": "Pornhub का DMCA Content Removal फॉर्म खोलें"},
        {"step": 2, "en": "Report as ''Non-Consensual Intimate Imagery (NCII)''", "hi": "''Non-Consensual Intimate Imagery (NCII)'' के रूप में रिपोर्ट करें"},
        {"step": 3, "en": "Provide video URL, timestamp, and your identity proof", "hi": "वीडियो URL, टाइमस्टैम्प और पहचान प्रमाण दें"},
        {"step": 4, "en": "Register on StopNCII.org to block cross-platform spread", "hi": "StopNCII.org पर पंजीकरण करें ताकि सभी प्लेटफ़ॉर्म पर ब्लॉक हो"},
        {"step": 5, "en": "Contact trust@pornhub.com directly for urgent cases", "hi": "जरूरी मामलों के लिए trust@pornhub.com पर सीधे ईमेल करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'twitter',
    'Twitter / X',
    ARRAY['twitter.com', 'x.com'],
    'Intimate Media Policy Report',
    96,
    FALSE,
    'https://help.twitter.com/forms/private_information',
    'privacy@x.com',
    'https://help.twitter.com/rules-and-policies/intimate-media',
    '[
        {"step": 1, "en": "Click the three dots on the tweet", "hi": "ट्वीट पर तीन बिंदुओं पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report Tweet\" → \"It''s abusive or harmful\"", "hi": "\"रिपोर्ट ट्वीट\" → \"हानिकारक\" चुनें"},
        {"step": 3, "en": "Choose \"Non-consensual nudity\" from the options", "hi": "\"Non-consensual nudity\" चुनें"},
        {"step": 4, "en": "Or use X''s Intimate Media Policy form directly", "hi": "X का Intimate Media Policy फॉर्म सीधे खोलें"},
        {"step": 5, "en": "Contact privacy@x.com for escalated removal", "hi": "एस्केलेशन के लिए privacy@x.com से संपर्क करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Click the three dots on the tweet", "hi": "ट्वीट पर तीन बिंदुओं पर क्लिक करें"},
        {"step": 2, "en": "Select \"Report Tweet\" → \"It''s abusive or harmful\"", "hi": "\"रिपोर्ट ट्वीट\" → \"हानिकारक\" चुनें"},
        {"step": 3, "en": "Choose \"Non-consensual nudity\" from the options", "hi": "\"Non-consensual nudity\" चुनें"},
        {"step": 4, "en": "Or use X''s Intimate Media Policy form directly", "hi": "X का Intimate Media Policy फॉर्म सीधे खोलें"},
        {"step": 5, "en": "Contact privacy@x.com for escalated removal", "hi": "एस्केलेशन के लिए privacy@x.com से संपर्क करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'telegram',
    'Telegram',
    ARRAY['telegram.org', 't.me'],
    'Content Report / @ISafeBot',
    72,
    FALSE,
    'https://telegram.org/faq_spam',
    'abuse@telegram.org',
    'https://telegram.org/faq_abuse',
    '[
        {"step": 1, "en": "Forward the message to @ISafeBot or tap ''Report''", "hi": "@ISafeBot को मैसेज फॉरवर्ड करें या ''Report'' टैप करें"},
        {"step": 2, "en": "Select ''Illegal content'' → ''Harassment''", "hi": "''अवैध सामग्री'' → ''उत्पीड़न'' चुनें"},
        {"step": 3, "en": "Email abuse@telegram.org with the content URL", "hi": "abuse@telegram.org को URL के साथ ईमेल करें"},
        {"step": 4, "en": "Attach DeepGuard evidence PDF", "hi": "DeepGuard साक्ष्य PDF संलग्न करें"},
        {"step": 5, "en": "If public channel: use @notoscam bot to report channel", "hi": "Public channel हो तो @notoscam bot से रिपोर्ट करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Forward the message to @ISafeBot or tap ''Report''", "hi": "@ISafeBot को मैसेज फॉरवर्ड करें या ''Report'' टैप करें"},
        {"step": 2, "en": "Select ''Illegal content'' → ''Harassment''", "hi": "''अवैध सामग्री'' → ''उत्पीड़न'' चुनें"},
        {"step": 3, "en": "Email abuse@telegram.org with the content URL", "hi": "abuse@telegram.org को URL के साथ ईमेल करें"},
        {"step": 4, "en": "Attach DeepGuard evidence PDF", "hi": "DeepGuard साक्ष्य PDF संलग्न करें"},
        {"step": 5, "en": "If public channel: use @notoscam bot to report channel", "hi": "Public channel हो तो @notoscam bot से रिपोर्ट करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'reddit',
    'Reddit',
    ARRAY['reddit.com'],
    'r/legaladvice + Admin Form',
    48,
    FALSE,
    'https://reddit.com/report',
    'reddit-content-removal@redditinc.com',
    'https://www.reddithelp.com/hc/en-us/articles/360043066052',
    '[
        {"step": 1, "en": "Click ''Report'' on the post / comment", "hi": "पोस्ट पर ''Report'' क्लिक करें"},
        {"step": 2, "en": "Select ''It''s personal and confidential information''", "hi": "''Personal and confidential information'' चुनें"},
        {"step": 3, "en": "Or use Reddit''s official content policy violation form", "hi": "Reddit का official violation form खोलें"},
        {"step": 4, "en": "Contact reddit-content-removal@redditinc.com", "hi": "reddit-content-removal@redditinc.com से संपर्क करें"},
        {"step": 5, "en": "Attach your DeepGuard evidence report", "hi": "DeepGuard साक्ष्य रिपोर्ट संलग्न करें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Click ''Report'' on the post / comment", "hi": "पोस्ट पर ''Report'' क्लिक करें"},
        {"step": 2, "en": "Select ''It''s personal and confidential information''", "hi": "''Personal and confidential information'' चुनें"},
        {"step": 3, "en": "Or use Reddit''s official content policy violation form", "hi": "Reddit का official violation form खोलें"},
        {"step": 4, "en": "Contact reddit-content-removal@redditinc.com", "hi": "reddit-content-removal@redditinc.com से संपर्क करें"},
        {"step": 5, "en": "Attach your DeepGuard evidence report", "hi": "DeepGuard साक्ष्य रिपोर्ट संलग्न करें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_configs (id, name, base_url_patterns, removal_method, expected_response_hours, is_urgent, reporting_form_url, escalation_email, legal_escalation_url, navigation_steps, hindi_labels) VALUES
(
    'google',
    'Google Search',
    ARRAY['google.'],
    'Remove Outdated Content Form',
    168,
    FALSE,
    'https://support.google.com/legal/troubleshooter/1114905',
    'legal-support@google.com',
    'https://support.google.com/legal/answer/3111000',
    '[
        {"step": 1, "en": "Use Google''s ''Remove Outdated Content'' or ''Legal Removal'' form", "hi": "Google का ''Remove Outdated Content'' फॉर्म खोलें"},
        {"step": 2, "en": "Select ''Non-consensual explicit / deepfake imagery''", "hi": "''Non-consensual explicit imagery'' चुनें"},
        {"step": 3, "en": "Provide the exact search query and result URL", "hi": "सटीक सर्च क्वेरी और URL दें"},
        {"step": 4, "en": "Submit DMCA notice via Google''s copyright tool", "hi": "Google Copyright Tool से DMCA नोटिस जमा करें"},
        {"step": 5, "en": "Monitor via Google Search Console Removals report", "hi": "Google Search Console में Removals रिपोर्ट देखें"}
    ]'::jsonb,
    '[
        {"step": 1, "en": "Use Google''s ''Remove Outdated Content'' or ''Legal Removal'' form", "hi": "Google का ''Remove Outdated Content'' फॉर्म खोलें"},
        {"step": 2, "en": "Select ''Non-consensual explicit / deepfake imagery''", "hi": "''Non-consensual explicit imagery'' चुनें"},
        {"step": 3, "en": "Provide the exact search query and result URL", "hi": "सटीक सर्च क्वेरी और URL दें"},
        {"step": 4, "en": "Submit DMCA notice via Google''s copyright tool", "hi": "Google Copyright Tool से DMCA नोटिस जमा करें"},
        {"step": 5, "en": "Monitor via Google Search Console Removals report", "hi": "Google Search Console में Removals रिपोर्ट देखें"}
    ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- ============================================
-- CREATE TRIGGER FOR updated_at TIMESTAMP
-- Automatically updates the updated_at column
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to all tables with updated_at
CREATE TRIGGER update_platform_configs_updated_at BEFORE UPDATE ON platform_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_takedown_reports_updated_at BEFORE UPDATE ON takedown_reports
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_stopncii_submissions_updated_at BEFORE UPDATE ON stopncii_submissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_escalations_updated_at BEFORE UPDATE ON escalations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- COMPLETION MESSAGE
-- ============================================

DO $$
BEGIN
    RAISE NOTICE 'Takedown system database schema created successfully!';
    RAISE NOTICE 'Tables created: platform_configs, takedown_reports, platform_screenshots, stopncii_submissions, platform_responses, escalations';
    RAISE NOTICE '8 platforms seeded: youtube, instagram, tiktok, pornhub, twitter, telegram, reddit, google';
END $$;
