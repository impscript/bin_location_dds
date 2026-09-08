import React, { useState, useEffect, useMemo } from 'react';
import { 
    X, 
    Save, 
    Edit3, 
    Tag, 
    Barcode as BarcodeIcon, 
    Layers, 
    Link2, 
    Unlink, 
    AlertTriangle, 
    CheckCircle2, 
    ArrowRight,
    Loader2
} from 'lucide-react';
import { useWarehouse } from '../context/WarehouseContext';
import { toast } from 'sonner';
import CopyBadge from './CopyBadge';
import clsx from 'clsx';

const STANDARD_UNITS = [
    'EA', 'Pack', 'Box', 'Roll', 'Set', 'CAN', 'DZN', 'BTL', 'BAG', 'CTN', 'RLS', 'KG', 'M'
];

export default function EditProductModal({ isOpen, onClose, productInfo }) {
    const { updateProduct, warehouseData } = useWarehouse();

    // Form states
    const [nsName, setNsName] = useState('');
    const [productName, setProductName] = useState('');
    const [isSyncNames, setIsSyncNames] = useState(true);
    const [barcode, setBarcode] = useState('');
    const [unit, setUnit] = useState('EA');
    const [nsSubGroup, setNsSubGroup] = useState('');

    // Confirmation modal state
    const [showConfirm, setShowConfirm] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Derive existing unique sub groups for auto-complete
    const existingSubGroups = useMemo(() => {
        const groups = new Set();
        (warehouseData || []).forEach(bin => {
            (bin.items || []).forEach(item => {
                if (item.nsSubGroup) groups.add(item.nsSubGroup);
            });
        });
        return Array.from(groups).sort();
    }, [warehouseData]);

    // Initialize fields when opened or productInfo changes
    useEffect(() => {
        if (isOpen && productInfo) {
            const initialNsName = productInfo.nsName || productInfo.name || '';
            const initialProdName = productInfo.name || productInfo.nsName || '';
            setNsName(initialNsName);
            setProductName(initialProdName);
            // Default to synced if they are already equal, or true by default
            setIsSyncNames(initialNsName === initialProdName || !initialProdName);
            setBarcode(productInfo.barcode || '');
            setUnit(productInfo.unit || 'EA');
            setNsSubGroup(productInfo.nsSubGroup || '');
            setShowConfirm(false);
        }
    }, [isOpen, productInfo]);

    if (!isOpen || !productInfo) return null;

    // Handle name change when sync is active
    const handlePrimaryNameChange = (val) => {
        setNsName(val);
        if (isSyncNames) {
            setProductName(val);
        }
    };

    // Calculate changed fields for confirmation diff
    const changedFields = [];
    const origNsName = productInfo.nsName || productInfo.name || '';
    const origProdName = productInfo.name || productInfo.nsName || '';
    const origBarcode = productInfo.barcode || '';
    const origUnit = productInfo.unit || 'EA';
    const origSubGroup = productInfo.nsSubGroup || '';

    if (nsName.trim() !== origNsName.trim()) {
        changedFields.push({ label: 'ชื่อ NS Name (NetSuite)', oldVal: origNsName, newVal: nsName.trim() });
    }
    if (productName.trim() !== origProdName.trim()) {
        changedFields.push({ label: 'ชื่อ Product Name (ชื่อแสดงผล/ย่อ)', oldVal: origProdName, newVal: productName.trim() });
    }
    if (barcode.trim() !== origBarcode.trim()) {
        changedFields.push({ label: 'Barcode', oldVal: origBarcode || '(ว่าง)', newVal: barcode.trim() || '(ลบออก)' });
    }
    if (unit.trim() !== origUnit.trim()) {
        changedFields.push({ label: 'หน่วยนับ (Unit)', oldVal: origUnit, newVal: unit.trim() });
    }
    if (nsSubGroup.trim() !== origSubGroup.trim()) {
        changedFields.push({ label: 'หมวดหมู่ (SubGroup)', oldVal: origSubGroup || '(ไม่มี)', newVal: nsSubGroup.trim() || '(ลบออก)' });
    }

    const handlePreSubmit = (e) => {
        e.preventDefault();
        if (!nsName.trim() && !productName.trim()) {
            toast.error('กรุณาระบุชื่อสินค้าอย่างน้อย 1 ชื่อ');
            return;
        }

        if (changedFields.length === 0) {
            toast.info('ไม่มีข้อมูลที่เปลี่ยนแปลง');
            onClose();
            return;
        }

        // Open confirm dialog
        setShowConfirm(true);
    };

    const handleConfirmSave = async () => {
        setIsSubmitting(true);
        try {
            const finalNsName = nsName.trim();
            const finalProdName = isSyncNames ? finalNsName : (productName.trim() || finalNsName);

            const payload = {
                ns_name: finalNsName,
                product_name: finalProdName,
                barcode: barcode.trim() || null,
                unit: unit.trim() || 'EA',
                ns_sub_group: nsSubGroup.trim() || null
            };

            const targetId = productInfo._productId || productInfo.id;
            await updateProduct(targetId, payload);

            toast.success('✅ บันทึกข้อมูลสินค้าเรียบร้อยแล้ว');
            setShowConfirm(false);
            onClose();
        } catch (err) {
            console.error('Failed to update product:', err);
            toast.error(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูลสินค้า');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            {/* Main Edit Modal */}
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 transition-all">
                    {/* Header */}
                    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                                <Edit3 className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-slate-800">แก้ไขข้อมูลสินค้า</h3>
                                <p className="text-xs text-slate-500">ปรับปรุงข้อมูล Master Data ของสินค้าในระบบ</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-lg transition"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Form Body */}
                    <form onSubmit={handlePreSubmit} className="p-6 space-y-5">
                        {/* NS Code (Read-Only) */}
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between">
                            <div>
                                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                                    NS Code (Primary Key)
                                </span>
                                <span className="text-sm font-semibold font-mono text-slate-800">
                                    {productInfo.nsCode || productInfo.code}
                                </span>
                            </div>
                            <CopyBadge text={productInfo.nsCode || productInfo.code} variant="blue" size="sm" />
                        </div>

                        {/* Name Sync Toggle */}
                        <div className="flex items-center justify-between p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                            <div className="flex items-center gap-2">
                                {isSyncNames ? (
                                    <Link2 className="w-4 h-4 text-blue-600" />
                                ) : (
                                    <Unlink className="w-4 h-4 text-slate-400" />
                                )}
                                <div>
                                    <span className="text-xs font-semibold text-slate-800 block">
                                        ซิงค์ชื่อทั้งสองระบบให้ตรงกัน
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                        {isSyncNames 
                                            ? 'NS Name และ Product Name จะใช้ชื่อเดียวกัน' 
                                            : 'เปิดให้แก้ไข NS Name และ Product Name แยกกัน'}
                                    </span>
                                </div>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isSyncNames}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setIsSyncNames(checked);
                                        if (checked) {
                                            setProductName(nsName);
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                            </label>
                        </div>

                        {/* Product Names */}
                        {isSyncNames ? (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                    ชื่อสินค้า (Product Name / NS Name) <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    rows={2}
                                    value={nsName}
                                    onChange={(e) => handlePrimaryNameChange(e.target.value)}
                                    placeholder="ระบุชื่อสินค้า..."
                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition resize-none"
                                    required
                                />
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                        NS Name (NetSuite Master Name) <span className="text-red-500">*</span>
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={nsName}
                                        onChange={(e) => setNsName(e.target.value)}
                                        placeholder="ชื่อเต็มตามระบบ NetSuite..."
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition resize-none"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                        Product Name (ชื่อแสดงผล/ชื่อย่อในคลัง)
                                    </label>
                                    <input
                                        type="text"
                                        value={productName}
                                        onChange={(e) => setProductName(e.target.value)}
                                        placeholder="ชื่อเรียกหรือชื่อย่อสินค้า..."
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                                    />
                                </div>
                            </div>
                        )}

                        {/* Barcode & Unit Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                    Barcode (บาร์โค้ด)
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={barcode}
                                        onChange={(e) => setBarcode(e.target.value)}
                                        placeholder="เช่น 8858741760613"
                                        className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                                    />
                                    <BarcodeIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                    หน่วยนับ (Unit)
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        list="unit-options"
                                        value={unit}
                                        onChange={(e) => setUnit(e.target.value)}
                                        placeholder="EA, Pack..."
                                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                                    />
                                    <datalist id="unit-options">
                                        {STANDARD_UNITS.map(u => (
                                            <option key={u} value={u} />
                                        ))}
                                    </datalist>
                                </div>
                            </div>
                        </div>

                        {/* SubGroup */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                หมวดหมู่ (NS SubGroup)
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    list="subgroup-options"
                                    value={nsSubGroup}
                                    onChange={(e) => setNsSubGroup(e.target.value)}
                                    placeholder="เช่น DA CARE, Colour Paper..."
                                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                                />
                                <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                                <datalist id="subgroup-options">
                                    {existingSubGroups.map(sg => (
                                        <option key={sg} value={sg} />
                                    ))}
                                </datalist>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition flex items-center gap-2"
                            >
                                <Save className="w-4 h-4" />
                                <span>ตรวจสอบและบันทึก</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Confirm Diff Modal */}
            {showConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
                        <div className="p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2.5 bg-amber-100 text-amber-600 rounded-xl">
                                    <AlertTriangle className="w-6 h-6" />
                                </div>
                                <div>
                                    <h4 className="text-lg font-bold text-slate-900">ยืนยันการเปลี่ยนแปลงข้อมูล?</h4>
                                    <p className="text-xs text-slate-500">กรุณาตรวจสอบรายการที่คุณกำลังจะบันทึก</p>
                                </div>
                            </div>

                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2.5 max-h-60 overflow-y-auto mb-5">
                                {changedFields.map((field, idx) => (
                                    <div key={idx} className="text-xs pb-2 border-b border-slate-200/60 last:border-b-0 last:pb-0">
                                        <div className="font-semibold text-slate-700 mb-1">{field.label}</div>
                                        <div className="flex items-center gap-2 text-slate-500">
                                            <span className="line-through text-red-500/80 max-w-[45%] truncate" title={field.oldVal}>
                                                {field.oldVal}
                                            </span>
                                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                                            <span className="font-medium text-emerald-600 max-w-[45%] truncate" title={field.newVal}>
                                                {field.newVal}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="flex items-center justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setShowConfirm(false)}
                                    disabled={isSubmitting}
                                    className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                                >
                                    กลับไปแก้ไข
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmSave}
                                    disabled={isSubmitting}
                                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl shadow-sm transition flex items-center gap-2"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>กำลังบันทึก...</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-4 h-4" />
                                            <span>ยืนยันบันทึกข้อมูล</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
