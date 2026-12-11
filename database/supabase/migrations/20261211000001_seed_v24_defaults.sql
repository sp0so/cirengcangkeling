-- ====================================================================
-- CIRENG CANGKELING MANAGEMENT INFORMATION SYSTEM
-- Migration 009: Forward-compatible v2.4 Initial Catalog & Profile Defaults
-- Note: Safe additive / idempotent migration prepared for team review.
--       Updates placeholder Bandung business info only if untouched.
-- ====================================================================

-- 1. Product Categories (Siap Makan & Frozen)
INSERT INTO public.product_categories (name, slug, description, is_active)
VALUES
    ('Siap Makan', 'siap-makan', 'Varian cireng hangat siap saji beserta bumbu rujak khas.', TRUE),
    ('Frozen', 'frozen', 'Varian cireng kemasan vakum higienis siap goreng.', TRUE)
ON CONFLICT (slug) DO UPDATE
SET is_active = TRUE;

-- 2. Business Profile cleanup (replace untouched 004 Bandung placeholder only)
UPDATE public.business_profiles
SET
    tagline = COALESCE(NULLIF(TRIM(tagline), ''), 'Yang Kamu Ingin, Kita Adain!'),
    address = CASE
        WHEN address IS NULL
          OR TRIM(address) = ''
          OR address ILIKE '%Terusan Buah Batu%'
        THEN 'Jalan Parangtritis 55188 Panggungharjo Special Region of Yogyakarta'
        ELSE address
    END,
    operational_hours = COALESCE(NULLIF(TRIM(operational_hours), ''), 'Senin–Minggu, 09.00–21.00 WIB'),
    phone = CASE
        WHEN phone IS NULL OR TRIM(phone) = '' OR phone = '0812-3456-7890'
        THEN '0857-0138-8614'
        ELSE phone
    END,
    whatsapp_number = COALESCE(
        NULLIF(TRIM(whatsapp_number), ''),
        CASE WHEN phone IS NOT NULL AND phone <> '0812-3456-7890' THEN phone ELSE '0857-0138-8614' END
    )
WHERE id = '00000000-0000-0000-0000-000000000001';

-- 3. Initial Figma v2.4 Product Catalog (Non-destructive: skips existing codes)
WITH cat AS (
    SELECT id, slug FROM public.product_categories
)
INSERT INTO public.products (
    code, name, category_id, selling_price, estimated_hpp, stock, min_stock, unit, image_url, description, is_active, is_featured, featured_order
)
VALUES
    (
        'CRG-001',
        'Cireng Rujak Original',
        (SELECT id FROM cat WHERE slug = 'siap-makan' LIMIT 1),
        15000,
        0,
        24,
        10,
        'porsi',
        '/images/cireng-rujak-original.jpg',
        'Porsi 8 pcs + sambal rujak',
        TRUE,
        TRUE,
        1
    ),
    (
        'CRG-002',
        'Cireng Isi Keju Lumer',
        (SELECT id FROM cat WHERE slug = 'siap-makan' LIMIT 1),
        18000,
        0,
        20,
        10,
        'porsi',
        '/images/cireng-isi-keju-lumer.jpg',
        'Porsi 5 pcs hangat',
        TRUE,
        TRUE,
        2
    ),
    (
        'CRG-003',
        'Cireng Isi Ayam Suwir Pedas',
        (SELECT id FROM cat WHERE slug = 'siap-makan' LIMIT 1),
        18000,
        0,
        18,
        10,
        'porsi',
        '/images/cireng-isi-ayam-suwir-pedas.jpg',
        'Porsi 5 pcs hangat',
        TRUE,
        FALSE,
        0
    ),
    (
        'FRZ-001',
        'Cireng Rujak Frozen (15 pcs)',
        (SELECT id FROM cat WHERE slug = 'frozen' LIMIT 1),
        22000,
        0,
        18,
        8,
        'pack',
        '/images/cireng-rujak-frozen.jpg',
        'Kemasan vakum + bumbu',
        TRUE,
        TRUE,
        3
    ),
    (
        'FRZ-002',
        'Cireng Ayam Suwir Frozen (10 pcs)',
        (SELECT id FROM cat WHERE slug = 'frozen' LIMIT 1),
        28000,
        0,
        12,
        6,
        'pack',
        '/images/cireng-paket-frozen.jpg',
        'Kemasan vakum isi ayam suwir pedas',
        TRUE,
        FALSE,
        0
    ),
    (
        'FRZ-003',
        'Cireng Keju Lumer Frozen (10 pcs)',
        (SELECT id FROM cat WHERE slug = 'frozen' LIMIT 1),
        28000,
        0,
        3,
        5,
        'pack',
        '/images/cireng-keju-lumer-frozen.jpg',
        'Kemasan vakum isi keju lumer',
        TRUE,
        FALSE,
        0
    )
ON CONFLICT (code) DO NOTHING;

-- 4. Initial Raw Materials (Non-destructive: skips existing codes)
INSERT INTO public.raw_materials (
    code, name, unit, stock, min_stock, cost_per_unit, is_active
)
VALUES
    ('BB-001', 'Tepung Tapioka', 'kg', 12.000, 5.000, 14000.00, TRUE),
    ('BB-002', 'Daging Ayam Fillet', 'kg', 6.500, 3.000, 38000.00, TRUE),
    ('BB-003', 'Keju Mozzarella', 'kg', 2.000, 2.500, 85000.00, TRUE)
ON CONFLICT (code) DO NOTHING;
