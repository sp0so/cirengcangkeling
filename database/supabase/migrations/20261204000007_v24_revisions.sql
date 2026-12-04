-- ====================================================================
-- CIRENG CANGKELING MANAGEMENT INFORMATION SYSTEM
-- Migration 007: DatabaseArchitecture.md v2.4 Additive Revisions
-- Matches: DatabaseArchitecture.md v2.4 & SRS-MainSistem.md §6, §11
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. Granular Cashier Permissions (profiles)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'can_receive_stock'
    ) THEN
        ALTER TABLE public.profiles
        ADD COLUMN can_receive_stock BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'can_record_production'
    ) THEN
        ALTER TABLE public.profiles
        ADD COLUMN can_record_production BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;
END $$;

-- Helper functions for granular cashier permissions (always derived from auth.uid())
CREATE OR REPLACE FUNCTION public.can_receive_stock()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND is_active = TRUE
          AND (role = 'owner' OR (role = 'kasir' AND can_receive_stock = TRUE))
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.can_record_production()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND is_active = TRUE
          AND (role = 'owner' OR (role = 'kasir' AND can_record_production = TRUE))
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.can_receive_stock() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_receive_stock() TO authenticated;

REVOKE ALL ON FUNCTION public.can_record_production() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_record_production() TO authenticated;

-- --------------------------------------------------------------------
-- 2. Dynamic Public Content (business_profiles & products)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'hero_title') THEN
        ALTER TABLE public.business_profiles ADD COLUMN hero_title TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'hero_subtitle') THEN
        ALTER TABLE public.business_profiles ADD COLUMN hero_subtitle TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'hero_image_url') THEN
        ALTER TABLE public.business_profiles ADD COLUMN hero_image_url TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'operational_hours') THEN
        ALTER TABLE public.business_profiles ADD COLUMN operational_hours TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'whatsapp_number') THEN
        ALTER TABLE public.business_profiles ADD COLUMN whatsapp_number VARCHAR(30);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'gofood_url') THEN
        ALTER TABLE public.business_profiles ADD COLUMN gofood_url TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'grabfood_url') THEN
        ALTER TABLE public.business_profiles ADD COLUMN grabfood_url TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'shopeefood_url') THEN
        ALTER TABLE public.business_profiles ADD COLUMN shopeefood_url TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_profiles' AND column_name = 'shopee_url') THEN
        ALTER TABLE public.business_profiles ADD COLUMN shopee_url TEXT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_featured') THEN
        ALTER TABLE public.products ADD COLUMN is_featured BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'featured_order') THEN
        ALTER TABLE public.products ADD COLUMN featured_order INT NOT NULL DEFAULT 0;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_featured
ON public.products (is_featured, featured_order)
WHERE is_active = TRUE;

-- --------------------------------------------------------------------
-- 3. Public-Safe Views (P01-P03)
--    Exposes only public catalog & business info; hides HPP, raw stock, and PII
-- --------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_public_catalog AS
SELECT
    p.id,
    p.code,
    p.name,
    p.category_id,
    pc.name AS category_name,
    pc.slug AS category_slug,
    p.selling_price,
    p.unit,
    p.image_url,
    p.description,
    p.is_featured,
    p.featured_order,
    CASE
        WHEN p.stock <= 0 THEN 'out'
        WHEN p.stock <= p.min_stock THEN 'low'
        ELSE 'available'
    END AS stock_status
FROM public.products p
LEFT JOIN public.product_categories pc ON pc.id = p.category_id
WHERE p.is_active = TRUE
  AND (pc.id IS NULL OR pc.is_active = TRUE);

CREATE OR REPLACE VIEW public.v_public_business_profile AS
SELECT
    id,
    name,
    tagline,
    description,
    address,
    phone,
    email,
    logo_url,
    currency,
    hero_title,
    hero_subtitle,
    hero_image_url,
    operational_hours,
    whatsapp_number,
    gofood_url,
    grabfood_url,
    shopeefood_url,
    shopee_url,
    updated_at
FROM public.business_profiles;

GRANT SELECT ON public.v_public_catalog TO anon, authenticated;
GRANT SELECT ON public.v_public_business_profile TO anon, authenticated;

-- --------------------------------------------------------------------
-- 4. Procurement Payment Status & Idempotency (purchases)
-- --------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.purchase_invoice_seq START 1;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'purchases' AND column_name = 'payment_status') THEN
        ALTER TABLE public.purchases
        ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'paid'
        CHECK (payment_status IN ('paid', 'partial', 'unpaid'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'purchases' AND column_name = 'paid_amount') THEN
        ALTER TABLE public.purchases
        ADD COLUMN paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0
        CHECK (paid_amount >= 0);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'purchases' AND column_name = 'idempotency_key') THEN
        ALTER TABLE public.purchases
        ADD COLUMN idempotency_key VARCHAR(128);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_idempotency_key
ON public.purchases (idempotency_key)
WHERE idempotency_key IS NOT NULL;

-- --------------------------------------------------------------------
-- 5. Provenance & Dedup Impor Multi-File (marketplace_import_batches, marketplace_sales)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'file_hash') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN file_hash VARCHAR(64);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'canonical_channel') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN canonical_channel VARCHAR(50);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'report_type') THEN
        ALTER TABLE public.marketplace_import_batches
        ADD COLUMN report_type VARCHAR(20) NOT NULL DEFAULT 'order'
        CHECK (report_type IN ('order', 'item', 'aggregate'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'mapping_version') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN mapping_version VARCHAR(30);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'valid_count') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN valid_count INT NOT NULL DEFAULT 0;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'invalid_count') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN invalid_count INT NOT NULL DEFAULT 0;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'duplicate_count') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN duplicate_count INT NOT NULL DEFAULT 0;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'conflict_count') THEN
        ALTER TABLE public.marketplace_import_batches ADD COLUMN conflict_count INT NOT NULL DEFAULT 0;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_import_batches' AND column_name = 'reversed_by_batch_id') THEN
        ALTER TABLE public.marketplace_import_batches
        ADD COLUMN reversed_by_batch_id UUID REFERENCES public.marketplace_import_batches(id) ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_sales' AND column_name = 'canonical_identity') THEN
        ALTER TABLE public.marketplace_sales ADD COLUMN canonical_identity VARCHAR(200);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_sales' AND column_name = 'refund_amount') THEN
        ALTER TABLE public.marketplace_sales ADD COLUMN refund_amount NUMERIC(14, 2);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'marketplace_sales' AND column_name = 'is_aggregate') THEN
        ALTER TABLE public.marketplace_sales ADD COLUMN is_aggregate BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;
END $$;

-- Relax NOT NULL and remove misleading DEFAULT 0 on optional monetary metrics (NULL != 0)
ALTER TABLE public.marketplace_sales
    ALTER COLUMN gross_amount DROP NOT NULL,
    ALTER COLUMN gross_amount DROP DEFAULT,
    ALTER COLUMN discount_amount DROP NOT NULL,
    ALTER COLUMN discount_amount DROP DEFAULT,
    ALTER COLUMN platform_fee DROP NOT NULL,
    ALTER COLUMN platform_fee DROP DEFAULT,
    ALTER COLUMN net_amount DROP NOT NULL,
    ALTER COLUMN net_amount DROP DEFAULT;

CREATE INDEX IF NOT EXISTS idx_marketplace_import_batches_file_hash
ON public.marketplace_import_batches (file_hash)
WHERE file_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_sales_canonical_identity
ON public.marketplace_sales (canonical_identity)
WHERE canonical_identity IS NOT NULL;

-- --------------------------------------------------------------------
-- 6. HPP Terjual Snapshot (sales_transaction_details)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sales_transaction_details' AND column_name = 'unit_hpp_snapshot') THEN
        ALTER TABLE public.sales_transaction_details
        ADD COLUMN unit_hpp_snapshot NUMERIC(12, 2);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'sales_transaction_details' AND column_name = 'hpp_coverage_status') THEN
        ALTER TABLE public.sales_transaction_details
        ADD COLUMN hpp_coverage_status VARCHAR(20) NOT NULL DEFAULT 'unknown'
        CHECK (hpp_coverage_status IN ('covered', 'partial', 'unknown'));
    END IF;
END $$;

-- --------------------------------------------------------------------
-- 7. Security & Integrity Remediation (005/006 hardening)
-- --------------------------------------------------------------------
-- Ensure permissive 005 policies are removed
DROP POLICY IF EXISTS "Authenticated users can view stock adjustments" ON public.stock_adjustments;
DROP POLICY IF EXISTS "Authenticated users can create stock adjustments" ON public.stock_adjustments;
DROP POLICY IF EXISTS "Authenticated users can view stock adjustment details" ON public.stock_adjustment_details;
DROP POLICY IF EXISTS "Authenticated users can insert stock adjustment details" ON public.stock_adjustment_details;
DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
DROP POLICY IF EXISTS "Authenticated users can insert payments" ON public.payments;

-- Harden stock_adjustments & details to explicit Owner-only USING + WITH CHECK
DROP POLICY IF EXISTS "Owner can manage stock adjustments" ON public.stock_adjustments;
CREATE POLICY "Owner can manage stock adjustments"
ON public.stock_adjustments FOR ALL
TO authenticated
USING (public.is_owner())
WITH CHECK (public.is_owner());

DROP POLICY IF EXISTS "Owner can manage stock adjustment details" ON public.stock_adjustment_details;
CREATE POLICY "Owner can manage stock adjustment details"
ON public.stock_adjustment_details FOR ALL
TO authenticated
USING (public.is_owner())
WITH CHECK (public.is_owner());

-- Harden handle_stock_adjustment_movement(): lock target row (FOR UPDATE) & reject negative physical stock
CREATE OR REPLACE FUNCTION public.handle_stock_adjustment_movement()
RETURNS TRIGGER AS $$
DECLARE
    v_adj RECORD;
    v_curr_stock NUMERIC;
    v_mov_type movement_type := 'adjustment';
BEGIN
    IF NEW.physical_stock < 0 THEN
        RAISE EXCEPTION 'Stok fisik hasil penyesuaian tidak boleh negatif (%).', NEW.physical_stock;
    END IF;

    SELECT * INTO v_adj FROM public.stock_adjustments WHERE id = NEW.adjustment_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Header penyesuaian stok tidak ditemukan.';
    END IF;

    IF NEW.item_type = 'finished_good' THEN
        SELECT stock INTO v_curr_stock
        FROM public.products
        WHERE id = NEW.item_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Produk target penyesuaian (%) tidak ditemukan.', NEW.item_id;
        END IF;

        UPDATE public.products
        SET stock = NEW.physical_stock::INT
        WHERE id = NEW.item_id;
    ELSIF NEW.item_type = 'raw_material' THEN
        SELECT stock INTO v_curr_stock
        FROM public.raw_materials
        WHERE id = NEW.item_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Bahan baku target penyesuaian (%) tidak ditemukan.', NEW.item_id;
        END IF;

        UPDATE public.raw_materials
        SET stock = NEW.physical_stock
        WHERE id = NEW.item_id;
    END IF;

    INSERT INTO public.inventory_movements (
        item_type,
        item_id,
        item_name,
        movement_type,
        quantity_change,
        previous_stock,
        current_stock,
        reference_id,
        reference_type,
        reason,
        created_by
    ) VALUES (
        NEW.item_type,
        NEW.item_id,
        NEW.item_name,
        v_mov_type,
        NEW.difference,
        NEW.system_stock,
        NEW.physical_stock,
        NEW.adjustment_id,
        'stock_adjustment',
        COALESCE(NEW.reason, v_adj.notes, 'Penyesuaian stok opname fisik'),
        v_adj.created_by
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- --------------------------------------------------------------------
-- 8. Atomic RPCs (Updated for v2.4: auth.uid(), HPP snapshot, optional recipes, granular kasir)
-- --------------------------------------------------------------------

-- 8.1 Updated POS Checkout RPC (adds unit_hpp_snapshot + hpp_coverage_status & strict auth.uid() actor)
CREATE OR REPLACE FUNCTION public.process_pos_checkout(
    p_session_id UUID,
    p_user_id UUID,
    p_items JSONB,
    p_payment_method payment_method,
    p_amount_paid NUMERIC,
    p_discount NUMERIC DEFAULT 0,
    p_notes TEXT DEFAULT NULL,
    p_idempotency_key VARCHAR(128) DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_actor_id UUID;
    v_session RECORD;
    v_existing_tx RECORD;
    v_seq BIGINT;
    v_seq_str TEXT;
    v_invoice_number VARCHAR(100);
    v_subtotal NUMERIC := 0;
    v_total_amount NUMERIC := 0;
    v_change_amount NUMERIC := 0;
    v_item JSONB;
    v_prod_id UUID;
    v_qty INT;
    v_price NUMERIC;
    v_item_subtotal NUMERIC;
    v_item_name VARCHAR(150);
    v_curr_stock INT;
    v_est_hpp NUMERIC(12, 2);
    v_hpp_snapshot NUMERIC(12, 2);
    v_hpp_status VARCHAR(20);
    v_tx_id UUID;
BEGIN
    -- Authorization check: always derive actor from auth.uid() when authenticated
    -- Runs BEFORE idempotency lookup so unauthorized callers cannot probe receipts
    IF current_user NOT IN ('postgres', 'service_role') THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Akses ditolak: pengguna belum terautentikasi.';
        END IF;
        IF NOT (public.is_owner() OR public.is_cashier()) THEN
            RAISE EXCEPTION 'Akses ditolak: tidak memiliki izin memproses transaksi POS.';
        END IF;
        v_actor_id := auth.uid();
    ELSE
        v_actor_id := COALESCE(auth.uid(), p_user_id);
    END IF;

    -- Lock and verify active session
    SELECT * INTO v_session FROM public.cashier_sessions
    WHERE id = p_session_id AND status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesi kasir tidak aktif atau tidak ditemukan.';
    END IF;

    IF current_user NOT IN ('postgres', 'service_role') THEN
        IF NOT (public.is_owner() OR v_session.user_id = auth.uid()) THEN
            RAISE EXCEPTION 'Akses ditolak: tidak memiliki izin memproses transaksi pada sesi ini.';
        END IF;
    END IF;

    -- Idempotency check before mutating any state
    IF p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_existing_tx
        FROM public.sales_transactions
        WHERE idempotency_key = p_idempotency_key;

        IF FOUND THEN
            IF current_user NOT IN ('postgres', 'service_role')
               AND NOT public.is_owner()
               AND v_existing_tx.user_id <> v_actor_id THEN
                RAISE EXCEPTION 'Akses ditolak: kunci idempotensi bukan milik pengguna ini.';
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'idempotent_replay', true,
                'transaction_id', v_existing_tx.id,
                'invoice_number', v_existing_tx.invoice_number,
                'total_amount', v_existing_tx.total_amount,
                'amount_paid', v_existing_tx.amount_paid,
                'change_amount', v_existing_tx.change_amount
            );
        END IF;
    END IF;

    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Keranjang transaksi tidak boleh kosong.';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := (v_item->>'quantity')::INT;
        v_price := (v_item->>'unit_price')::NUMERIC;
        IF v_qty <= 0 OR v_price < 0 THEN
            RAISE EXCEPTION 'Kuantitas atau harga item tidak valid.';
        END IF;
        v_subtotal := v_subtotal + (v_qty * v_price);
    END LOOP;

    IF p_discount < 0 THEN
        RAISE EXCEPTION 'Diskon tidak boleh bernilai negatif.';
    END IF;

    v_total_amount := GREATEST(0, v_subtotal - p_discount);

    IF p_payment_method = 'tunai' THEN
        IF p_amount_paid < v_total_amount THEN
            RAISE EXCEPTION 'Jumlah uang yang dibayarkan kurang dari total belanja.';
        END IF;
        v_change_amount := p_amount_paid - v_total_amount;
    ELSE
        p_amount_paid := v_total_amount;
        v_change_amount := 0;
    END IF;

    v_seq := nextval('public.sales_invoice_seq');
    v_seq_str := CASE WHEN v_seq < 10000 THEN LPAD(v_seq::TEXT, 4, '0') ELSE v_seq::TEXT END;
    v_invoice_number := 'INV-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || v_seq_str;

    INSERT INTO public.sales_transactions (
        invoice_number,
        cashier_session_id,
        user_id,
        transaction_date,
        subtotal,
        discount,
        total_amount,
        payment_method,
        amount_paid,
        change_amount,
        status,
        notes,
        idempotency_key
    ) VALUES (
        v_invoice_number,
        p_session_id,
        v_actor_id,
        NOW(),
        v_subtotal,
        p_discount,
        v_total_amount,
        p_payment_method,
        p_amount_paid,
        v_change_amount,
        'completed',
        p_notes,
        p_idempotency_key
    ) RETURNING id INTO v_tx_id;

    INSERT INTO public.payments (
        transaction_id,
        payment_method,
        amount,
        status
    ) VALUES (
        v_tx_id,
        p_payment_method,
        v_total_amount,
        'completed'
    );

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_prod_id := (v_item->>'product_id')::UUID;
        v_item_name := (v_item->>'product_name');
        v_qty := (v_item->>'quantity')::INT;
        v_price := (v_item->>'unit_price')::NUMERIC;
        v_item_subtotal := v_qty * v_price;

        SELECT stock, estimated_hpp
        INTO v_curr_stock, v_est_hpp
        FROM public.products
        WHERE id = v_prod_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Produk dengan ID % tidak ditemukan.', v_prod_id;
        END IF;

        IF v_curr_stock < v_qty THEN
            RAISE EXCEPTION 'Stok produk "%" tidak mencukupi. Tersedia: %, diminta: %', v_item_name, v_curr_stock, v_qty;
        END IF;

        IF v_est_hpp IS NOT NULL AND v_est_hpp > 0 THEN
            v_hpp_snapshot := v_est_hpp;
            v_hpp_status := 'covered';
        ELSE
            v_hpp_snapshot := NULL;
            v_hpp_status := 'unknown';
        END IF;

        INSERT INTO public.sales_transaction_details (
            transaction_id,
            product_id,
            product_name,
            quantity,
            unit_price,
            subtotal,
            unit_hpp_snapshot,
            hpp_coverage_status
        ) VALUES (
            v_tx_id,
            v_prod_id,
            v_item_name,
            v_qty,
            v_price,
            v_item_subtotal,
            v_hpp_snapshot,
            v_hpp_status
        );

        UPDATE public.products
        SET stock = stock - v_qty
        WHERE id = v_prod_id;

        INSERT INTO public.inventory_movements (
            item_type,
            item_id,
            item_name,
            movement_type,
            quantity_change,
            previous_stock,
            current_stock,
            reference_id,
            reference_type,
            reason,
            created_by
        ) VALUES (
            'finished_good',
            v_prod_id,
            v_item_name,
            'sales',
            -v_qty,
            v_curr_stock,
            v_curr_stock - v_qty,
            v_tx_id,
            'sales_transaction',
            'Penjualan kasir: ' || v_invoice_number,
            v_actor_id
        );
    END LOOP;

    IF p_payment_method = 'tunai' THEN
        UPDATE public.cashier_sessions
        SET total_cash_sales = total_cash_sales + v_total_amount
        WHERE id = p_session_id;
    ELSE
        UPDATE public.cashier_sessions
        SET total_non_cash_sales = total_non_cash_sales + v_total_amount
        WHERE id = p_session_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'idempotent_replay', false,
        'transaction_id', v_tx_id,
        'invoice_number', v_invoice_number,
        'total_amount', v_total_amount,
        'amount_paid', p_amount_paid,
        'change_amount', v_change_amount
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.process_pos_checkout(UUID, UUID, JSONB, payment_method, NUMERIC, NUMERIC, TEXT, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_pos_checkout(UUID, UUID, JSONB, payment_method, NUMERIC, NUMERIC, TEXT, VARCHAR) TO authenticated;

-- 8.2 Updated Production Batch RPC (Optional recipe, allows Kasir with can_record_production, hides HPP from Kasir)
CREATE OR REPLACE FUNCTION public.execute_production_batch(
    p_product_id UUID,
    p_planned_quantity INT,
    p_actual_quantity INT,
    p_raw_material_adjustments JSONB DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_actor_id UUID;
    v_is_owner BOOLEAN;
    v_prod RECORD;
    v_recipe RECORD;
    v_has_recipe BOOLEAN := FALSE;
    v_detail RECORD;
    v_mat RECORD;
    v_seq BIGINT;
    v_seq_str TEXT;
    v_batch_number VARCHAR(100);
    v_production_id UUID;
    v_total_production_cost NUMERIC(14, 2) := 0;
    v_unit_hpp NUMERIC(12, 2) := 0;
    v_scale_factor NUMERIC := 1;
    v_needed_qty NUMERIC;
    v_actual_qty NUMERIC;
    v_mat_cost_subtotal NUMERIC;
    v_adj_item JSONB;
    v_processed_materials UUID[] := ARRAY[]::UUID[];
BEGIN
    v_is_owner := public.is_owner();

    IF current_user NOT IN ('postgres', 'service_role') THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Akses ditolak: pengguna belum terautentikasi.';
        END IF;
        IF NOT (v_is_owner OR public.can_record_production()) THEN
            RAISE EXCEPTION 'Akses ditolak: tidak memiliki izin mencatat batch produksi.';
        END IF;
        v_actor_id := auth.uid();
    ELSE
        v_is_owner := TRUE;
        v_actor_id := COALESCE(auth.uid(), p_user_id);
    END IF;

    IF p_planned_quantity <= 0 OR p_actual_quantity < 0 THEN
        RAISE EXCEPTION 'Kuantitas rencana harus > 0 dan kuantitas aktual tidak boleh negatif.';
    END IF;

    SELECT * INTO v_prod FROM public.products WHERE id = p_product_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Produk tidak ditemukan.';
    END IF;

    -- Recipe is OPTIONAL in v2.4
    SELECT * INTO v_recipe FROM public.recipes WHERE product_id = p_product_id;
    IF FOUND THEN
        v_has_recipe := TRUE;
        v_scale_factor := (p_actual_quantity::NUMERIC) / (v_recipe.yield_quantity::NUMERIC);
    END IF;

    v_seq := nextval('public.production_batch_seq');
    v_seq_str := CASE WHEN v_seq < 1000 THEN LPAD(v_seq::TEXT, 3, '0') ELSE v_seq::TEXT END;
    v_batch_number := 'BATCH-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || v_seq_str;

    INSERT INTO public.productions (
        batch_number,
        product_id,
        planned_quantity,
        actual_quantity,
        status,
        production_date,
        notes,
        created_by
    ) VALUES (
        v_batch_number,
        p_product_id,
        p_planned_quantity,
        p_actual_quantity,
        'completed',
        (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE,
        p_notes,
        v_actor_id
    ) RETURNING id INTO v_production_id;

    -- 1) Process recipe materials if recipe exists
    IF v_has_recipe THEN
        FOR v_detail IN
            SELECT rd.*, rm.name AS mat_name, rm.stock AS mat_stock, rm.cost_per_unit AS mat_cost
            FROM public.recipe_details rd
            JOIN public.raw_materials rm ON rm.id = rd.raw_material_id
            WHERE rd.recipe_id = v_recipe.id
            ORDER BY rm.id
            FOR UPDATE OF rm
        LOOP
            v_needed_qty := v_detail.quantity * v_scale_factor;
            v_actual_qty := v_needed_qty;

            IF p_raw_material_adjustments IS NOT NULL THEN
                FOR v_adj_item IN SELECT * FROM jsonb_array_elements(p_raw_material_adjustments)
                LOOP
                    IF (v_adj_item->>'raw_material_id')::UUID = v_detail.raw_material_id THEN
                        v_actual_qty := (v_adj_item->>'actual_quantity')::NUMERIC;
                    END IF;
                END LOOP;
            END IF;

            IF v_actual_qty < 0 THEN
                RAISE EXCEPTION 'Pemakaian aktual bahan baku "%" tidak boleh negatif.', v_detail.mat_name;
            END IF;

            IF v_detail.mat_stock < v_actual_qty THEN
                RAISE EXCEPTION 'Bahan baku "%" tidak mencukupi untuk produksi. Tersedia: %, dibutuhkan: %',
                    v_detail.mat_name, v_detail.mat_stock, v_actual_qty;
            END IF;

            v_mat_cost_subtotal := v_actual_qty * v_detail.mat_cost;
            v_total_production_cost := v_total_production_cost + v_mat_cost_subtotal;

            INSERT INTO public.production_details (
                production_id,
                raw_material_id,
                estimated_quantity,
                actual_quantity,
                unit,
                cost_per_unit,
                total_cost
            ) VALUES (
                v_production_id,
                v_detail.raw_material_id,
                v_needed_qty,
                v_actual_qty,
                v_detail.unit,
                v_detail.mat_cost,
                v_mat_cost_subtotal
            );

            UPDATE public.raw_materials
            SET stock = stock - v_actual_qty
            WHERE id = v_detail.raw_material_id;

            INSERT INTO public.inventory_movements (
                item_type,
                item_id,
                item_name,
                movement_type,
                quantity_change,
                previous_stock,
                current_stock,
                reference_id,
                reference_type,
                reason,
                created_by
            ) VALUES (
                'raw_material',
                v_detail.raw_material_id,
                v_detail.mat_name,
                'production_out',
                -v_actual_qty,
                v_detail.mat_stock,
                v_detail.mat_stock - v_actual_qty,
                v_production_id,
                'production',
                'Pemakaian produksi batch ' || v_batch_number,
                v_actor_id
            );

            v_processed_materials := array_append(v_processed_materials, v_detail.raw_material_id);
        END LOOP;
    END IF;

    -- 2) Process any additional / non-recipe raw materials from p_raw_material_adjustments
    IF p_raw_material_adjustments IS NOT NULL THEN
        FOR v_adj_item IN
            SELECT value
            FROM jsonb_array_elements(p_raw_material_adjustments)
            ORDER BY (value->>'raw_material_id')::UUID
        LOOP
            IF NOT ((v_adj_item->>'raw_material_id')::UUID = ANY(v_processed_materials)) THEN
                v_actual_qty := (v_adj_item->>'actual_quantity')::NUMERIC;
                IF v_actual_qty < 0 THEN
                    RAISE EXCEPTION 'Pemakaian aktual bahan baku tidak boleh negatif.';
                END IF;

                SELECT * INTO v_mat
                FROM public.raw_materials
                WHERE id = (v_adj_item->>'raw_material_id')::UUID
                FOR UPDATE;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Bahan baku dengan ID % tidak ditemukan.', (v_adj_item->>'raw_material_id');
                END IF;

                IF v_mat.stock < v_actual_qty THEN
                    RAISE EXCEPTION 'Bahan baku "%" tidak mencukupi untuk produksi. Tersedia: %, dibutuhkan: %',
                        v_mat.name, v_mat.stock, v_actual_qty;
                END IF;

                v_mat_cost_subtotal := v_actual_qty * v_mat.cost_per_unit;
                v_total_production_cost := v_total_production_cost + v_mat_cost_subtotal;

                INSERT INTO public.production_details (
                    production_id,
                    raw_material_id,
                    estimated_quantity,
                    actual_quantity,
                    unit,
                    cost_per_unit,
                    total_cost
                ) VALUES (
                    v_production_id,
                    v_mat.id,
                    0,
                    v_actual_qty,
                    v_mat.unit,
                    v_mat.cost_per_unit,
                    v_mat_cost_subtotal
                );

                UPDATE public.raw_materials
                SET stock = stock - v_actual_qty
                WHERE id = v_mat.id;

                INSERT INTO public.inventory_movements (
                    item_type,
                    item_id,
                    item_name,
                    movement_type,
                    quantity_change,
                    previous_stock,
                    current_stock,
                    reference_id,
                    reference_type,
                    reason,
                    created_by
                ) VALUES (
                    'raw_material',
                    v_mat.id,
                    v_mat.name,
                    'production_out',
                    -v_actual_qty,
                    v_mat.stock,
                    v_mat.stock - v_actual_qty,
                    v_production_id,
                    'production',
                    'Pemakaian produksi batch ' || v_batch_number,
                    v_actor_id
                );

                v_processed_materials := array_append(v_processed_materials, v_mat.id);
            END IF;
        END LOOP;
    END IF;

    IF p_actual_quantity > 0 AND v_total_production_cost > 0 THEN
        v_unit_hpp := v_total_production_cost / p_actual_quantity;
    ELSE
        v_unit_hpp := COALESCE(v_prod.estimated_hpp, 0);
    END IF;

    UPDATE public.productions
    SET calculated_cost = v_total_production_cost,
        cost_per_unit = v_unit_hpp
    WHERE id = v_production_id;

    UPDATE public.products
    SET stock = stock + p_actual_quantity,
        estimated_hpp = CASE WHEN v_total_production_cost > 0 AND p_actual_quantity > 0 THEN v_unit_hpp ELSE estimated_hpp END
    WHERE id = p_product_id;

    IF p_actual_quantity > 0 THEN
        INSERT INTO public.inventory_movements (
            item_type,
            item_id,
            item_name,
            movement_type,
            quantity_change,
            previous_stock,
            current_stock,
            reference_id,
            reference_type,
            reason,
            created_by
        ) VALUES (
            'finished_good',
            p_product_id,
            v_prod.name,
            'production_in',
            p_actual_quantity,
            v_prod.stock,
            v_prod.stock + p_actual_quantity,
            v_production_id,
            'production',
            'Hasil produksi batch ' || v_batch_number,
            v_actor_id
        );
    END IF;

    -- Do not expose HPP/cost calculations to non-owner kasir
    IF NOT v_is_owner THEN
        RETURN jsonb_build_object(
            'success', true,
            'production_id', v_production_id,
            'batch_number', v_batch_number,
            'actual_quantity', p_actual_quantity
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'production_id', v_production_id,
        'batch_number', v_batch_number,
        'actual_quantity', p_actual_quantity,
        'total_cost', v_total_production_cost,
        'cost_per_unit', v_unit_hpp
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.execute_production_batch(UUID, INT, INT, JSONB, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.execute_production_batch(UUID, INT, INT, JSONB, TEXT, UUID) TO authenticated;

-- 8.3 New RPC: record_purchase_receipt (F04: Atomic procurement, payment status, kasir cost isolation)
CREATE OR REPLACE FUNCTION public.record_purchase_receipt(
    p_items JSONB, -- Array of { "raw_material_id": "uuid", "quantity": 5.0, "unit_price": 12000 }
    p_supplier_id UUID DEFAULT NULL,
    p_purchase_date DATE DEFAULT NULL,
    p_payment_status VARCHAR(20) DEFAULT 'paid',
    p_paid_amount NUMERIC DEFAULT NULL,
    p_payment_method VARCHAR(20) DEFAULT 'transfer',
    p_invoice_number VARCHAR(100) DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_idempotency_key VARCHAR(128) DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_actor_id UUID;
    v_is_owner BOOLEAN;
    v_existing RECORD;
    v_seq BIGINT;
    v_seq_str TEXT;
    v_invoice_number VARCHAR(100);
    v_purchase_date DATE;
    v_purchase_id UUID;
    v_total_amount NUMERIC(14, 2) := 0;
    v_paid_amount NUMERIC(14, 2) := 0;
    v_payment_status VARCHAR(20);
    v_item JSONB;
    v_mat RECORD;
    v_qty NUMERIC(12, 3);
    v_unit_price NUMERIC(12, 2);
    v_subtotal NUMERIC(14, 2);
    v_exp_code VARCHAR(100);
BEGIN
    -- Authorization check BEFORE idempotency lookup so unauthorized callers cannot probe receipts
    v_is_owner := public.is_owner();

    IF current_user NOT IN ('postgres', 'service_role') THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Akses ditolak: pengguna belum terautentikasi.';
        END IF;
        IF NOT (v_is_owner OR public.can_receive_stock()) THEN
            RAISE EXCEPTION 'Akses ditolak: tidak memiliki izin mencatat penerimaan stok.';
        END IF;
        v_actor_id := auth.uid();
    ELSE
        v_is_owner := TRUE;
        v_actor_id := auth.uid();
    END IF;

    -- Idempotency check
    IF p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_existing
        FROM public.purchases
        WHERE idempotency_key = p_idempotency_key;

        IF FOUND THEN
            IF current_user NOT IN ('postgres', 'service_role')
               AND NOT v_is_owner
               AND v_existing.created_by <> v_actor_id THEN
                RAISE EXCEPTION 'Akses ditolak: kunci idempotensi bukan milik pengguna ini.';
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'idempotent_replay', true,
                'purchase_id', v_existing.id,
                'invoice_number', v_existing.invoice_number
            );
        END IF;
    END IF;

    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Daftar item penerimaan barang tidak boleh kosong.';
    END IF;

    v_purchase_date := COALESCE(p_purchase_date, (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE);

    IF p_invoice_number IS NOT NULL AND LENGTH(TRIM(p_invoice_number)) > 0 THEN
        v_invoice_number := TRIM(p_invoice_number);
    ELSE
        v_seq := nextval('public.purchase_invoice_seq');
        v_seq_str := CASE WHEN v_seq < 10000 THEN LPAD(v_seq::TEXT, 4, '0') ELSE v_seq::TEXT END;
        v_invoice_number := 'PO-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || v_seq_str;
    END IF;

    IF v_is_owner THEN
        v_payment_status := COALESCE(p_payment_status, 'paid');
        IF v_payment_status NOT IN ('paid', 'partial', 'unpaid') THEN
            RAISE EXCEPTION 'Status pembayaran tidak valid: %', v_payment_status;
        END IF;
    ELSE
        -- Kasir with can_receive_stock cannot set financial amounts or record expenses
        v_payment_status := 'unpaid';
    END IF;

    INSERT INTO public.purchases (
        invoice_number,
        supplier_id,
        purchase_date,
        total_amount,
        payment_status,
        paid_amount,
        notes,
        created_by,
        idempotency_key
    ) VALUES (
        v_invoice_number,
        p_supplier_id,
        v_purchase_date,
        0,
        v_payment_status,
        0,
        p_notes,
        v_actor_id,
        p_idempotency_key
    ) RETURNING id INTO v_purchase_id;

    -- Lock raw materials in deterministic UUID order to prevent deadlocks
    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
        ORDER BY (value->>'raw_material_id')::UUID
    LOOP
        v_qty := (v_item->>'quantity')::NUMERIC(12, 3);
        IF v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Kuantitas penerimaan harus lebih dari 0.';
        END IF;

        SELECT * INTO v_mat
        FROM public.raw_materials
        WHERE id = (v_item->>'raw_material_id')::UUID
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Bahan baku dengan ID % tidak ditemukan.', (v_item->>'raw_material_id');
        END IF;

        IF v_is_owner THEN
            v_unit_price := COALESCE((v_item->>'unit_price')::NUMERIC(12, 2), 0);
            IF v_unit_price < 0 THEN
                RAISE EXCEPTION 'Harga satuan bahan baku tidak boleh negatif.';
            END IF;
            v_subtotal := ROUND(v_qty * v_unit_price, 2);
            v_total_amount := v_total_amount + v_subtotal;
        ELSE
            v_unit_price := 0;
            v_subtotal := 0;
        END IF;

        INSERT INTO public.purchase_details (
            purchase_id,
            raw_material_id,
            quantity,
            unit_price,
            subtotal
        ) VALUES (
            v_purchase_id,
            v_mat.id,
            v_qty,
            v_unit_price,
            v_subtotal
        );

        UPDATE public.raw_materials
        SET stock = stock + v_qty,
            cost_per_unit = CASE WHEN v_is_owner AND v_unit_price > 0 THEN v_unit_price ELSE cost_per_unit END
        WHERE id = v_mat.id;

        INSERT INTO public.inventory_movements (
            item_type,
            item_id,
            item_name,
            movement_type,
            quantity_change,
            previous_stock,
            current_stock,
            reference_id,
            reference_type,
            reason,
            created_by
        ) VALUES (
            'raw_material',
            v_mat.id,
            v_mat.name,
            'purchase',
            v_qty,
            v_mat.stock,
            v_mat.stock + v_qty,
            v_purchase_id,
            'purchase',
            'Penerimaan stok: ' || v_invoice_number,
            v_actor_id
        );
    END LOOP;

    IF v_is_owner THEN
        IF v_payment_status = 'paid' THEN
            v_paid_amount := v_total_amount;
        ELSIF v_payment_status = 'unpaid' THEN
            v_paid_amount := 0;
        ELSE
            v_paid_amount := COALESCE(p_paid_amount, 0);
            IF v_paid_amount <= 0 OR v_paid_amount >= v_total_amount THEN
                RAISE EXCEPTION 'Untuk status partial, jumlah dibayar (%) harus > 0 dan < total pembelian (%).', v_paid_amount, v_total_amount;
            END IF;
        END IF;

        UPDATE public.purchases
        SET total_amount = v_total_amount,
            paid_amount = v_paid_amount
        WHERE id = v_purchase_id;

        -- Only record cash/bank outflow for actual paid_amount > 0 (F04)
        IF v_paid_amount > 0 THEN
            v_exp_code := 'EXP-PUR-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || SUBSTRING(v_purchase_id::TEXT, 1, 8);
            INSERT INTO public.expenses (
                expense_code,
                category,
                amount,
                payment_method,
                expense_date,
                description,
                created_by
            ) VALUES (
                v_exp_code,
                'bahan_baku',
                v_paid_amount,
                CASE WHEN p_payment_method IN ('cash', 'transfer') THEN p_payment_method ELSE 'transfer' END,
                v_purchase_date,
                'Pembelian bahan baku (' || v_payment_status || '): ' || v_invoice_number,
                v_actor_id
            );
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'idempotent_replay', false,
            'purchase_id', v_purchase_id,
            'invoice_number', v_invoice_number,
            'total_amount', v_total_amount,
            'payment_status', v_payment_status,
            'paid_amount', v_paid_amount
        );
    END IF;

    -- Non-owner kasir response: omit all monetary totals
    RETURN jsonb_build_object(
        'success', true,
        'idempotent_replay', false,
        'purchase_id', v_purchase_id,
        'invoice_number', v_invoice_number
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.record_purchase_receipt(JSONB, UUID, DATE, VARCHAR, NUMERIC, VARCHAR, VARCHAR, TEXT, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_purchase_receipt(JSONB, UUID, DATE, VARCHAR, NUMERIC, VARCHAR, VARCHAR, TEXT, VARCHAR) TO authenticated;

-- Tighten grants on close_cashier_shift as well
REVOKE ALL ON FUNCTION public.close_cashier_shift(UUID, NUMERIC, TEXT, UUID, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.close_cashier_shift(UUID, NUMERIC, TEXT, UUID, BOOLEAN, TEXT) TO authenticated;
