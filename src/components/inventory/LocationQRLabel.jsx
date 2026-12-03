import React, { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Printer, QrCode } from "lucide-react";
import { printLocationStickers } from "@/lib/locationStickerPdf";
import { toast } from "@/lib/notify";

/**
 * LocationQRLabel — prints the canonical location sticker (vector PDF, same as Storage Mobile).
 * The QR encodes the location's permanent record id; printing never creates or changes records.
 */
export default function LocationQRLabel({ location, locations = [], compact = false }) {
  const handlePrint = useCallback(() => {
    printLocationStickers([location], locations.length ? locations : [location])
      .catch((e) => toast.error(e.message || 'Could not print location sticker'));
  }, [location, locations]);

  if (compact) {
    return (
      <Button size="sm" variant="ghost" onClick={handlePrint} className="h-7 px-2 text-gray-400 hover:text-white gap-1">
        <QrCode className="w-3.5 h-3.5" />
        <span className="text-xs">QR</span>
      </Button>
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={handlePrint} className="gap-2 border-gray-700 text-gray-300">
      <Printer className="w-4 h-4" />
      Print Location Sticker
    </Button>
  );
}