-- ====================================================================
-- CIRENG CANGKELING MANAGEMENT INFORMATION SYSTEM
-- Migration 008: Supabase Storage Buckets & Policies
-- Matches: DatabaseArchitecture.md §9
-- ====================================================================

-- 1. Create Buckets (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('public-assets', 'public-assets', TRUE),
    ('private-proofs', 'private-proofs', FALSE)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public;

-- 2. Policies for public-assets (Public read, Owner-only write)
DROP POLICY IF EXISTS "Public read access for public-assets" ON storage.objects;
CREATE POLICY "Public read access for public-assets"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'public-assets');

DROP POLICY IF EXISTS "Owner can upload public-assets" ON storage.objects;
CREATE POLICY "Owner can upload public-assets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'public-assets' AND public.is_owner());

DROP POLICY IF EXISTS "Owner can update public-assets" ON storage.objects;
CREATE POLICY "Owner can update public-assets"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'public-assets' AND public.is_owner())
WITH CHECK (bucket_id = 'public-assets' AND public.is_owner());

DROP POLICY IF EXISTS "Owner can delete public-assets" ON storage.objects;
CREATE POLICY "Owner can delete public-assets"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'public-assets' AND public.is_owner());

-- 3. Policies for private-proofs (Owner read/write, Kasir write to own folder)
DROP POLICY IF EXISTS "Owner can view private-proofs" ON storage.objects;
CREATE POLICY "Owner can view private-proofs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'private-proofs' AND public.is_owner());

DROP POLICY IF EXISTS "Owner or Kasir can upload private-proofs" ON storage.objects;
CREATE POLICY "Owner or Kasir can upload private-proofs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'private-proofs'
    AND (
        public.is_owner()
        OR (
            public.is_cashier()
            AND (storage.foldername(name))[1] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "Owner can update private-proofs" ON storage.objects;
CREATE POLICY "Owner can update private-proofs"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'private-proofs' AND public.is_owner())
WITH CHECK (bucket_id = 'private-proofs' AND public.is_owner());

DROP POLICY IF EXISTS "Owner can delete private-proofs" ON storage.objects;
CREATE POLICY "Owner can delete private-proofs"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'private-proofs' AND public.is_owner());
