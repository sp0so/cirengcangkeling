-- Migration: 20261218000001_recipe_percentage_and_unit_conversion.sql
-- Purpose:
--   1. Support standard weight per pack (gram) on recipes and percentage composition on recipe_details.
--   2. Support gram <-> kg and ml <-> liter conversion in execute_production_batch so raw_materials stock
--      stored in kg/liter is accurately deducted when recipes or production inputs use gram/ml.

-- 1) Schema extensions
ALTER TABLE public.recipes
    ADD COLUMN IF NOT EXISTS standard_weight_per_pack NUMERIC(12, 3) NOT NULL DEFAULT 0
    CHECK (standard_weight_per_pack >= 0);

ALTER TABLE public.recipe_details
    ADD COLUMN IF NOT EXISTS percentage NUMERIC(6, 2)
    CHECK (percentage IS NULL OR (percentage >= 0 AND percentage <= 100));

-- 2) Unit conversion helper (kg <-> gram, liter <-> ml)
CREATE OR REPLACE FUNCTION public.convert_material_unit(
    p_qty NUMERIC,
    p_from_unit TEXT,
    p_to_unit TEXT
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_from TEXT := LOWER(TRIM(COALESCE(p_from_unit, '')));
    v_to TEXT := LOWER(TRIM(COALESCE(p_to_unit, '')));
BEGIN
    IF p_qty IS NULL THEN
        RETURN 0;
    END IF;

    -- Normalize synonyms
    IF v_from = 'g' OR v_from = 'gr' THEN v_from := 'gram'; END IF;
    IF v_to = 'g' OR v_to = 'gr' THEN v_to := 'gram'; END IF;
    IF v_from = 'l' OR v_from = 'ltr' THEN v_from := 'liter'; END IF;
    IF v_to = 'l' OR v_to = 'ltr' THEN v_to := 'liter'; END IF;

    IF v_from = '' OR v_to = '' OR v_from = v_to THEN
        RETURN p_qty;
    END IF;

    IF v_from = 'gram' AND v_to = 'kg' THEN
        RETURN ROUND(p_qty / 1000.0, 4);
    ELSIF v_from = 'kg' AND v_to = 'gram' THEN
        RETURN ROUND(p_qty * 1000.0, 3);
    ELSIF v_from = 'ml' AND v_to = 'liter' THEN
        RETURN ROUND(p_qty / 1000.0, 4);
    ELSIF v_from = 'liter' AND v_to = 'ml' THEN
        RETURN ROUND(p_qty * 1000.0, 3);
    END IF;

    RETURN p_qty;
END;
$$;

-- 3) Update execute_production_batch to convert recipe/input units into raw_materials.unit
CREATE OR REPLACE FUNCTION public.execute_production_batch(
    p_product_id UUID,
    p_planned_quantity INT,
    p_actual_quantity INT,
    p_raw_material_adjustments JSONB DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    v_adj_unit TEXT;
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

    -- Recipe is OPTIONAL
    SELECT * INTO v_recipe FROM public.recipes WHERE product_id = p_product_id;
    IF FOUND THEN
        v_has_recipe := TRUE;
        v_scale_factor := (p_actual_quantity::NUMERIC) / GREATEST(1, v_recipe.yield_quantity::NUMERIC);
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
            SELECT
                rd.*,
                rm.name AS mat_name,
                rm.unit AS mat_unit,
                rm.stock AS mat_stock,
                rm.cost_per_unit AS mat_cost
            FROM public.recipe_details rd
            JOIN public.raw_materials rm ON rm.id = rd.raw_material_id
            WHERE rd.recipe_id = v_recipe.id
            ORDER BY rm.id
            FOR UPDATE OF rm
        LOOP
            -- Compute needed quantity in recipe unit, then convert to raw_materials.unit
            v_needed_qty := public.convert_material_unit(
                v_detail.quantity * v_scale_factor,
                v_detail.unit,
                v_detail.mat_unit
            );
            v_actual_qty := v_needed_qty;

            IF p_raw_material_adjustments IS NOT NULL THEN
                FOR v_adj_item IN SELECT * FROM jsonb_array_elements(p_raw_material_adjustments)
                LOOP
                    IF (v_adj_item->>'raw_material_id')::UUID = v_detail.raw_material_id THEN
                        v_adj_unit := COALESCE(NULLIF(TRIM(v_adj_item->>'unit'), ''), v_detail.mat_unit);
                        v_actual_qty := public.convert_material_unit(
                            (v_adj_item->>'actual_quantity')::NUMERIC,
                            v_adj_unit,
                            v_detail.mat_unit
                        );
                    END IF;
                END LOOP;
            END IF;

            IF v_actual_qty < 0 THEN
                RAISE EXCEPTION 'Pemakaian aktual bahan baku "%" tidak boleh negatif.', v_detail.mat_name;
            END IF;

            IF v_detail.mat_stock < v_actual_qty THEN
                RAISE EXCEPTION 'Bahan baku "%" tidak mencukupi untuk produksi. Tersedia: % %, dibutuhkan: % %',
                    v_detail.mat_name, v_detail.mat_stock, v_detail.mat_unit, v_actual_qty, v_detail.mat_unit;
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
                v_detail.mat_unit,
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
                SELECT * INTO v_mat
                FROM public.raw_materials
                WHERE id = (v_adj_item->>'raw_material_id')::UUID
                FOR UPDATE;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Bahan baku dengan ID % tidak ditemukan.', (v_adj_item->>'raw_material_id');
                END IF;

                v_adj_unit := COALESCE(NULLIF(TRIM(v_adj_item->>'unit'), ''), v_mat.unit);
                v_actual_qty := public.convert_material_unit(
                    (v_adj_item->>'actual_quantity')::NUMERIC,
                    v_adj_unit,
                    v_mat.unit
                );

                IF v_actual_qty < 0 THEN
                    RAISE EXCEPTION 'Pemakaian aktual bahan baku "%" tidak boleh negatif.', v_mat.name;
                END IF;

                IF v_mat.stock < v_actual_qty THEN
                    RAISE EXCEPTION 'Bahan baku "%" tidak mencukupi untuk produksi. Tersedia: % %, dibutuhkan: % %',
                        v_mat.name, v_mat.stock, v_mat.unit, v_actual_qty, v_mat.unit;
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
            v_prod.id,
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

    RETURN jsonb_build_object(
        'production_id', v_production_id,
        'batch_number', v_batch_number,
        'calculated_cost', v_total_production_cost,
        'cost_per_unit', v_unit_hpp
    );
END;
$$;
