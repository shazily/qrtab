# Thermal POS printing scope

## Available in this update
- Manual staff printing with 58mm or 80mm paper selection.
- Kitchen tickets without prices; order bills with fractional AED prices and the saved discount, VAT, service and delivery totals.
- Restaurant and branch details, table/station, one order reference, variants and notes.
- Only confirm “printed” after staff see the physical ticket. Opening or cancelling a print dialog is not proof of printing.
- Browser printing uses the installed operating-system printer driver. The driver's paper size must match; no claim of universal mobile printer compatibility.
- An isolated ASCII ESC/POS formatter is unit tested, but is not a connected printing service. Arabic uses browser printing until a supported raster or printer-code-page solution is selected.

## Hardware decision still needed
The owner has not selected a printer; serial, Wi-Fi and Bluetooth are possible.
Choose a model, connection, paper width, staff device and operating system before implementing a direct transport.

## Next direct-print increment
1. Validate the selected printer manufacturer's supported transport and command set.
2. Select one delivery method: supported vendor web SDK, a local print bridge, or a compatible device API. Do not silently substitute Bluetooth LE for Bluetooth Classic, or expose raw network sockets from a webpage.
3. Keep printer configuration restaurant/branch scoped, behind staff permissions. Keep credentials off guest screens.
4. Add printer status, test ticket, explicit errors and deliberate reprint. Never mark success from merely generating bytes.
5. If automatic printing is requested later, use durable, idempotent jobs after staff approval. Unapproved guest orders must not print as kitchen tickets. Handle corrected/cancelled orders without duplicate originals.
6. Physically verify Arabic, long names, 58/80mm wrapping, paper-out, disconnect, cut support and duplicate/reprint behavior on the selected model.

## Not part of this increment
POS sales/accounting integration, cash-drawer control, silent/automatic printing, printer discovery, a native app, and support for every printer protocol.

## Command reference
ESC/POS justification and cutting vary with printer support; reference:
- https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/esc_la.html
- https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/gs_cv.html
