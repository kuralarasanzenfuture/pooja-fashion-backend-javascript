export const calculateEan13CheckDigit = (twelveDigits) => {
  const digits = String(twelveDigits || '').replace(/\D/g, '').padStart(12, '0').slice(-12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = parseInt(digits[i], 10);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return (10 - (sum % 10)) % 10;
};

export const calculateUpcACheckDigit = (elevenDigits) => {
  const digits = String(elevenDigits || '').replace(/\D/g, '').padStart(11, '0').slice(-11);
  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i++) {
    const n = parseInt(digits[i], 10);
    if (i % 2 === 0) oddSum += n;
    else evenSum += n;
  }
  return (10 - ((oddSum * 3 + evenSum) % 10)) % 10;
};

/**
 * Generates a structured candidate barcode string honoring symbology type, prefix, length & separator.
 */
export const formatGeneratedBarcode = ({
  companyId = 1,
  variantId = 1,
  sku = '',
  barcodeType = 'INTERNAL',
  prefix = '',
  codeLength = 13,
  separator = '',
  includeCheckDigit = true,
  attempt = 0,
} = {}) => {
  const sym = String(barcodeType || 'INTERNAL').toUpperCase();
  const entropy2 = String(
    Math.floor(10 + ((Date.now() + attempt * 7919 + Math.floor(Math.random() * 89)) % 89))
  ).padStart(2, '0');
  const compDigits = String(companyId || 1).replace(/\D/g, '').padStart(3, '0').slice(-3);
  const varDigits = String(variantId || Math.floor(1000 + Math.random() * 9000))
    .replace(/\D/g, '')
    .padStart(4, '0')
    .slice(-4);

  if (sym === 'UPC' || sym === 'UPCA') {
    const rawPrefix = String(prefix || '89').replace(/\D/g, '').slice(0, 3) || '89';
    const baseLen = includeCheckDigit ? 11 : 12;
    const body = `${rawPrefix}${compDigits.slice(-2)}${varDigits}${entropy2}${String(attempt)}`
      .replace(/\D/g, '')
      .slice(0, baseLen)
      .padEnd(baseLen, '0');
    return includeCheckDigit ? `${body}${calculateUpcACheckDigit(body)}` : body;
  }

  if (sym === 'CODE128' || sym === 'CODE39' || sym === 'QR' || sym === 'CUSTOM') {
    const cleanPrefix = (prefix || (sym === 'CODE39' ? 'PF' : 'PF')).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const sep = separator !== undefined && separator !== null ? String(separator) : '-';
    const cleanSku = String(sku || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(-6);
    const idSeg = cleanSku || `V${varDigits}`;
    const suffix = String((Date.now() + attempt * 37) % 10000).padStart(4, '0');
    const maxLen = Math.max(8, Math.min(64, Number(codeLength) || 18));
    const assembled = [cleanPrefix, idSeg, suffix].filter(Boolean).join(sep);
    return assembled.slice(0, maxLen);
  }

  // INTERNAL / EAN / EAN13 -> GS1 check-digit compatible digits
  const numericPrefix = String(prefix || '890').replace(/\D/g, '').slice(0, 5) || '890';
  const targetLen = Math.max(8, Math.min(18, Number(codeLength) || 13));
  if (targetLen === 13 && numericPrefix.length <= 3) {
    const body12 = `${numericPrefix.padEnd(3, '0')}${compDigits}${varDigits}${entropy2}`.slice(0, 12);
    return includeCheckDigit ? `${body12}${calculateEan13CheckDigit(body12)}` : `${body12}${attempt % 10}`;
  }
  const core = `${numericPrefix}${compDigits}${varDigits}${entropy2}${String(attempt)}`
    .replace(/\D/g, '');
  const body = core.slice(0, targetLen - (includeCheckDigit ? 1 : 0)).padEnd(
    Math.max(1, targetLen - (includeCheckDigit ? 1 : 0)),
    '0'
  );
  return includeCheckDigit ? `${body}${calculateEan13CheckDigit(body)}` : body;
};

export default {
  calculateEan13CheckDigit,
  calculateUpcACheckDigit,
  formatGeneratedBarcode,
};
