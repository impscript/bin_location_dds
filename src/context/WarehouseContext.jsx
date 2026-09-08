import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

const WarehouseContext = createContext();

export const useWarehouse = () => useContext(WarehouseContext);

export const WarehouseProvider = ({ children }) => {
    const [warehouseData, setWarehouseData] = useState([]); // Legacy format: array of bin objects
    const [zones, setZones] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Fetch all data from Supabase and transform to legacy format
    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            // Fetch zones
            const { data: zonesData, error: zonesErr } = await supabase
                .from('zones')
                .select('*')
                .order('sort_order');
            if (zonesErr) throw zonesErr;
            setZones(zonesData || []);

            // Fetch bins with zone info
            const { data: binsData, error: binsErr } = await supabase
                .from('bins')
                .select('*, zones(name, type)')
                .order('bin_code');
            if (binsErr) throw binsErr;

            // Fetch inventory with product info (paginated to bypass 1000-row limit)
            let inventoryData = [];
            let from = 0;
            const pageSize = 1000;
            while (true) {
                const { data: page, error: invErr } = await supabase
                    .from('inventory')
                    .select('*, products(*)')
                    .range(from, from + pageSize - 1)
                    .order('bin_id');
                if (invErr) throw invErr;
                inventoryData = inventoryData.concat(page || []);
                if (!page || page.length < pageSize) break;
                from += pageSize;
            }

            // Group inventory by bin_id
            const inventoryByBin = {};
            (inventoryData || []).forEach(inv => {
                if (!inventoryByBin[inv.bin_id]) {
                    inventoryByBin[inv.bin_id] = [];
                }
                inventoryByBin[inv.bin_id].push(inv);
            });

            // Transform to legacy warehouse format (with 3-code Master Data: nsCode, code, barcode)
            const legacyData = (binsData || []).map(bin => ({
                id: bin.bin_code,
                zone: bin.zones?.name || 'Unknown',
                shelf: bin.shelf,
                level: bin.level,
                isSim: false,
                isOccupied: (inventoryByBin[bin.id] || []).length > 0,
                _binUuid: bin.id, // Keep UUID reference for DB operations
                items: (inventoryByBin[bin.id] || []).map(inv => ({
                    code: inv.products?.product_code || '',
                    name: inv.products?.product_name || inv.products?.ns_name || 'Unknown',
                    unit: inv.products?.unit || 'EA',
                    nsCode: inv.products?.ns_code || '',
                    nsName: inv.products?.ns_name || inv.products?.product_name || '',
                    nsSubGroup: inv.products?.ns_sub_group || '',
                    barcode: inv.products?.barcode || '',
                    bin: bin.bin_code,
                    qty: inv.qty,
                    lotNo: inv.lot_no,
                    isDummy: false,
                    _inventoryId: inv.id,
                    _productId: inv.product_id,
                }))
            }));

            setWarehouseData(legacyData);
            console.log(`Loaded from Supabase: ${zonesData.length} zones, ${binsData.length} bins, ${inventoryData.length} items`);
        } catch (err) {
            console.error('Error fetching warehouse data:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const getZoneData = (zoneId) => {
        return warehouseData.filter(b => b.zone === zoneId);
    };

    const getBinData = (binId) => {
        return warehouseData.find(b => b.id === binId);
    };

    const searchItems = (query) => {
        if (!query) return [];
        const lowerQuery = query.toLowerCase().trim();
        const results = [];

        warehouseData.forEach(bin => {
            bin.items.forEach(item => {
                if (
                    (item.nsCode && item.nsCode.toLowerCase().includes(lowerQuery)) ||
                    (item.code && item.code.toLowerCase().includes(lowerQuery)) ||
                    (item.barcode && item.barcode.toLowerCase().includes(lowerQuery)) ||
                    (item.name && item.name.toLowerCase().includes(lowerQuery)) ||
                    (item.nsName && item.nsName.toLowerCase().includes(lowerQuery)) ||
                    (item.lotNo && item.lotNo.toLowerCase().includes(lowerQuery))
                ) {
                    results.push({ item, binId: bin.id, zone: bin.zone });
                }
            });
        });
        return results;
    };

    // Import data via CSV (legacy support — will be replaced by Supabase import later)
    const importData = async (newItems) => {
        // For now, keep legacy behavior; Supabase import will be implemented in Phase 3
        console.log('Import called with', newItems.length, 'items — Supabase import coming soon');
        await fetchData(); // Refresh from DB
    };

    const clearAllData = async () => {
        const { data, error } = await supabase.rpc('reset_all_inventory_data');
        if (error) throw error;
        await fetchData(); // Refresh to reflect empty state
        return data;
    };

    return (
        <WarehouseContext.Provider value={{
            warehouseData,
            zones,
            loading,
            error,
            getZoneData,
            getBinData,
            searchItems,
            getProductData: (productId) => {
                const locations = [];
                let productInfo = null;

                warehouseData.forEach(bin => {
                    bin.items.forEach(item => {
                        if (item._productId === productId) {
                            if (!productInfo) productInfo = { ...item }; // Capture static info
                            locations.push({
                                binId: bin.id,
                                zone: bin.zone,
                                qty: item.qty,
                                binUuid: bin._binUuid,
                                lotNo: item.lotNo
                            });
                        }
                    });
                });

                if (!productInfo) return null;

                return {
                    info: productInfo,
                    locations,
                    totalQty: locations.reduce((sum, loc) => sum + loc.qty, 0)
                };
            },
            moveItem: async (productId, fromBinId, toBinId, qty, userId, reason) => {
                const { error } = await supabase.rpc('move_inventory', {
                    p_product_id: productId,
                    p_from_bin_id: fromBinId,
                    p_to_bin_id: toBinId,
                    p_qty: parseInt(qty),
                    p_user_id: userId,
                    p_reason: reason
                });
                if (error) throw error;
                await fetchData(); // Refresh data
            },
            adjustStock: async (productId, binId, newQty, userId, reason) => {
                const { error } = await supabase.rpc('adjust_inventory', {
                    p_product_id: productId,
                    p_bin_id: binId,
                    p_new_qty: parseInt(newQty),
                    p_user_id: userId,
                    p_reason: reason
                });
                if (error) throw error;
                await fetchData(); // Refresh data
            },
            addInventoryRecord: async (productData, binId, qty, lotNo, userId) => {
                const { error } = await supabase.rpc('add_product_to_inventory', {
                    p_ns_code: productData.ns_code,
                    p_product_code: productData.product_code,
                    p_product_name: productData.product_name,
                    p_unit: productData.unit,
                    p_ns_sub_group: productData.ns_sub_group,
                    p_bin_id: binId,
                    p_qty: parseInt(qty),
                    p_lot_no: lotNo || null,
                    p_user_id: userId
                });
                if (error) throw error;
                await fetchData();
            },
            addUnexpectedCountItem: async (stockCountId, stockCountZoneId, productData, binId, qty, lotNo, userId) => {
                const { error } = await supabase.rpc('add_unexpected_count_item', {
                    p_stock_count_id: stockCountId,
                    p_stock_count_zone_id: stockCountZoneId,
                    p_bin_id: binId,
                    p_ns_code: productData.ns_code,
                    p_product_code: productData.product_code,
                    p_product_name: productData.product_name,
                    p_unit: productData.unit,
                    p_ns_sub_group: productData.ns_sub_group,
                    p_qty: parseInt(qty),
                    p_lot_no: lotNo || null,
                    p_user_id: userId
                });
                if (error) throw error;
            },
            getProductHistory: async (productId) => {
                const { data, error } = await supabase.rpc('get_product_history', { p_product_id: productId });
                if (error) throw error;
                return data;
            },
            startStockCount: async (name, month, year, zoneIds, userId) => {
                const { data, error } = await supabase.rpc('start_stock_count', {
                    p_batch_name: name,
                    p_month: parseInt(month),
                    p_year: parseInt(year),
                    p_zone_ids: zoneIds,
                    p_user_id: userId
                });
                if (error) throw error;
                return data;
            },
            getStockCounts: async () => {
                const { data, error } = await supabase
                    .from('stock_counts')
                    .select(`
                        *,
                        created_by_user:users!stock_counts_created_by_fkey(display_name),
                        stock_count_zones(count)
                    `)
                    .order('created_at', { ascending: false });
                if (error) throw error;
                return data;
            },
            updateCountItem: async (itemId, qty, userId) => {
                const { error } = await supabase.rpc('update_count_item', {
                    p_item_id: itemId,
                    p_counted_qty: parseInt(qty),
                    p_user_id: userId
                });
                if (error) throw error;
            },
            getVariance: async (id) => {
                const { data, error } = await supabase.rpc('get_stock_count_variance', {
                    p_stock_count_id: id
                });
                if (error) throw error;
                return data;
            },
            completeStockCount: async (id, userId) => {
                const { error } = await supabase.rpc('complete_stock_count', {
                    p_stock_count_id: id,
                    p_user_id: userId
                });
                if (error) throw error;
            },
            updateProduct: async (productId, updatedFields) => {
                if (!productId) throw new Error('Product ID is required');

                let targetId = productId;
                // If targetId is not a UUID, check if it's an ns_code
                if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
                    const { data: p } = await supabase.from('products').select('id').eq('ns_code', targetId).single();
                    if (p?.id) targetId = p.id;
                }

                // If barcode is provided, check for duplicate barcode on other products
                if (updatedFields.barcode && updatedFields.barcode.trim()) {
                    const cleanBarcode = updatedFields.barcode.trim();
                    const { data: existing, error: checkErr } = await supabase
                        .from('products')
                        .select('id, ns_code, ns_name')
                        .eq('barcode', cleanBarcode)
                        .neq('id', targetId)
                        .limit(1);

                    if (!checkErr && existing && existing.length > 0) {
                        throw new Error(`บาร์โค้ด '${cleanBarcode}' ถูกใช้แล้วโดยสินค้า ${existing[0].ns_code} (${existing[0].ns_name})`);
                    }
                }

                const payload = {
                    ...updatedFields,
                    updated_at: new Date().toISOString()
                };

                const { data, error } = await supabase
                    .from('products')
                    .update(payload)
                    .eq('id', targetId)
                    .select()
                    .single();

                if (error) throw error;
                await fetchData(); // Invalidate cache & refresh all warehouse data
                return data;
            },
            importData,
            clearAllData,
            refreshData: fetchData,
        }}>
            {children}
        </WarehouseContext.Provider>
    );
};
